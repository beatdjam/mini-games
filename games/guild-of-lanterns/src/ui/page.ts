// The page: build a gambit for each party member, then watch one battle at a fixed step or run a hundred. It reads
// the battle's state and never changes the battle's rules or values.
import { el, pct, t } from '@engine/core/index.ts';
import { musicVolume, setMusic, setRoom, sfx, unlockAudio } from '@engine/audio/index.ts';
import { PARTY } from '../data/classes.ts';
import { DUNGEONS, DUNGEON_IDS } from '../data/dungeons.ts';
import { ALLY_ELEMENTS } from '../data/elements.ts';
import { ENCOUNTERS, ENCOUNTER_IDS } from '../data/encounters.ts';
import { ENEMIES } from '../data/enemies.ts';
import { ARENA_MATCHES } from '../data/arena.ts';
import { LEAGUES, leagueMatchIndexes, type League } from '../data/leagues.ts';
import { ROSTER, memberElements, seatRow, type GuildMember } from '../data/roster.ts';
import {
  DEFAULT_RETREAT,
  LOGIC_IDS,
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
  type LogicId,
} from '../data/gambits.ts';
import { BATTLE_TUNE, GAMBIT_TUNE } from '../data/tune.ts';
import { SFX_GAP, SFX_TUNE, SOUND_ROOM, playSfx } from '../data/sfx.ts';
import { JINGLES, isStrongMatch, sceneMusic, type JingleKind, type MusicScene } from '../data/music.ts';
import type { DungeonId, Element, EncounterId, EnemyKind, EnemySpawn, PartySlot, Row, Seat } from '../data/types.ts';
import { battleResult, createBattle, type BattleEvent, type BattleRun } from '../logic/battle.ts';
import {
  createDive,
  diveResult,
  finishFloor,
  startDiveBattle,
  type DiveFloor,
  type DiveState,
  type GuildDive,
} from '../logic/dive.ts';
import { createGuildDive, finishGuildDiveFloor, startGuildDiveBattle } from '../logic/guildDive.ts';
import {
  arenaFresh,
  arenaMatchOpen,
  deployedMembers,
  deployedSlots,
  dungeonOpen,
  finishArenaMatch,
  guildParts,
  leagueOpen,
  memberActions,
  memberConditions,
  memberRank,
  memberRow,
  memberRuleAllowed,
  memberSlotsFor,
  setMemberSeat,
  startArenaBattle,
  type ArenaParts,
} from '../logic/arena.ts';
import {
  ACTION_KINDS,
  CONDITION_KINDS,
  LEVELS,
  actionAllowed,
  makeCondition,
  presetRules,
  writePageSave,
  type PageLocation,
} from './save.ts';
import { writeGuildProgress } from './arenaSave.ts';
import {
  arenaMatch,
  cloneRetreat,
  diveDungeon,
  diveFloorView,
  divePickSeats,
  divePicks,
  diveRetreat,
  enemyHelp,
  guildArena,
  lastArenaMatch,
  leagueDetail,
  loadPageState,
  pageData,
  pageMode,
  reachAction,
  reachMemberIndex,
  reachWhen,
  screen,
  selectedLeague,
  selectedMemberIndex,
  setArenaMatch,
  setDiveDungeon,
  setDiveFloorView,
  setDiveRescueFloor,
  setDiveRetreat,
  setEnemyHelp,
  setLastArenaMatch,
  setLeagueDetail,
  setPageMode,
  setReachAction,
  setReachMemberIndex,
  setReachWhen,
  setResetConfirming,
  setScreen,
  setSelectedLeague,
  setSelectedMemberIndex,
} from './app/state.ts';
import { BattleField } from './field.ts';
import { BuildBoard } from './board.ts';
import {
  allySeat,
  boardModel,
  buildHeading,
  enemySeat,
  memberFirstRule,
  reachActionFor,
  type BoardInput,
  type BuildHeadingMode,
} from './build/model.ts';
import { describeEnemy } from './describe.ts';
import {
  BATTLE_ENCOUNTER_BACKDROPS,
  BATTLE_LEAGUE_BACKDROPS,
  BATTLE_MATCH_BACKDROPS,
  VIEW_TUNE,
  type BattleBackdropId,
} from '../data/view.ts';
import { elementChip } from './elementHints.ts';
import { renderElementChart } from './parts/elementChart.ts';
import {
  applySoundSettings,
  renderMuteState,
  renderSoundSettings,
  saveSoundSettings,
  showSoundValues,
  toggleSoundMenu,
} from './parts/soundSettings.ts';
import { closeClear, openClear, renderGuild, showClearIfWon, wireGuildTabs, type GuildPanes } from './screens/guild.ts';
import {
  leagueNextMatch,
  renderArenaReward,
  renderLeagueMatches,
  renderLeagues,
  resetArena,
} from './screens/leagues.ts';
import { memberElementChoices, renderRoster, reviveGuildMember, toggleDeploy } from './screens/roster.ts';
import { renderArchive } from './screens/archive.ts';
import { deepestStrandedFloor, renderDiveStates, renderDungeons } from './screens/dungeons.ts';
import {
  formatRetreat,
  divePickSlots,
  moveDiveMemberTo,
  renderDiveNote,
  renderDivePicks,
  renderDungeonFloors,
  renderRetreat,
  resetDivePicks,
  toggleDivePick,
} from './screens/departure.ts';
import {
  hideRuleHelp as clearRuleHelp,
  markPartUsed,
  refreshRuleMarks as paintRuleMarks,
  renderHits as paintHits,
  renderParty as paintParty,
  ruleSentence,
  type RuleTextInput,
  type RulesInput,
} from './screens/rules.ts';
import { closeFightInfo, renderFightScreen as paintFightScreen, toggleFightInfo } from './screens/fight.ts';
import {
  arenaResultModel,
  battleResultModel,
  closeResultFrame,
  closeRewardReveal,
  diveResultModel,
  guildDiveResultModel,
  hideResultFrame,
  prepareFightActions,
  reopenResultFrame,
  restoreResultMusic,
  revealExampleAt,
  setResultAudio,
  showArenaResult as paintArenaResult,
  showBattleResult,
  showDiveResult as paintDiveResult,
  showGuildDiveResult as paintGuildDiveResult,
} from './screens/result.ts';
import { runArenaTestRun, runBatch, type BatchInput } from './app/batch.ts';
import { renderFightSeats as paintFightSeats } from './fight/seats.ts';
import { eventLine } from './fight/events.ts';
import { FightSession, parseSpeed, type Speed } from './fight/session.ts';
import panelEmblemUrl from '../../assets/ui/panel-emblem.webp';
import { type ReachMark } from '../logic/reach.ts';

let currentDive: DiveState | null = null;
// The guild's dive in progress. The departure screen keeps its rows until the dive starts.
let currentGuildDive: GuildDive | null = null;
let field: BattleField | null = null;
let board: BuildBoard | null = null;
let started = false;
// The song the screen plays, so a jingle can return to it, and the timer that brings that song back.
let baseMusic: { name: string; boss: boolean } | null = null;
let jingleTimer: number | null = null;

// The fight's playback: the page creates the run for the mode and settles it here, and the session owns the step timer,
// the seeds, the names, the counts and the chip lights.
const fight = new FightSession({
  label: unitLabel,
  activeRows: () => activeRules().map(rules => rules.length),
  hitsChanged: () => renderHits(),
  draw: run => {
    field?.render(run);
    renderFightSeats(run);
  },
  drawSeats: run => renderFightSeats(run),
  updateStage: run => field?.update(run),
  playStage: (run, animate) => field?.play(run, animate),
  logEvent: (event, labels, animate) => {
    $('glLog').append(eventLine(event, labels));
    // Keep the rule number on the member's card after the seat redraw; an enemy has no member card.
    if (animate) flashRule(event);
  },
  logged: () => {
    const log = $('glLog');
    log.scrollTop = log.scrollHeight;
  },
  settle: run => {
    if (currentGuildDive) endGuildDiveFloor(run);
    else if (currentDive) endDiveFloor(run);
    else if (isArenaMode()) endArenaMatch(run);
    else showResult(battleResult(run));
  },
});

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export function startPage(): void {
  if (started) return;
  started = true;
  // The result frame ducks the scene's song, and its jingle is the page's own timer.
  setResultAudio({ jinglePlaying: () => jingleTimer !== null, playJingle });
  loadPageState();
  // The guild replaced the arena, so an older save's arena setting opens the one-battle trial instead.
  if (pageData().dungeon === 'arena') pageData().dungeon = 'single';
  field = new BattleField($('glStage'), (unit, run) => unitLabel(unit, run), {
    overlay: $('glFightFx'),
    allyRoot: id => document.querySelector<HTMLElement>(`#glFightSeats .seat[data-id="${id}"]`),
    backdrop: battleBackdrop,
  });
  board = new BuildBoard($('glBoard'));
  $('glBattle').style.setProperty('--gl-fight-emblem', `url(${panelEmblemUrl})`);
  fillDungeonOptions();
  fillEncounterOptions();
  fillLevelOptions();
  fillPresetOptions();
  renderElementChart($('glElementChart'));
  wireButtons();
  renderSoundSettings();
  applySoundSettings();
  setRoom(SOUND_ROOM);
  unlockAudio();
  $<HTMLSelectElement>('glDungeon').value = pageData().dungeon;
  $<HTMLSelectElement>('glEncounter').value = pageData().encounter;
  $<HTMLSelectElement>('glLevel').value = String(pageData().level);
  renderLocation();
  renderRetreat(changed);
  setSpeed(fight.speed);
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

function wireButtons(): void {
  $<HTMLSelectElement>('glDungeon').addEventListener('change', () => {
    pageData().dungeon = $<HTMLSelectElement>('glDungeon').value as PageLocation;
    if (isArenaMode()) setArenaMatch(Math.min(guildArena().cleared, ARENA_MATCHES.length - 1));
    changed();
    renderLocation();
    renderRetreat(changed);
  });
  $<HTMLSelectElement>('glEncounter').addEventListener('change', () => {
    pageData().encounter = $<HTMLSelectElement>('glEncounter').value as EncounterId;
    changed();
    renderBuildTitle();
    renderParty();
    renderReach();
  });
  $<HTMLSelectElement>('glLevel').addEventListener('change', () => {
    pageData().level = Number($<HTMLSelectElement>('glLevel').value) || 1;
    changed();
  });
  $<HTMLButtonElement>('glLoadPreset').addEventListener('click', () => {
    const preset = $<HTMLSelectElement>('glPreset').value as LogicId;
    pageData().rules = presetRules(preset);
    changed();
    renderParty();
  });
  $<HTMLButtonElement>('glFight').addEventListener('click', () => enterFight());
  $('glHomeLink').addEventListener('click', event => {
    if (battleInProgress() && !window.confirm(t('app.backConfirm'))) event.preventDefault();
  });
  $<HTMLButtonElement>('glNext').addEventListener('click', () => openNextArenaMatch());
  $<HTMLButtonElement>('glAgain').addEventListener('click', () => replayRun());
  $<HTMLButtonElement>('glRebuild').addEventListener('click', () => openBuild());
  $<HTMLButtonElement>('glGuildReturn').addEventListener('click', () => openGuild());
  $<HTMLButtonElement>('glBatch').addEventListener('click', () => runBatch(batchInput()));
  $<HTMLButtonElement>('glTestRun').addEventListener('click', () => runArenaTestRun(batchInput()));
  $<HTMLButtonElement>('glFightInfoButton').addEventListener('click', toggleFightInfo);
  $<HTMLButtonElement>('glFightInfoClose').addEventListener('click', closeFightInfo);
  $<HTMLButtonElement>('glSoundButton').addEventListener('click', () => toggleSoundMenu(closeFightInfo));
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(button => {
    button.addEventListener('click', () => setSpeed(parseSpeed(button.dataset.speed)));
  });
  $<HTMLInputElement>('glSfxVolume').addEventListener('input', () => {
    pageData().settings.sfx = Number($<HTMLInputElement>('glSfxVolume').value);
    applySoundSettings();
    showSoundValues();
  });
  $<HTMLInputElement>('glSfxVolume').addEventListener('change', saveSoundSettings);
  $<HTMLInputElement>('glBgmVolume').addEventListener('input', () => {
    pageData().settings.bgm = Number($<HTMLInputElement>('glBgmVolume').value);
    applySoundSettings();
    showSoundValues();
  });
  $<HTMLInputElement>('glBgmVolume').addEventListener('change', saveSoundSettings);
  $<HTMLInputElement>('glMute').addEventListener('change', () => {
    pageData().settings.muted = $<HTMLInputElement>('glMute').checked;
    applySoundSettings();
    renderMuteState();
    saveSoundSettings();
  });
  // The game's own buttons speak: a tab, a chip, a row's up or down, and the other buttons share one tick.
  document.addEventListener(
    'click',
    event => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const element = target.closest<HTMLElement>('button, a, select');
      if (!element) return;
      if (element.matches(':disabled')) return;
      if (element.matches('.rule-move')) return; // moveRuleOrder answers with the row's own tick
      const name = element.matches('[data-guild-tab]')
        ? 'gl.tab'
        : element.matches('.fight-chip, .rule-word, .gl-chip')
          ? 'gl.chip'
          : 'gl.button';
      sfx(name, SFX_GAP[name]);
    },
    true,
  );
  // Reaching for a control that cannot be pressed still answers with a dull tick.
  document.addEventListener(
    'pointerdown',
    event => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button:disabled')) sfx('gl.disabled', SFX_GAP['gl.disabled']);
    },
    true,
  );
  $('glLeagueMatches').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const go = target.closest<HTMLButtonElement>('[data-match-go]');
    if (go) {
      const index = Number(go.dataset.matchGo);
      const detail = leagueDetail();
      if (!detail || !arenaMatchOpen(guildArena().cleared, index)) return;
      openLeagueMatch(detail, index);
      return;
    }
    const match = target.closest<HTMLButtonElement>('[data-match]');
    if (match) {
      const index = Number(match.dataset.match);
      const detail = leagueDetail();
      if (!detail || !arenaMatchOpen(guildArena().cleared, index)) return;
      openLeagueMatch(detail, index);
      return;
    }
    if (target.closest('[data-reset-yes]')) {
      resetArena(resetBattle, renderLocation);
      return;
    }
    if (target.closest('[data-reset-no]')) {
      setResetConfirming(false);
      renderLeagueMatches();
      return;
    }
    if (target.closest('#glArenaReset')) {
      setResetConfirming(true);
      renderLeagueMatches();
    }
  });
  wireGuildTabs(guildPanes);
  $('glLeagues').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-league]');
    if (!button) return;
    showLeagueMatches(button.dataset.league ?? '');
  });
  $('glDungeons').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const rescue = target.closest<HTMLButtonElement>('[data-dungeon-rescue]');
    if (rescue) {
      openDungeonDeparture(rescue.dataset.dungeonRescue as DungeonId, true);
      return;
    }
    const go = target.closest<HTMLButtonElement>('[data-dungeon-go]');
    if (go) openDungeonDeparture(go.dataset.dungeonGo as DungeonId, false);
  });
  $('glDiveStates').addEventListener('click', event => {
    const resume = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dive-resume]');
    if (!resume) return;
    resumeGuildDive(Number(resume.dataset.diveResume));
  });
  $('glDivePicks').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dive-pick]');
    if (!button) return;
    toggleDivePick(button.dataset.divePick ?? '', {
      selectedId: activeMember(selectedMemberIndex())?.id ?? null,
      diving: currentGuildDive !== null,
      refresh: () => {
        clampSelection();
        renderBuildScreen();
      },
    });
  });
  $('glDungeonFloors').addEventListener('click', event => {
    const chip = (event.target as HTMLElement).closest<HTMLElement>('[data-dive-floor]');
    if (!chip || !isDungeonMode() || currentGuildDive) return;
    setDiveFloorView(Number(chip.dataset.diveFloor) || 0);
    renderDungeonFloors(currentGuildDive !== null);
    renderBoard();
  });
  $('glRoster').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const revive = target.closest<HTMLButtonElement>('[data-revive]');
    if (revive) {
      reviveGuildMember(revive.dataset.revive ?? '', () => renderGuild(guildPanes));
      return;
    }
    const button = target.closest<HTMLButtonElement>('[data-member]');
    if (!button) return;
    toggleDeploy(button.dataset.member ?? '', () => {
      clampSelection();
      renderGuild(guildPanes);
    });
  });
  $('glBoard').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const seat = target.closest<HTMLElement>('[data-form-seat]');
    if (seat) {
      moveFormationTo(Number(seat.dataset.formSeat));
      return;
    }
    const enemy = target.closest<HTMLElement>('[data-enemy-kind]');
    if (enemy) {
      const kind = enemy.dataset.enemyKind as EnemyKind;
      const reach =
        enemy.dataset.reach === 'reach' || enemy.dataset.reach === 'out' || enemy.dataset.reach === 'air'
          ? (enemy.dataset.reach as ReachMark)
          : null;
      showEnemyHelp(kind, Number(enemy.dataset.seat), Number(enemy.dataset.count) || 1, enemy.dataset.enemyName, reach);
      return;
    }
    const token = target.closest<HTMLElement>('[data-member-index]');
    if (!token) return;
    selectMember(Number(token.dataset.memberIndex));
  });
  $<HTMLButtonElement>('glBackToGuild').addEventListener('click', openGuild);
  $<HTMLButtonElement>('glTrialSingle').addEventListener('click', () => startTrial('single'));
  $<HTMLButtonElement>('glClearRecord').addEventListener('click', () => openClear(playClearJingle));
  $<HTMLButtonElement>('glClearClose').addEventListener('click', () => closeClear(openGuild));
  $('glResult').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (target.closest('.result-close')) {
      closeResultFrame($('glResult'));
      return;
    }
    const build = target.closest<HTMLButtonElement>('[data-build-example]');
    if (build) applyArenaExample(Number(build.dataset.buildExample));
  });
  $('glDiveResult').addEventListener('click', event => {
    if ((event.target as HTMLElement).closest('.result-close')) closeResultFrame($('glDiveResult'));
  });
  $<HTMLButtonElement>('glResultReopen').addEventListener('click', reopenResultFrame);
  // Reaching for the build panel puts the reveal away, so the new part does not cover the rows it goes into.
  $('glParty').addEventListener('pointerdown', closeRewardReveal);
  $('glParty').addEventListener('focusin', closeRewardReveal);
}

// The screen's song: the guild, the build screen and the dungeon have their own, and a fight takes its battlefield's
// colour. A strong fight is the fight's own strong arrangement, not the engine's boss arrangement.
function sceneNow(): { name: string; boss: boolean } {
  let scene: MusicScene = 'guild';
  if (!isGuildMode()) {
    if (isDungeonMode() || isDiveMode()) scene = 'dungeon';
    else if (screen() === 'build') scene = 'build';
    else scene = isArenaMode() && isStrongMatch(arenaMatch()) ? 'strong' : 'fight';
  }
  return { name: sceneMusic(scene, battleBackdrop()), boss: false };
}

function clearJingle(): void {
  if (jingleTimer === null) return;
  window.clearTimeout(jingleTimer);
  jingleTimer = null;
}

// Move to the screen's song: a new scene or battle takes over from a jingle or a duck.
function syncMusic(): void {
  clearJingle();
  baseMusic = sceneNow();
  musicVolume(1);
  setMusic(baseMusic.name, baseMusic.boss);
}

// A short jingle for a win, a loss, a conquest or the whole guild's clear: the recipe's effect over the screen's own
// song, kept down for the jingle's length and brought back after it.
function playJingle(kind: JingleKind): void {
  clearJingle();
  const jingle = JINGLES[kind];
  baseMusic = baseMusic ?? sceneNow();
  musicVolume(0);
  playSfx(jingle.sound, SFX_GAP[jingle.sound]);
  jingleTimer = window.setTimeout(() => {
    jingleTimer = null;
    restoreResultMusic();
  }, jingle.ms);
}

// The clear screen's own entrance, passed to the guild frame so the frame does not know the music.
function playClearJingle(): void {
  playJingle('clear');
}

function speedKey(value: Speed): string {
  return value === 'instant' ? 'instant' : String(value);
}

function changed(): void {
  if (isArenaMode() || isDungeonMode()) writeGuildProgress(guildArena());
  else writePageSave(pageData());
  resetBattle();
  refreshRuleMarks();
  renderReach();
}

function resetBattle(): void {
  fight.clear();
  currentDive = null;
  currentGuildDive = null;
  if (field) field.clear();
  else $('glStage').replaceChildren();
  $('glLog').replaceChildren();
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  hideBox($('glBuildBatchResult'));
}

// A box the page keeps beside the result frame: the batch results have no music or buttons to put back.
function hideBox(box: HTMLElement): void {
  box.hidden = true;
  box.replaceChildren();
}

// "Again" is for a battle that has a seed to start from again.
function updateAgain(): void {
  $<HTMLButtonElement>('glAgain').disabled = fight.lastSeed === null;
}

function isGuildMode(): boolean {
  return pageMode() === 'guild';
}

function isArenaMode(): boolean {
  return pageMode() === 'league';
}

function isDiveMode(): boolean {
  return pageMode() === 'trial' && pageData().dungeon !== 'single';
}

// The guild's dive: the departure builder and the playback both keep this mode.
function isDungeonMode(): boolean {
  return pageMode() === 'dungeon';
}

// The battle is still playing on the fight screen: a run is going, or a dive is between its floors, and no result
// frame has shown yet. Leaving then asks once before the page goes back to the games list.
function battleInProgress(): boolean {
  if (screen() !== 'fight') return false;
  if (currentGuildDive) return !currentGuildDive.end;
  if (currentDive) return !currentDive.end;
  return fight.inProgress();
}

function dungeonId(): DungeonId {
  if (isDungeonMode()) return diveDungeon();
  const location = pageData().dungeon;
  return location === 'single' || location === 'arena' ? 'forest' : location;
}

function selectedLeagueData(): League {
  return LEAGUES.find(league => league.id === selectedLeague()) ?? LEAGUES[0]!;
}

// The open match of the chosen league, or null when every match in it is won.
function nextLeagueMatch(): number | null {
  return leagueNextMatch(guildArena(), selectedLeagueData());
}

function openGuild(): void {
  setPageMode('guild');
  setScreen('build');
  setResetConfirming(false);
  setDiveDungeon('forest');
  setDiveRescueFloor(null);
  resetBattle();
  renderLocation();
}

// A dungeon card or its rescue button opens the departure builder. The party is the guild's deployed one; a rescue
// names the deepest floor the stranded members wait on.
function openDungeonDeparture(id: DungeonId, rescue: boolean): void {
  if (!dungeonOpen(guildArena(), id)) return;
  setDiveDungeon(id);
  setDiveRescueFloor(rescue ? deepestStrandedFloor(guildArena(), id) : null);
  setDiveRetreat([cloneRetreat(DEFAULT_RETREAT)]);
  setDiveFloorView(0);
  resetDivePicks();
  setPageMode('dungeon');
  setScreen('build');
  setSelectedMemberIndex(0);
  setReachMemberIndex(0);
  setReachAction('attack');
  resetBattle();
  renderLocation();
  renderRetreat(changed);
}

// A dive the guild kept goes back to the fight screen at the floor it stopped on.
function resumeGuildDive(index: number): void {
  const dive = guildArena().dives[index];
  if (!dive || dive.end) return;
  setDiveDungeon(dive.dungeon);
  setDiveRescueFloor(null);
  setPageMode('dungeon');
  setScreen('fight');
  resetBattle();
  currentGuildDive = dive;
  fight.restoreSeed(dive.seed);
  $('glSeed').textContent = String(dive.seed);
  renderLocation();
  startGuildDiveFloor();
}

// A league card opens its matches in the guild; the build screen waits behind a match.
function showLeagueMatches(leagueId: string): void {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (!league || !leagueOpen(guildArena().cleared, league)) return;
  setSelectedLeague(league.id);
  setLeagueDetail(league.id);
  setResetConfirming(false);
  setPageMode('guild');
  setScreen('build');
  resetBattle();
  renderLocation();
}

function openLeagueMatch(leagueId: string, index: number): void {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (!league || !leagueOpen(guildArena().cleared, league) || !arenaMatchOpen(guildArena().cleared, index)) return;
  setSelectedLeague(league.id);
  setLeagueDetail(league.id);
  setArenaMatch(index);
  setPageMode('league');
  setScreen('build');
  setSelectedMemberIndex(0);
  setReachMemberIndex(0);
  setReachAction('attack');
  resetBattle();
  renderLocation();
}

function startTrial(location: PageLocation): void {
  setPageMode('trial');
  setScreen('build');
  pageData().dungeon = location;
  $<HTMLSelectElement>('glDungeon').value = location;
  writePageSave(pageData());
  setSelectedMemberIndex(0);
  setReachMemberIndex(0);
  setReachAction('attack');
  resetBattle();
  renderLocation();
  renderRetreat(changed);
}

// The fight button moves to the fight screen and starts the battle there. Going back to the build screen keeps the
// chosen match and rules.
function enterFight(): void {
  setScreen('fight');
  renderLocation();
  startRun(true);
}

function openBuild(): void {
  if (isGuildMode()) return;
  setScreen('build');
  resetBattle();
  renderLocation();
}

// "Again" replays the match just fought; a win has already moved the arena on, so it steps back first.
function replayRun(): void {
  const last = lastArenaMatch();
  if (isArenaMode() && last !== null) setArenaMatch(last);
  startRun(false);
}

// "Next match" opens the build screen on the open match of the chosen league.
function openNextArenaMatch(): void {
  const next = nextLeagueMatch();
  if (next === null) {
    openGuild();
    return;
  }
  setArenaMatch(next);
  openBuild();
}

function selectMember(index: number): void {
  const count = activeParty().length;
  setSelectedMemberIndex(count === 0 ? 0 : Math.max(0, Math.min(count - 1, index)));
  setReachMemberIndex(selectedMemberIndex());
  // The arrow follows the picked member's first rule, the row the rule column highlights, not a fixed default.
  const first = memberFirstRule(activeRules(), selectedMemberIndex());
  setReachAction(first.action);
  setReachWhen(first.when);
  hideRuleHelp();
  renderParty();
  renderReach();
}

// An enemy token takes over the rules column: the name, attribute and count, then one line each for its traits, its own
// move and the attributes that beat it. A target a melee cannot reach while it flies says why.
function showEnemyHelp(
  kind: EnemyKind,
  seat: number,
  count: number,
  name = t(`enemy.${kind}`),
  reach: ReachMark | null = null,
): void {
  setEnemyHelp({ seat, kind, count });
  hideRuleHelp();
  $('glParty').hidden = true;
  $('glMemberHead').hidden = true;
  const box = $('glEnemyHelp');
  box.replaceChildren();
  const head = document.createElement('div');
  head.className = 'enemy-help-head';
  const nameNode = document.createElement('span');
  nameNode.className = 'enemy-help-name';
  nameNode.textContent = name;
  head.append(nameNode);
  const def = ENEMIES[kind];
  if (def.element) {
    head.append(enemyHelpSeparator(), elementChip(def.element, 'enemy-help-element'));
  }
  head.append(enemyHelpSeparator());
  const amount = document.createElement('span');
  amount.className = 'enemy-help-count';
  amount.textContent = t('board.count', { n: count });
  head.append(amount);
  box.append(head);
  if (reach === 'air') {
    const reason = document.createElement('div');
    reason.className = 'enemy-help-line enemy-help-reason';
    reason.textContent = t('builder.reach.airReason');
    box.append(reason);
  }
  for (const line of describeEnemy(kind)) {
    const node = document.createElement('div');
    node.className = 'enemy-help-line';
    node.textContent = line;
    box.append(node);
  }
  box.hidden = false;
  renderBoard();
}

function enemyHelpSeparator(): HTMLElement {
  const node = document.createElement('span');
  node.className = 'enemy-help-sep';
  node.textContent = t('list.sep');
  return node;
}

function hideEnemyHelp(): void {
  setEnemyHelp(null);
  $('glParty').hidden = false;
  const box = $('glEnemyHelp');
  box.hidden = true;
  box.replaceChildren();
}

function activeParts(): ArenaParts {
  return guildParts(guildArena());
}

// The members of the guild's dive: the party before it starts, and the dive's own party while it runs. A dive takes
// its members off the arena's deployed list, so the builder and the fight read the dive's list instead.
function dungeonMembers(): GuildMember[] {
  const dive = currentGuildDive;
  if (dive) {
    return dive.members
      .map(member => ROSTER[member.id])
      .filter((member): member is GuildMember => member !== undefined);
  }
  return divePicks()
    .map(id => ROSTER[id])
    .filter((member): member is GuildMember => member !== undefined);
}

function dungeonSlots(): PartySlot[] {
  const dive = currentGuildDive;
  if (dive) {
    return dive.members.map(member => ({
      classKind: ROSTER[member.id]!.classKind,
      row: seatRow(member.seat),
      seat: member.seat,
    }));
  }
  return divePickSlots();
}

function activeMember(index: number): GuildMember | null {
  if (isArenaMode()) return deployedMembers(guildArena())[index] ?? null;
  if (isDungeonMode()) return dungeonMembers()[index] ?? null;
  return null;
}

function activeParty(): readonly PartySlot[] {
  if (isArenaMode()) return deployedSlots(guildArena());
  if (isDungeonMode()) return dungeonSlots();
  return PARTY;
}

function memberSlotCount(index: number): number {
  const member = activeMember(index);
  return member ? memberSlotsFor(activeParts(), member, memberRank(guildArena(), member.id)) : GAMBIT_TUNE.slots;
}

function activeRules(): GambitRule[][] {
  if (isArenaMode()) return deployedMembers(guildArena()).map(member => guildArena().rules[member.id] ?? []);
  if (isDungeonMode()) return dungeonMembers().map(member => guildArena().rules[member.id] ?? []);
  return pageData().rules;
}

function conditionKinds(memberIndex: number): readonly ConditionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberConditions(activeParts(), member, memberRank(guildArena(), member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  const actions = availableActions(memberIndex);
  return CONDITION_KINDS.filter(kind => actions.some(action => pairAllowed(kind, action)));
}

function availableActions(memberIndex: number): readonly ActionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberActions(activeParts(), member, memberRank(guildArena(), member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  return ACTION_KINDS.filter(action => actionAllowed(classKind, action));
}

// The attributes a condition may name: a mage reads its own table, another class or the trial's fixed party every one.
function elementChoices(memberIndex: number): readonly Element[] {
  const member = activeMember(memberIndex);
  if (!member || member.classKind !== 'mage') return ALLY_ELEMENTS;
  const elements = memberElements(member);
  return elements.length ? elements : ALLY_ELEMENTS;
}

// A condition bound to a member: an attribute the member cannot cast falls back to one it can.
function memberConditionFor(member: GuildMember, kind: ConditionKind, previous: GambitCondition): GambitCondition {
  const condition = makeCondition(kind, previous);
  if (condition.kind !== 'enemyWeakTo') return condition;
  const choices = memberElementChoices(member);
  const allowed = choices.length ? choices : ALLY_ELEMENTS;
  return allowed.includes(condition.element) ? condition : { kind: 'enemyWeakTo', element: allowed[0] ?? 'fire' };
}

// The guild is the first screen. A league or the trial opens the build screen; the fight button opens the fight
// screen. Both keep the guild's three lists behind the top tabs.
function renderLocation(): void {
  const guild = isGuildMode();
  $('glGuild').hidden = !guild;
  $('glLayout').hidden = guild;
  $('glGuildTabs').hidden = !guild;
  $('glTopContext').hidden = guild;
  $('glBackToGuild').hidden = guild;
  $('glTopBuildActions').hidden = guild || screen() !== 'build';
  $('glTopFightActions').hidden = guild || screen() !== 'fight';
  $('glBuildTitle').hidden = guild || screen() !== 'build';
  $('glFightLeague').hidden = guild || screen() !== 'fight';
  $('glFightTitle').hidden = guild || screen() !== 'fight';
  syncMusic();
  if (guild) {
    renderGuild(guildPanes);
    return;
  }
  $('glBuild').hidden = screen() !== 'build';
  $('glBattle').hidden = screen() !== 'fight';
  if (screen() === 'build') renderBuildScreen();
  else renderFightScreen();
}

function renderBuildScreen(): void {
  const arenaMode = isArenaMode();
  const dive = isDiveMode();
  const guildDive = isDungeonMode();
  clampSelection();
  $('glBuildTop').hidden = arenaMode;
  $('glEncounterRow').hidden = dive || arenaMode || guildDive;
  $('glRetreat').hidden = !dive && !guildDive;
  $('glLevelRow').hidden = arenaMode || guildDive;
  $('glPresetRow').hidden = arenaMode || guildDive;
  $('glArena').hidden = !arenaMode;
  $('glTestRun').hidden = !arenaMode;
  $('glDungeonRow').hidden = arenaMode || guildDive;
  $('glDungeonFloors').hidden = !dive && !guildDive;
  renderDiveNote();
  if (!arenaMode) {
    $('glBuildBatchResult').hidden = true;
    $('glBuildBatchResult').replaceChildren();
  }
  if (arenaMode) renderArena();
  else if (dive || guildDive) renderDungeonFloors(currentGuildDive !== null);
  renderDivePicks(currentGuildDive !== null);
  renderBuildTitle();
  labelControls();
  renderParty();
  renderReach();
}

function renderFightScreen(): void {
  paintFightScreen({
    arena: isArenaMode(),
    dungeon: isDungeonMode(),
    heading: fightHeadingParts(),
    labelControls,
    prepareActions: prepareFightActions,
    renderSeats: () => renderFightSeats(),
  });
}

function renderBuildTitle(): void {
  const mode: BuildHeadingMode = isArenaMode()
    ? 'league'
    : isDungeonMode()
      ? 'dungeon'
      : isDiveMode()
        ? 'dive'
        : 'trial';
  $('glBuildTitle').textContent = buildHeading({
    mode,
    league: isArenaMode() ? selectedLeagueData() : null,
    matchIndex: arenaMatch(),
    dungeonId: dungeonId(),
    encounter: pageData().encounter,
  });
}

function fightHeadingParts(): { line: string; title: string } {
  if (isArenaMode()) {
    const league = selectedLeagueData();
    const indexes = leagueMatchIndexes(league);
    const match = ARENA_MATCHES[arenaMatch()];
    const position = Math.max(1, indexes.indexOf(arenaMatch()) + 1);
    return {
      line: t('arena.matchLine', { league: t(`league.${league.id}`), n: position }),
      title: match ? t(`arena.match.${match.id}`) : '',
    };
  }
  if (isDungeonMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  if (isDiveMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  return { line: t('battle.trialTitle'), title: t(`encounter.${pageData().encounter}`) };
}

// A match picks its own battlefield; a match with no entry uses the league's default. The trial borrows the nearest
// encounter's field and the dive walks a forest.
function battleBackdrop(): BattleBackdropId {
  if (isArenaMode()) {
    const match = ARENA_MATCHES[arenaMatch()];
    const own = match ? BATTLE_MATCH_BACKDROPS[match.id] : undefined;
    return own ?? BATTLE_LEAGUE_BACKDROPS[selectedLeagueData().id] ?? 'yard';
  }
  if (isDungeonMode() || isDiveMode()) return 'forest';
  return BATTLE_ENCOUNTER_BACKDROPS[pageData().encounter] ?? 'yard';
}

function clampSelection(): void {
  const count = activeParty().length;
  if (count === 0) {
    setSelectedMemberIndex(0);
    return;
  }
  if (selectedMemberIndex() >= count) setSelectedMemberIndex(count - 1);
  if (reachMemberIndex() >= count) setReachMemberIndex(selectedMemberIndex());
}

function labelControls(): void {
  $('glBackToGuild').textContent = t(isArenaMode() ? 'guild.backToLeague' : 'guild.back');
  $('glFight').textContent = t(
    isArenaMode() ? 'arena.fight' : isDungeonMode() || isDiveMode() ? 'battle.dive' : 'battle.fight',
  );
  $('glBatch').textContent = t(isDiveMode() ? 'battle.diveBatch' : 'battle.batch');
  $('glTestRun').textContent = t('arena.testRun');
}

function renderArena(): void {
  const league = selectedLeagueData();
  const indexes = leagueMatchIndexes(league);
  if (!indexes.includes(arenaMatch()) || !arenaMatchOpen(guildArena().cleared, arenaMatch())) {
    setArenaMatch(indexes.find(index => index <= guildArena().cleared) ?? indexes[0] ?? 0);
  }
  renderArenaReward();
  $('glArena').hidden = $('glArenaReward').hidden;
}

function renderReach(): void {
  if (isGuildMode() || screen() !== 'build') return;
  setReachAction(reachActionFor(reachAction()));
  renderBoard();
}

// The board reads the same state as the rule column: the seats, the opponents and what the picked action reaches.
function renderBoard(): void {
  if (!board || isGuildMode() || screen() !== 'build') return;
  const model = boardModel(boardInput());
  const help = enemyHelp();
  if (
    help &&
    !model.enemies.some(token => token.kind === help.kind && enemySeat(token.row, token.slot) === help.seat)
  ) {
    hideEnemyHelp();
    model.selectedEnemySeat = null;
  }
  board.render(model);
}

// The state the model takes: the party as the screen shows it, the opponents, and the member and rule the marks follow.
function boardInput(): BoardInput {
  const dungeon = isDungeonMode();
  const diveSeats: Record<string, Seat> = dungeon ? { ...divePickSeats() } : {};
  if (dungeon) {
    for (const member of currentGuildDive?.members ?? []) diveSeats[member.id] = member.seat;
  }
  return {
    allies: activeParty().map((slot, index) => {
      const member = activeMember(index);
      return {
        slot,
        member,
        seat: allySeat(slot, index, { arena: guildArena(), dungeon, diveSeats }),
        reachRow: member ? memberRow(guildArena(), member.id) : slot.row,
        name: memberName(index),
        elements: member ? memberElementChoices(member) : [],
      };
    }),
    opponents: currentOpponents(),
    reachMemberIndex: reachMemberIndex(),
    reachAction: reachAction(),
    reachWhen: reachWhen(),
    selectedEnemySeat: enemyHelp()?.seat ?? null,
  };
}

// The guild frame in screens/guild.ts asks for only the open tab's lists; these are the painters it calls.
const guildPanes: GuildPanes = {
  leagues: renderLeagues,
  matches: renderLeagueMatches,
  roster: () =>
    renderRoster({
      opponentCount: currentOpponents().length,
      ruleSentence: rule => ruleSentence(rule.when, rule.then, ruleTextInput()),
    }),
  archive: () => renderArchive({ opponentCount: currentOpponents().length }),
  dungeons: renderDungeons,
  dives: renderDiveStates,
};

function memberName(index: number): string {
  const member = activeMember(index);
  if (member) return t(`member.${member.id}`);
  const slot = activeParty()[index];
  return slot ? t('builder.member', { className: t(`class.${slot.classKind}`), n: memberNumber(index) }) : '';
}

// The row a member stands in on the screen it is being built for. A dive member reads the dive's seat.
function activeMemberRow(member: GuildMember): Row {
  if (!isDungeonMode()) return memberRow(guildArena(), member.id);
  const dive = currentGuildDive;
  const seat = dive?.members.find(entry => entry.id === member.id)?.seat ?? divePickSeats()[member.id];
  return seat === undefined ? member.row : seatRow(seat);
}

// Move the chosen member to a seat: an empty seat takes it, an occupied seat swaps the two. The selection follows the
// member to its new place.
function moveFormationTo(seat: number): void {
  if (isDungeonMode()) {
    if (currentGuildDive) return;
    const member = activeMember(selectedMemberIndex());
    if (!member) return;
    moveDiveMemberTo(member.id, seat as Seat, () => {
      renderParty();
      renderReach();
    });
    return;
  }
  if (!isArenaMode()) return;
  const member = activeMember(selectedMemberIndex());
  if (!member) return;
  if (!setMemberSeat(guildArena(), member.id, seat as Seat)) return;
  writeGuildProgress(guildArena());
  const at = deployedMembers(guildArena()).findIndex(item => item.id === member.id);
  if (at >= 0) {
    setSelectedMemberIndex(at);
    setReachMemberIndex(at);
  }
  renderParty();
  renderReach();
}

// The rule column and the board share the page's state; the screen reads it through this input.
function rulesInput(): RulesInput {
  return {
    party: activeParty(),
    selected: selectedMemberIndex(),
    memberAt: activeMember,
    rulesAt: index => activeRules()[index] ?? [],
    slotCount: memberSlotCount,
    conditionKindsAt: conditionKinds,
    elementsAt: elementChoices,
    actionsAt: availableActions,
    memberRowOf: activeMemberRow,
    memberNameAt: memberName,
    text: ruleTextInput(),
    hits: fight.shownHits,
    repaint: renderParty,
    refresh: () => {
      renderParty();
      renderReach();
    },
    onChanged: changed,
    onReach: renderReach,
  };
}

function ruleTextInput(): RuleTextInput {
  return {
    opponents: currentOpponents(),
    conditionFresh: kind => isArenaMode() && arenaFresh(guildArena().fresh, 'condition', kind),
    actionFresh: action => isArenaMode() && arenaFresh(guildArena().fresh, 'action', action),
  };
}

// The enemy help takes the rule column's place; drawing the rows always brings them back.
function renderParty(): void {
  hideEnemyHelp();
  clampSelection();
  paintParty(rulesInput());
}

function renderHits(): void {
  paintHits(rulesInput());
}

function refreshRuleMarks(): void {
  paintRuleMarks(rulesInput());
}

function hideRuleHelp(): void {
  clearRuleHelp();
}

function memberNumber(index: number): number {
  const party = activeParty();
  let number = 0;
  for (let i = 0; i <= index; i++) if (party[i]?.classKind === party[index]?.classKind) number++;
  return number;
}

// The attributes of the opponents the builder shows: the arena's chosen match, the departure's chosen floor, or the
// one encounter.
function currentOpponents(): readonly EnemySpawn[] {
  if (isArenaMode()) return ARENA_MATCHES[arenaMatch()]?.enemies ?? [];
  if (isDungeonMode()) {
    const floors = DUNGEONS[dungeonId()].floors;
    const encounter = floors[Math.max(0, Math.min(floors.length - 1, diveFloorView()))];
    return encounter ? ENCOUNTERS[encounter].enemies : [];
  }
  if (isDiveMode()) return [];
  return ENCOUNTERS[pageData().encounter].enemies;
}

function setSpeed(next: Speed): void {
  fight.setSpeed(next);
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(button => {
    button.classList.toggle('active', button.dataset.speed === speedKey(next));
  });
  if (next !== 'instant') return;
  if (currentGuildDive && !currentGuildDive.end) finishGuildDive();
  else if (currentDive && !currentDive.end) finishDive();
  else if (fight.inProgress()) fight.finish();
}

// A test decides the seed the next battle starts from, so the run is the same every time. The next battle takes it
// once; after that the page draws its own seeds again. Not used by the game itself.
export function setNextSeedForTest(seed: number | null): void {
  fight.setNextSeedForTest(seed);
}

function startRun(newSeed: boolean): void {
  prepareFightActions();
  syncMusic();
  if (isArenaMode()) startArenaRun(newSeed);
  else if (isDungeonMode()) startGuildDiveRun(newSeed);
  else if (isDiveMode()) startDive(newSeed);
  else startBattle(newSeed);
}

function startArenaRun(newSeed: boolean): void {
  currentDive = null;
  const seed = fight.takeSeed(newSeed);
  setLastArenaMatch(arenaMatch());
  const run = startArenaBattle(guildArena(), arenaMatch(), seed);
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  fight.begin(run);
  if (fight.speed === 'instant') fight.finish();
  else fight.tick();
}

function startDive(newSeed: boolean): void {
  const seed = fight.takeSeed(newSeed);
  currentDive = createDive({
    dungeon: dungeonId(),
    seed,
    level: pageData().level,
    retreat: [pageData().retreat],
    partyGambits: pageData().rules,
  });
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  startDiveFloor();
}

function startDiveFloor(): void {
  const dive = currentDive;
  if (!dive || dive.end) return;
  const run = startDiveBattle(dive);
  fight.begin(run);
  renderDiveStatus();
  if (fight.speed === 'instant') finishDive();
  else fight.tick();
}

// The guild's dive starts from the departure screen's party, seats and retreat rows. The dive joins the guild's list
// while it runs; the end settles its reward and takes it off the list.
function startGuildDiveRun(newSeed: boolean): void {
  currentDive = null;
  const seed = fight.takeSeed(newSeed);
  const dive = createGuildDive(guildArena(), {
    dungeon: diveDungeon(),
    seed,
    members: divePicks(),
    seats: divePicks().map(id => divePickSeats()[id] ?? 1),
    retreat: diveRetreat(),
  });
  if (!dive) {
    openGuild();
    return;
  }
  currentGuildDive = dive;
  writeGuildProgress(guildArena());
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  startGuildDiveFloor();
}

function startGuildDiveFloor(): void {
  const dive = currentGuildDive;
  if (!dive || dive.end) return;
  const run = startGuildDiveBattle(guildArena(), dive);
  fight.begin(run);
  renderGuildDiveStatus();
  if (fight.speed === 'instant') finishGuildDive();
  else fight.tick();
}

function renderGuildDiveStatus(message?: readonly string[]): void {
  const box = $('glDiveStatus');
  box.replaceChildren();
  const dive = currentGuildDive;
  if (!dive) {
    box.hidden = true;
    return;
  }
  const lines = message ?? [
    t('dive.status', {
      dungeon: t(`dungeon.${dive.dungeon}`),
      floor: Math.min(dive.floorIndex + 1, DUNGEONS[dive.dungeon].floors.length),
      total: DUNGEONS[dive.dungeon].floors.length,
    }),
  ];
  for (const text of lines) {
    const line = document.createElement('div');
    line.textContent = text;
    box.append(line);
  }
  box.hidden = false;
}

function renderDiveStatus(message?: readonly string[]): void {
  const box = $('glDiveStatus');
  box.replaceChildren();
  const dive = currentDive;
  if (!dive) {
    box.hidden = true;
    return;
  }
  const lines = message ?? [
    t('dive.status', {
      dungeon: t(`dungeon.${dive.dungeon}`),
      floor: Math.min(dive.floorIndex + 1, dive.floors.length),
      total: dive.floors.length,
    }),
  ];
  for (const text of lines) {
    const line = document.createElement('div');
    line.textContent = text;
    box.append(line);
  }
  box.hidden = false;
}

function startBattle(newSeed: boolean): void {
  currentDive = null;
  const seed = fight.takeSeed(newSeed);
  const run = createBattle({
    encounter: pageData().encounter,
    seed,
    level: pageData().level,
    partyGambits: pageData().rules,
  });
  $('glSeed').textContent = String(seed);
  updateAgain();
  hideResultFrame($('glResult'));
  hideResultFrame($('glDiveResult'));
  hideBox($('glBatchResult'));
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glLog').replaceChildren();
  fight.begin(run);
  if (fight.speed === 'instant') fight.finish();
  else fight.tick();
}

function endArenaMatch(run: BattleRun): void {
  const index = arenaMatch();
  const result = battleResult(run);
  const settle = finishArenaMatch(guildArena(), index, run);
  publishHits();
  // Every match raises the mastery of who played, so the save takes the result even when the match is lost.
  writeGuildProgress(guildArena());
  if (settle.won) {
    const indexes = leagueMatchIndexes(selectedLeagueData());
    if (settle.advanced && indexes.includes(guildArena().cleared)) setArenaMatch(guildArena().cleared);
    renderArena();
    renderParty();
  }
  showArenaResult(result, settle);
  showClearIfWon(playClearJingle);
}

function showArenaResult(result: ReturnType<typeof battleResult>, settle: ReturnType<typeof finishArenaMatch>): void {
  const last = lastArenaMatch();
  const match = last === null ? null : ARENA_MATCHES[last];
  const next = settle.won ? nextLeagueMatch() : null;
  const nextMatch = next === null ? null : ARENA_MATCHES[next];
  paintArenaResult(
    arenaResultModel({
      arena: guildArena(),
      result,
      settle,
      match,
      nextMatch,
      opponentCount: currentOpponents().length,
    }),
  );
}

// The class's topmost row still at the plain attack, or its bottom row when every row is taken.
function applyArenaExample(index: number): void {
  const example = revealExampleAt(index);
  if (!example) return;
  const parts = activeParts();
  const members = deployedMembers(guildArena());
  const memberIndex = members.findIndex(member => {
    const when = memberConditionFor(member, example.condition, { kind: 'nearestEnemy' });
    return (
      member.classKind === example.classKind &&
      memberRuleAllowed(parts, member, { when, then: example.action }, memberRank(guildArena(), member.id))
    );
  });
  if (memberIndex < 0) {
    sfx('gl.disabled', SFX_GAP['gl.disabled']);
    return;
  }
  const rules = activeRules()[memberIndex];
  if (!rules?.length) return;
  let row = rules.findIndex(item => item.when.kind === 'nearestEnemy' && item.then === 'attack');
  if (row < 0) row = rules.length - 1;
  const target = rules[row];
  const member = members[memberIndex];
  if (!target || !member) return;
  rules[row] = { when: memberConditionFor(member, example.condition, target.when), then: example.action };
  markPartUsed('condition', example.condition);
  markPartUsed('action', example.action);
  writeGuildProgress(guildArena());
  renderParty();
  closeRewardReveal();
}

// One animated floor has ended: show the cleared floor and the retreat check, then wait before the next floor.
function endDiveFloor(run: BattleRun): void {
  const dive = currentDive;
  if (!dive) return;
  fight.stopTimer();
  const record = finishFloor(dive, run);
  showBetween(record);
  playFloorSfx(record);
  if (record.retreat && record.retreat.held !== null) markRetreatHit();
  const wait = VIEW_TUNE.betweenSec * 1000;
  if (dive.end) fight.wait(wait, () => showDiveResult(dive));
  else fight.wait(wait, startDiveFloor);
}

// The instant dive: every floor in a row, with the between-floor lines shown for the last floor only.
function finishDive(): void {
  const dive = currentDive;
  if (!dive) return;
  fight.stopTimer();
  while (!dive.end) {
    let run = fight.run;
    if (!run || run.done) {
      run = startDiveBattle(dive);
      fight.showRun(run);
      renderDiveStatus();
    }
    fight.runToEnd(run);
    field?.update(run);
    renderFightSeats(run);
    const record = finishFloor(dive, run);
    showBetween(record);
    if (record.retreat && record.retreat.held !== null) markRetreatHit();
    fight.dropRun();
  }
  showDiveResult(dive);
}

// One animated floor of the guild's dive has ended: show the cleared floor and the retreat row that held, then wait.
function endGuildDiveFloor(run: BattleRun): void {
  const dive = currentGuildDive;
  if (!dive) return;
  fight.stopTimer();
  const record = finishGuildDiveFloor(guildArena(), dive, run);
  writeGuildProgress(guildArena());
  showGuildBetween(record);
  playFloorSfx(record);
  if (record.retreat && record.retreat.held !== null) markRetreatHit(record.retreat.held);
  const wait = VIEW_TUNE.betweenSec * 1000;
  if (dive.end) fight.wait(wait, () => showGuildDiveResult(dive));
  else fight.wait(wait, startGuildDiveFloor);
}

// The instant guild dive: every floor in a row, with the between-floor lines shown for the last floor only.
function finishGuildDive(): void {
  const dive = currentGuildDive;
  if (!dive) return;
  fight.stopTimer();
  while (!dive.end) {
    let run = fight.run;
    if (!run || run.done) {
      run = startGuildDiveBattle(guildArena(), dive);
      fight.showRun(run);
      renderGuildDiveStatus();
    }
    fight.runToEnd(run);
    field?.update(run);
    renderFightSeats(run);
    const record = finishGuildDiveFloor(guildArena(), dive, run);
    showGuildBetween(record);
    if (record.retreat && record.retreat.held !== null) markRetreatHit(record.retreat.held);
    fight.dropRun();
  }
  writeGuildProgress(guildArena());
  showGuildDiveResult(dive);
}

// The line after each guild floor: the cleared floor and HP, then the first retreat row that held, or that none did.
function showGuildBetween(record: DiveFloor): void {
  const key = record.outcome === 'win' ? 'dive.cleared' : 'dive.failed';
  const lines = [t(key, { n: record.floor, hp: pct(record.hpRatio) })];
  if (record.retreat) {
    const held = record.retreat.held;
    if (held === null) {
      lines.push(t('dive.retreatAdvanced'));
    } else {
      const rule = record.retreat.rules[held];
      lines.push(
        t('dive.retreatRowHeld', {
          row: held + 1,
          condition: rule ? formatRetreat(rule.when) : '',
        }),
      );
    }
  }
  if (record.end) lines.push(t('dive.outcome', { outcome: t(`dive.end.${record.end}`) }));
  renderGuildDiveStatus(lines);
}

// The dive's result: how it ended, the depth, the materials, the experience each member brought home and the floors.
function showGuildDiveResult(dive: GuildDive): void {
  paintGuildDiveResult(guildDiveResultModel(guildArena(), dive));
}

function showBetween(record: ReturnType<typeof finishFloor>): void {
  const key = record.outcome === 'win' ? 'dive.cleared' : 'dive.failed';
  const lines = [t(key, { n: record.floor, hp: pct(record.hpRatio) })];
  if (record.retreat) {
    const held = record.retreat.held;
    const rule = record.retreat.rules[held ?? 0];
    lines.push(
      t('dive.retreatCheck', {
        condition: rule ? formatRetreat(rule.when) : '',
        result: t(held === null ? 'dive.notHeld' : 'dive.held'),
      }),
    );
  }
  if (record.end) {
    const end = t(`dive.end.${record.end}`);
    lines.push(t('dive.outcome', { outcome: end }));
  }
  renderDiveStatus(lines);
}

function markRetreatHit(rowIndex: number | null = null): void {
  const rows = $('glRetreat').querySelectorAll<HTMLElement>('.rule');
  const row = rowIndex === null ? rows[0] : rows[rowIndex];
  if (!row) return;
  row.classList.add('hit');
  row.classList.add('flash');
  row.style.animationDuration = `${VIEW_TUNE.ruleFlashSec}s`;
}

function showDiveResult(dive: DiveState): void {
  paintDiveResult(diveResultModel(diveResult(dive), dungeonId()));
}

// The fight screen's member cards: the page hands the seats, faces, rules and counts to ui/fight/seats.ts.
function renderFightSeats(run: BattleRun | null = fight.run ?? fight.lastRun): void {
  paintFightSeats({
    party: activeParty(),
    allies: run?.allies ?? null,
    events: run?.events ?? null,
    allyAt: index => run?.allies[index] ?? null,
    memberAt: activeMember,
    memberNameAt: memberName,
    rulesAt: index => activeRules()[index] ?? [],
    hits: fight.hits,
    litChip: (memberIndex, slotIndex) => fight.chipLit(memberIndex, slotIndex),
    acting: memberIndex => fight.memberActing(memberIndex),
    lastRuleAt: id => fight.lastRuleAt(id),
    selected: id => field?.isSelected(id) ?? false,
    onToggleSelect: id => field?.toggleSelect(id),
    text: ruleTextInput(),
    gaugeMax: run?.tune.gaugeMax ?? BATTLE_TUNE.gaugeMax,
    animate: fight.speed !== 'instant',
  });
}

function unitLabel(unit: BattleRun['allies'][number], run: BattleRun): string {
  const index = Number(unit.id.split('-').pop());
  if (unit.classKind) {
    const member = activeMember(index);
    if (member) return t(`member.${member.id}`);
    return t('builder.member', { className: t(`class.${unit.classKind}`), n: memberNumber(index) });
  }
  if (unit.enemyKind) {
    let number = 0;
    for (let i = 0; i <= index; i++) if (run.enemies[i].enemyKind === unit.enemyKind) number++;
    return t('builder.member', { className: t(`enemy.${unit.enemyKind}`), n: number });
  }
  return unit.id;
}

// Freeze the battle's counts into the rows. The rows keep reading the same tally after the fight ends, so the member
// cards hold the last battle's counts until the next battle starts. The build rows read the shown counts.
function publishHits(): void {
  fight.publishHits();
  renderHits();
}

// Light the rule row that held, or the character's name when no rule held. An enemy has no row to light.
function flashRule(event: BattleEvent): void {
  const run = fight.run;
  if (!run || !run.allies.some(unit => unit.id === event.actorId)) return;
  const memberIndex = Number(event.actorId.split('-').pop());
  const area = $('glParty');
  const target =
    event.rule === null
      ? area.querySelector<HTMLElement>(`[data-member="${memberIndex}"] .member-name`)
      : area.querySelector<HTMLElement>(`.rule[data-member="${memberIndex}"][data-slot="${event.rule}"]`);
  if (!target) return;
  fight.flash(target, VIEW_TUNE.ruleFlashSec);
}

function showResult(result: ReturnType<typeof battleResult>): void {
  publishHits();
  showBattleResult(battleResultModel(result, pageData().encounter));
}

// The page's side of a hundred-run test: the playback, the rule counts, and the dive the test forgets.
function batchInput(): BatchInput {
  return {
    session: fight,
    rules: activeRules,
    hitsChanged: renderHits,
    clearDive: () => {
      currentDive = null;
      currentGuildDive = null;
    },
    arena: isArenaMode(),
    dungeonMode: isDungeonMode(),
    dive: isDiveMode(),
    dungeonId: dungeonId(),
  };
}

// A cleared floor, then the retreat row that held, a beat later so the two do not overlap.
function playFloorSfx(record: DiveFloor): void {
  if (fight.speed === 'instant') return;
  if (record.outcome === 'win') sfx('gl.floorClear', SFX_GAP['gl.floorClear']);
  if (record.retreat && record.retreat.held !== null) {
    window.setTimeout(() => sfx('gl.retreat', SFX_GAP['gl.retreat']), SFX_TUNE.rewardDelayMs / 2);
  }
}
