// The page's startup: load the saves, build the stage and the board, fill the choices, wire the buttons and keep the
// screens running. The walk between the screens is in navigation.ts, the build and fight screens in buildScreen.ts and
// fightScreen.ts, the fight's start and settle in run.ts and the music in music.ts.
import { setRoom, unlockAudio } from '@engine/audio/index.ts';
import { el, t } from '@engine/core/index.ts';
import { DUNGEON_IDS } from '../../data/dungeons.ts';
import { ENCOUNTER_IDS } from '../../data/encounters.ts';
import { LOGIC_IDS } from '../../data/gambits.ts';
import { SOUND_ROOM } from '../../data/sfx.ts';
import { BattleField, preloadBackdrops } from '../field.ts';
import { BuildBoard } from '../board.ts';
import { installLongPressHints } from '../longPressHints.ts';
import { renderElementChart } from '../parts/elementChart.ts';
import { applySoundSettings, renderSoundSettings } from '../parts/soundSettings.ts';
import { renderRetreat } from '../screens/departure.ts';
import { showClearIfWon } from '../screens/guild.ts';
import { setResultAudio } from '../result/sound.ts';
import { eventLine } from '../fight/events.ts';
import { FightSession } from '../fight/session.ts';
import { paintWatchRun } from '../screens/watch.ts';
import panelEmblemUrl from '../../../assets/ui/panel-emblem.webp';
import { LEVELS } from '../save.ts';
import { type BatchInput } from './batch.ts';
import { devToolsEnabled } from './dev.ts';
import {
  addDiveParty,
  enterFight,
  focusWatchParty,
  guildPanes,
  leaveFight,
  openBuild,
  openDiveParty,
  openDungeonDeparture,
  openGuild,
  openGuildHome,
  openGuildTab,
  openLeagueMatch,
  openNextArenaMatch,
  rememberDivePartyAndReturn,
  renderLocation,
  replayRun,
  resumeGuildDive,
  returnGuildDive,
  showLeagueMatches,
  startTrial,
} from './navigation.ts';
import { renderFightSeats } from './fightScreen.ts';
import { renderBuildScreen, renderBuildTitle } from './buildScreen.ts';
import {
  changed,
  moveFormationTo,
  renderBoard,
  renderHits,
  renderParty,
  renderReach,
  selectMember,
  showEnemyHelp,
} from './buildEdit.ts';
import { battleInProgress, initPlayback, resetBattle, setSpeed, skipToResult } from './playback.ts';
import { activeMember, activeRules, clampSelection, unitLabel } from './party.ts';
import { battleBackdrop, dungeonId, isArenaMode, isDiveMode, isDungeonMode, sceneNow } from './mode.ts';
import { playJingle, jinglePlaying } from './music.ts';
import {
  currentGuildDive,
  focusedGuildParty,
  guildPlayback,
  setBuildBoard,
  setCurrentDive,
  setCurrentGuildDive,
  setFightSession,
  setStageField,
  stageField,
} from './runtime.ts';
import {
  applyArenaExample,
  endBatchPartyFloor,
  finishDive,
  finishGuildBatch,
  finishGuildDive,
  flashRule,
  initBatchSessions,
  renderGuildDiveStatus,
  resumeGuildBatch,
  reviewScene,
  settleRun,
  startGuildBatch,
  startGuildDiveFloor,
  startRun,
  updateAgain,
} from './run.ts';
import { memberNameById } from '../members.ts';
import { loadPageState, guildArena, pageData } from './state.ts';
import { wireButtons, type Wiring } from './wiring.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

let started = false;

// The fight's playback: the page creates the run for the mode and settles it here, and the session owns the step timer,
// the seeds, the names, the counts and the chip lights.
const fight = new FightSession({
  label: unitLabel,
  activeRows: () => activeRules().map(rules => rules.length),
  hitsChanged: () => renderHits(),
  draw: run => {
    stageField()?.render(run);
    renderFightSeats(run);
  },
  drawSeats: run => renderFightSeats(run),
  updateStage: run => stageField()?.update(run),
  playStage: (run, animate) => stageField()?.play(run, animate),
  logEvent: (event, labels, animate) => {
    $('glLog').append(eventLine(event, labels));
    // Keep the rule number on the member's card after the seat redraw; an enemy has no member card.
    if (animate) flashRule(event);
  },
  logged: () => {
    const log = $('glLog');
    log.scrollTop = log.scrollHeight;
  },
  settle: settleRun,
});

setFightSession(fight);

// One party of a batch: its own session, with the party's names and rules and its own card on the watch screen. When
// the player opens this party, the same session draws on the page's stage, member cards and log.
function batchFightSession(partyId: string): FightSession {
  const entry = () => guildPlayback(partyId);
  return new FightSession({
    label: (unit, run) => {
      if (unit.side === 'enemy') return unitLabel(unit, run);
      const index = Number(unit.id.split('-').pop());
      const member = entry()?.dive.members[index];
      return member ? memberNameById(guildArena(), member.id) : unit.id;
    },
    activeRows: () => entry()?.dive.members.map(member => entry()?.dive.rules[member.id]?.length ?? 0) ?? [],
    hitsChanged: () => undefined,
    draw: run => {
      const held = entry();
      if (held) paintWatchRun(guildArena(), held, run);
      if (focusedGuildParty() === partyId) {
        stageField()?.render(run);
        renderFightSeats(run);
      }
    },
    drawSeats: run => {
      const held = entry();
      if (held) paintWatchRun(guildArena(), held, run);
      if (focusedGuildParty() === partyId) renderFightSeats(run);
    },
    updateStage: run => {
      const held = entry();
      if (held) paintWatchRun(guildArena(), held, run);
      if (focusedGuildParty() === partyId) stageField()?.update(run);
    },
    playStage: (run, animate) => {
      if (focusedGuildParty() === partyId) stageField()?.play(run, animate);
    },
    logEvent: (event, labels, animate) => {
      const line = eventLine(event, labels);
      entry()?.log.push(line);
      if (focusedGuildParty() === partyId) {
        $('glLog').append(line);
        if (animate) flashRule(event);
      }
    },
    logged: () => {
      if (focusedGuildParty() !== partyId) return;
      const log = $('glLog');
      log.scrollTop = log.scrollHeight;
    },
    settle: run => endBatchPartyFloor(partyId, run),
  });
}

export function startPage(): void {
  if (started) return;
  started = true;
  preloadBackdrops();
  // The result frame ducks the scene's song, and its jingle is the page's own timer.
  setResultAudio({ jinglePlaying, playJingle: kind => playJingle(kind, sceneNow()) });
  initPlayback({
    startRun,
    startGuildDiveFloor,
    resumeGuildBatch,
    finishDive,
    finishGuildDive,
    finishGuildBatch,
    renderGuildDiveStatus,
  });
  initBatchSessions(batchFightSession);
  loadPageState();
  // The instant speed is a development entry: a player's fight offers the three multipliers only.
  $('glSpeedInstant').hidden = !devToolsEnabled();
  // The guild replaced the arena, so an older save's arena setting opens the one-battle trial instead.
  if (pageData().dungeon === 'arena') pageData().dungeon = 'single';
  setStageField(
    new BattleField($('glStage'), (unit, run) => unitLabel(unit, run), {
      overlay: $('glFightFx'),
      allyRoot: id => document.querySelector<HTMLElement>(`#glFightSeats .seat[data-id="${id}"]`),
      backdrop: battleBackdrop,
    }),
  );
  setBuildBoard(new BuildBoard($('glBoard')));
  $('glBattle').style.setProperty('--gl-fight-emblem', `url(${panelEmblemUrl})`);
  fillDungeonOptions();
  fillEncounterOptions();
  fillLevelOptions();
  fillPresetOptions();
  renderElementChart($('glElementChart'));
  wireButtons(wiringDeps());
  installLongPressHints();
  renderSoundSettings();
  applySoundSettings();
  setRoom(SOUND_ROOM);
  unlockAudio();
  $<HTMLSelectElement>('glDungeon').value = pageData().dungeon;
  $<HTMLSelectElement>('glEncounter').value = pageData().encounter;
  $<HTMLSelectElement>('glLevel').value = String(pageData().level);
  renderLocation();
  renderRetreat(changed);
  setSpeed(pageData().speed);
  updateAgain();
  showClearIfWon(playClearJingle);
}

function fillDungeonOptions(): void {
  const select = $<HTMLSelectElement>('glDungeon');
  for (const id of DUNGEON_IDS) select.append(option(id, t(`dungeon.${id}`)));
  select.append(option('single', t('dungeon.single')));
}

function fillEncounterOptions(): void {
  const select = $<HTMLSelectElement>('glEncounter');
  for (const id of ENCOUNTER_IDS) select.append(option(id, t(`encounter.${id}`)));
}

function fillLevelOptions(): void {
  const select = $<HTMLSelectElement>('glLevel');
  for (const level of LEVELS) select.append(option(String(level), String(level)));
}

function fillPresetOptions(): void {
  const select = $<HTMLSelectElement>('glPreset');
  for (const id of LOGIC_IDS) select.append(option(id, t(`logic.${id}`)));
}

function option(value: string, text: string): HTMLOptionElement {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = text;
  return item;
}

// The clear screen's own entrance, passed to the guild frame so the frame does not know the music.
function playClearJingle(): void {
  playJingle('clear', sceneNow());
}

// The page's side of a hundred-run test: the playback, the rule counts, and the dive the test forgets.
function batchInput(): BatchInput {
  return {
    session: fight,
    rules: activeRules,
    hitsChanged: renderHits,
    clearDive: () => {
      setCurrentDive(null);
      setCurrentGuildDive(null);
    },
    arena: isArenaMode(),
    dungeonMode: isDungeonMode(),
    dive: isDiveMode(),
    dungeonId: dungeonId(),
  };
}

// The tests' seed entry stays reachable from the page's boot file.
export { setNextSeedForTest } from './run.ts';

// The page's own functions the wiring calls, so app/wiring.ts reads the page and never the other way.
function wiringDeps(): Wiring {
  return {
    isArenaMode,
    isDungeonMode,
    battleInProgress,
    currentGuildDive,
    guildPanes,
    changed,
    resetBattle,
    batchInput,
    renderLocation,
    renderBuildTitle,
    renderBuildScreen,
    renderParty,
    renderReach,
    renderBoard,
    clampSelection,
    enterFight,
    openNextArenaMatch,
    replayRun,
    openBuild,
    openGuild,
    openGuildHome,
    openGuildTab,
    showLeagueMatches,
    openLeagueMatch,
    openDungeonDeparture,
    openDiveParty,
    addDiveParty,
    rememberDivePartyAndReturn,
    launchParties: partyIds => startGuildBatch(partyIds),
    focusWatchParty,
    leaveFight,
    resumeGuildDive,
    returnGuildDive,
    startTrial,
    selectMember,
    showEnemyHelp,
    moveFormationTo,
    applyArenaExample,
    reviewScene,
    activeMember,
    setSpeed,
    skipToResult,
    playClearJingle,
  };
}
