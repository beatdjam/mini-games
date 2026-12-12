// The page: build a gambit for each party member, then watch one battle at a fixed step or run a hundred. It reads
// the battle's state and never changes the battle's rules or values.
import { el, pct, t } from '@engine/core/index.ts';
import { musicVolume, setMusic, setRoom, sfx, unlockAudio } from '@engine/audio/index.ts';
import { PARTY } from '../data/classes.ts';
import { DUNGEONS, DUNGEON_IDS } from '../data/dungeons.ts';
import { ALLY_ELEMENTS } from '../data/elements.ts';
import { ENCOUNTERS, ENCOUNTER_IDS } from '../data/encounters.ts';
import { ENEMIES } from '../data/enemies.ts';
import { ARENA_MATCHES, type ArenaExample, type ArenaPart } from '../data/arena.ts';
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
import { SFX_GAP, SFX_TUNE, SOUND_ROOM, playSfx, stopCast } from '../data/sfx.ts';
import { JINGLES, MUSIC_TUNE, isStrongMatch, sceneMusic, type JingleKind, type MusicScene } from '../data/music.ts';
import type { DungeonId, Element, EncounterId, EnemyKind, EnemySpawn, PartySlot, Row, Seat } from '../data/types.ts';
import {
  battleResult,
  createBattle,
  stepBattle,
  type BattleEvent,
  type BattleOutcome,
  type BattleRun,
} from '../logic/battle.ts';
import {
  createDive,
  diveResult,
  finishFloor,
  runDive,
  startDiveBattle,
  type DiveEnd,
  type DiveFloor,
  type DiveState,
  type GuildDive,
} from '../logic/dive.ts';
import { createGuildDive, finishGuildDiveFloor, guildDiveResult, startGuildDiveBattle } from '../logic/guildDive.ts';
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
  type MasteryUnlock,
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
import { describeAction, describeCondition, describeEnemy } from './describe.ts';
import {
  BATTLE_ENCOUNTER_BACKDROPS,
  BATTLE_LEAGUE_BACKDROPS,
  BATTLE_MATCH_BACKDROPS,
  VIEW_TUNE,
  type BattleBackdropId,
} from '../data/view.ts';
import { battleSfxCues, playSfxCues, type SfxActor } from '../logic/sfx.ts';
import { elementChip } from './elementHints.ts';
import { seatBar } from './parts/bars.ts';
import { fightChip } from './parts/chips.ts';
import { renderElementChart } from './parts/elementChart.ts';
import { faceImage } from './parts/faces.ts';
import { heading } from './parts/headings.ts';
import {
  applySoundSettings,
  renderMuteState,
  renderSoundSettings,
  saveSoundSettings,
  setSoundMenuOpen,
  showSoundValues,
  toggleSoundMenu,
} from './parts/soundSettings.ts';
import { emblemImage } from './parts/emblems.ts';
import { memberFaceUrl } from './members.ts';
import { closeClear, openClear, renderGuild, showClearIfWon, wireGuildTabs, type GuildPanes } from './screens/guild.ts';
import {
  arenaPartName,
  leagueNextMatch,
  renderArenaReward,
  renderLeagueMatches,
  renderLeagues,
  resetArena,
} from './screens/leagues.ts';
import { memberElementChoices, memberMeta, renderRoster, reviveGuildMember, toggleDeploy } from './screens/roster.ts';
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
  actionLabel,
  hideRuleHelp as clearRuleHelp,
  markPartUsed,
  refreshRuleMarks as paintRuleMarks,
  renderHits as paintHits,
  renderParty as paintParty,
  ruleSentence,
  type RuleTextInput,
  type RulesInput,
} from './screens/rules.ts';
import panelEmblemUrl from '../../assets/ui/panel-emblem.webp';
import { type ReachMark } from '../logic/reach.ts';
import { emptyTally, tallyInto, type BattleTally } from '../logic/tally.ts';

type Speed = number | 'instant';

let speed: Speed = 1;
let currentRun: BattleRun | null = null;
// The run the last battle or floor left. The member cards keep its last HP and rule counts after the fight ends, until
// the next battle begins.
let lastRun: BattleRun | null = null;
let currentDive: DiveState | null = null;
// The guild's dive in progress. The departure screen keeps its rows until the dive starts.
let currentGuildDive: GuildDive | null = null;
let timer: number | null = null;
let flashTimer: number | null = null;
let lastSeed: number | null = null;
// The seed a test gives the next battle. A page never sets it; the battle takes it once and then draws its own.
let nextSeedForTest: number | null = null;
let labels = new Map<string, string>();
// The rule each member last fired, kept beside its card until the next action replaces it. The field draws the number
// on the card; this map carries it across the seat redraw.
let lastRules = new Map<string, number | null>();
let field: BattleField | null = null;
let board: BuildBoard | null = null;
let started = false;
// How often each rule held in the battle being fought, then in the last one shown. The counts are per party slot and
// rule index; a batch shows the average instead.
let hitTally: BattleTally | null = null;
let shownHits: (BattleTally & { average: boolean }) | null = null;
// The plan chip that just moved stays lit across the seat redraws. The key is the member index and the rule slot; the
// value is the time it stops. The left line follows the member, even when no rule held.
let fightChipGlows = new Map<string, number>();
let fightActGlows = new Map<number, number>();
let fightGlowTimer: number | null = null;
// The examples of the parts the last first win showed, in the order the reveal panel draws them.
let revealExamples: ArenaExample[] = [];
// The result frame the last battle or dive left, so the small button can open it again after a close.
let lastResultBox: HTMLElement | null = null;
// The song the screen plays, so a jingle can return to it, and the timer that brings that song back.
let baseMusic: { name: string; boss: boolean } | null = null;
let jingleTimer: number | null = null;
// The fight's four way-on buttons, moved into the result frame while it is on screen.
const FIGHT_ACTION_IDS = ['glNext', 'glAgain', 'glRebuild', 'glGuildReturn'] as const;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export function startPage(): void {
  if (started) return;
  started = true;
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
  setSpeed(speed);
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
  $<HTMLButtonElement>('glBatch').addEventListener('click', runBatch);
  $<HTMLButtonElement>('glTestRun').addEventListener('click', runArenaTestRun);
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
    musicVolume(resultFrameOpen() ? MUSIC_TUNE.resultDuck : 1);
  }, jingle.ms);
}

// The clear screen's own entrance, passed to the guild frame so the frame does not know the music.
function playClearJingle(): void {
  playJingle('clear');
}

function resultFrameOpen(): boolean {
  return !$('glResult').hidden || !$('glDiveResult').hidden;
}

// Lower the music while a result frame covers the stage, unless a jingle is already playing (its timer lowers it).
function duckResultMusic(open: boolean): void {
  if (jingleTimer !== null) return;
  musicVolume(open ? MUSIC_TUNE.resultDuck : 1);
}

function parseSpeed(value: string | undefined): Speed {
  if (value === 'instant') return 'instant';
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 1;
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
  stopTimer();
  currentRun = null;
  lastRun = null;
  currentDive = null;
  currentGuildDive = null;
  hitTally = null;
  shownHits = null;
  clearFightGlow();
  labels = new Map();
  lastRules = new Map();
  clearFlash();
  if (field) field.clear();
  else $('glStage').replaceChildren();
  $('glLog').replaceChildren();
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  hide($('glResult'));
  hide($('glDiveResult'));
  hide($('glBatchResult'));
  hide($('glBuildBatchResult'));
}

function hide(box: HTMLElement): void {
  if (box === $('glResult') || box === $('glDiveResult')) {
    restoreFightActions();
    lastResultBox = null;
    $('glResultReopen').hidden = true;
    duckResultMusic(false);
  }
  box.hidden = true;
  box.replaceChildren();
  updateStageFilm();
}

// The fight's way-on buttons stay in the top band until a result moves them under the result frame.
function restoreFightActions(): void {
  const controls = document.querySelector<HTMLElement>('#glTopFightControls');
  if (!controls) return;
  const batch = $('glBatch');
  for (const id of FIGHT_ACTION_IDS) {
    const button = $(id);
    if (button.parentElement !== controls) controls.insertBefore(button, batch);
  }
}

function resultActions(): HTMLElement {
  const row = document.createElement('div');
  row.className = 'result-actions';
  for (const id of FIGHT_ACTION_IDS) {
    const button = $(id);
    if (!button.hidden) row.append(button);
  }
  return row;
}

function closeResultFrame(box: HTMLElement): void {
  if (box.hidden) return;
  box.hidden = true;
  lastResultBox = box;
  $('glResultReopen').hidden = false;
  duckResultMusic(false);
  updateStageFilm();
}

function reopenResultFrame(): void {
  const box = lastResultBox;
  if (!box || box.childElementCount === 0) return;
  box.hidden = false;
  $('glResultReopen').hidden = true;
  duckResultMusic(true);
  updateStageFilm();
}

function updateStageFilm(): void {
  $('glStageFilm').hidden = $('glResult').hidden && $('glDiveResult').hidden;
}

// Start counting the rules that hold in the battle about to run. The previous battle's last HP and counts leave the
// member cards here.
function beginHits(): void {
  lastRun = null;
  hitTally = emptyTallyForRows();
  shownHits = null;
  clearFightGlow();
  renderHits();
}

// A moved plan lights its chip and the member's left line for the same short time as a rule row in the builder.
function markFightMove(event: BattleEvent): void {
  const memberIndex = Number(event.actorId.split('-').pop());
  const until = performance.now() + VIEW_TUNE.ruleFlashSec * 1000;
  fightActGlows.set(memberIndex, until);
  if (event.rule !== null) fightChipGlows.set(`${memberIndex}:${event.rule}`, until);
  if (fightGlowTimer !== null) window.clearTimeout(fightGlowTimer);
  fightGlowTimer = window.setTimeout(() => {
    fightGlowTimer = null;
    fightChipGlows = new Map();
    fightActGlows = new Map();
    renderFightSeats();
  }, VIEW_TUNE.ruleFlashSec * 1000);
}

function fightChipLit(memberIndex: number, slotIndex: number): boolean {
  const until = fightChipGlows.get(`${memberIndex}:${slotIndex}`);
  return until !== undefined && until > performance.now();
}

function fightMemberActing(memberIndex: number): boolean {
  const until = fightActGlows.get(memberIndex);
  return until !== undefined && until > performance.now();
}

function clearFightGlow(): void {
  if (fightGlowTimer !== null) {
    window.clearTimeout(fightGlowTimer);
    fightGlowTimer = null;
  }
  fightChipGlows = new Map();
  fightActGlows = new Map();
}

function emptyTallyForRows(): BattleTally {
  return emptyTally(activeRules().map(rules => rules.length));
}

function updateAgain(): void {
  $<HTMLButtonElement>('glAgain').disabled = lastSeed === null;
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
  return currentRun !== null && !currentRun.done;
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
  lastSeed = dive.seed;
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
  $('glBatch').hidden = isArenaMode() || isDungeonMode();
  closeFightInfo();
  prepareFightActions();
  if (isDungeonMode()) {
    $('glAgain').hidden = true;
    $('glRebuild').hidden = true;
  }
  renderFightTitle();
  labelControls();
  renderFightSeats();
}

// The info popup keeps the matchup chart and the battle's seed out of the fight's top row until asked for.
function toggleFightInfo(): void {
  setFightInfoOpen($('glFightInfo').hidden);
}

function closeFightInfo(): void {
  setFightInfoOpen(false);
}

function setFightInfoOpen(open: boolean): void {
  if (open) setSoundMenuOpen(false);
  $('glFightInfo').hidden = !open;
  $<HTMLButtonElement>('glFightInfoButton').setAttribute('aria-expanded', String(open));
}

// Before a result, the fight offers "Again" and "Rebuild"; the result swaps in the next match or the guild.
function prepareFightActions(): void {
  $('glNext').hidden = true;
  $('glGuildReturn').hidden = true;
  $('glAgain').hidden = false;
  $('glRebuild').hidden = false;
  $('glResultReopen').hidden = true;
  for (const id of FIGHT_ACTION_IDS) {
    $<HTMLButtonElement>(id).classList.remove('primary');
  }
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

function renderFightTitle(): void {
  const parts = fightHeadingParts();
  $('glFightLeague').textContent = parts.line;
  $('glFightTitle').textContent = parts.title;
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

// The reward's skills also get their explanation, so a match says what its prize does before the fight.
function arenaPartDescription(part: ArenaPart): string | null {
  if (part.kind === 'condition') {
    const condition = makeCondition(part.condition, { kind: 'nearestEnemy' });
    return describeCondition(condition);
  }
  if (part.kind === 'action') return describeAction(part.action, currentOpponents().length || undefined);
  return null;
}

// The reveal names a part's kind apart from its name, so "an ally" does not read as "Ally: swordsman".
function arenaPartKind(part: ArenaPart): string {
  return t(`arena.partKind.${part.kind}`);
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
    hits: shownHits,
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
  speed = next;
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(button => {
    button.classList.toggle('active', button.dataset.speed === speedKey(next));
  });
  if (next !== 'instant') return;
  if (currentGuildDive && !currentGuildDive.end) finishGuildDive();
  else if (currentDive && !currentDive.end) finishDive();
  else if (currentRun && !currentRun.done) finishRun();
}

function randomSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
}

// A test decides the seed the next battle starts from, so the run is the same every time. The next battle takes it
// once; after that the page draws its own seeds again. Not used by the game itself.
export function setNextSeedForTest(seed: number | null): void {
  nextSeedForTest = seed === null ? null : seed >>> 0;
}

function nextSeed(): number {
  if (nextSeedForTest === null) return randomSeed();
  const seed = nextSeedForTest;
  nextSeedForTest = null;
  return seed;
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
  stopTimer();
  currentDive = null;
  beginHits();
  if (newSeed || lastSeed === null) lastSeed = nextSeed();
  const seed = lastSeed;
  setLastArenaMatch(arenaMatch());
  currentRun = startArenaBattle(guildArena(), arenaMatch(), seed);
  $('glSeed').textContent = String(seed);
  updateAgain();
  hide($('glResult'));
  hide($('glDiveResult'));
  hide($('glBatchResult'));
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  renderStage(currentRun);
  if (speed === 'instant') finishRun();
  else scheduleTick();
}

function startDive(newSeed: boolean): void {
  stopTimer();
  if (newSeed || lastSeed === null) lastSeed = nextSeed();
  const seed = lastSeed;
  currentDive = createDive({
    dungeon: dungeonId(),
    seed,
    level: pageData().level,
    retreat: [pageData().retreat],
    partyGambits: pageData().rules,
  });
  $('glSeed').textContent = String(seed);
  updateAgain();
  hide($('glResult'));
  hide($('glDiveResult'));
  hide($('glBatchResult'));
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  startDiveFloor();
}

function startDiveFloor(): void {
  const dive = currentDive;
  if (!dive || dive.end) return;
  beginHits();
  currentRun = startDiveBattle(dive);
  renderStage(currentRun);
  renderDiveStatus();
  if (speed === 'instant') finishDive();
  else scheduleTick();
}

// The guild's dive starts from the departure screen's party, seats and retreat rows. The dive joins the guild's list
// while it runs; the end settles its reward and takes it off the list.
function startGuildDiveRun(newSeed: boolean): void {
  stopTimer();
  currentDive = null;
  if (newSeed || lastSeed === null) lastSeed = nextSeed();
  const seed = lastSeed;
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
  hide($('glResult'));
  hide($('glDiveResult'));
  hide($('glBatchResult'));
  $('glLog').replaceChildren();
  $('glRetreat')
    .querySelectorAll('.hit, .flash')
    .forEach(element => element.classList.remove('hit', 'flash'));
  startGuildDiveFloor();
}

function startGuildDiveFloor(): void {
  const dive = currentGuildDive;
  if (!dive || dive.end) return;
  beginHits();
  currentRun = startGuildDiveBattle(guildArena(), dive);
  renderStage(currentRun);
  renderGuildDiveStatus();
  if (speed === 'instant') finishGuildDive();
  else scheduleTick();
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
  stopTimer();
  currentDive = null;
  beginHits();
  if (newSeed || lastSeed === null) lastSeed = nextSeed();
  const seed = lastSeed;
  currentRun = createBattle({
    encounter: pageData().encounter,
    seed,
    level: pageData().level,
    partyGambits: pageData().rules,
  });
  $('glSeed').textContent = String(seed);
  updateAgain();
  hide($('glResult'));
  hide($('glDiveResult'));
  hide($('glBatchResult'));
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  $('glLog').replaceChildren();
  renderStage(currentRun);
  if (speed === 'instant') finishRun();
  else scheduleTick();
}

function finishRun(): void {
  const run = currentRun;
  if (!run) return;
  stopTimer();
  while (!run.done) {
    stepBattle(run);
    applyEvents(run, false);
  }
  field?.update(run);
  renderFightSeats(run);
  lastRun = run;
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
  if (isArenaMode()) {
    endArenaMatch(run);
    currentRun = null;
  } else {
    showResult(battleResult(run));
  }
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
  const box = $('glResult');
  restoreFightActions();
  box.replaceChildren();
  revealExamples = [];
  const last = lastArenaMatch();
  const match = last === null ? null : ARENA_MATCHES[last];
  box.append(resultHeadline(t(`result.${result.outcome}`), result.outcome));
  box.append(resultMatchName(match ? t(`arena.match.${match.id}`) : ''));
  const next = settle.won ? nextLeagueMatch() : null;
  const nextMatch = next === null ? null : ARENA_MATCHES[next];
  const facts = [
    t('result.time', { sec: result.sec.toFixed(1) }),
    t('result.hp', { ally: pct(result.allyHpRatio), enemy: pct(result.enemyHpRatio) }),
  ];
  if (nextMatch) facts.push(t('arena.nextMatch', { match: t(`arena.match.${nextMatch.id}`) }));
  box.append(resultFacts(facts));
  // A conquest shows the member it brought, any seat it opened, and the skills, slots and stats its new rank opened,
  // in the same frame as the new parts.
  if (settle.recruited.length || settle.alwaysRewards.length) {
    box.append(conquestReveal(settle.recruited, settle.alwaysRewards, settle.masteryUnlocks));
  }
  // A first win shows the parts it added, each with one way to use it.
  if (settle.rewards.length) {
    revealExamples = settle.rewards.map(part => part.example);
    box.append(rewardReveal(settle.rewards));
  } else if (settle.won) {
    box.append(resultNote(t('arena.replayWon')));
  } else {
    box.append(resultNote(t('arena.loseHint')));
  }
  // Name each league the win finished under the reward frame.
  for (const league of settle.conquered) {
    box.append(resultNote(t('guild.conqueredLine', { league: t(`league.${league.id}`) })));
  }
  renderArenaResultActions(settle);
  box.append(resultActions());
  box.append(resultCloseButton());
  box.hidden = false;
  lastResultBox = box;
  $('glResultReopen').hidden = true;
  updateStageFilm();
  const jingle: JingleKind | null =
    settle.conquered.length > 0
      ? 'conquest'
      : result.outcome === 'win'
        ? 'win'
        : result.outcome === 'lose'
          ? 'lose'
          : null;
  if (jingle) playJingle(jingle);
  else duckResultMusic(true);
  playResultSfx(result.outcome);
  playRewardSfx(settle);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

// The result picks the main way on: the next match, a rebuild after a loss, or the guild after a conquest.
function renderArenaResultActions(settle: ReturnType<typeof finishArenaMatch>): void {
  prepareFightActions();
  $('glBatch').hidden = true;
  if (!settle.won) {
    $<HTMLButtonElement>('glRebuild').classList.add('primary');
    return;
  }
  const next = nextLeagueMatch();
  if (settle.conquered.length > 0 || next === null) {
    $('glAgain').hidden = true;
    $('glRebuild').hidden = true;
    $('glGuildReturn').hidden = false;
    $<HTMLButtonElement>('glGuildReturn').classList.add('primary');
    return;
  }
  $('glRebuild').hidden = true;
  $('glNext').hidden = false;
  $<HTMLButtonElement>('glNext').classList.add('primary');
}

// The conquest frame: the member who joins, the seat it opened, and one short line for each skill, slot and stat gain
// the new rank opened.
function conquestReveal(
  members: readonly GuildMember[],
  alwaysRewards: readonly ArenaPart[],
  unlocks: readonly MasteryUnlock[],
): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  head.append(heading(t('guild.conquest.title'), 'arena-reveal-title', 'span'));
  box.append(head);
  for (const member of members) box.append(memberRevealItem(member));
  const seats = alwaysRewards.reduce((sum, part) => (part.kind === 'seats' ? sum + part.seats : sum), 0);
  if (seats > 0) box.append(textLine(t('guild.conquest.seats', { n: seats })));
  const lines = masteryUnlockLines(unlocks);
  if (lines) box.append(lines);
  return box;
}

// What the conquest's new rank opened, one line per changed thing: the member's name and the skill, rule slot or stat
// gain, with no explanation. A stat gain every member gets folds into one "all" line.
function masteryUnlockLines(unlocks: readonly MasteryUnlock[]): HTMLElement | null {
  const lines: string[] = [];
  const gains = new Set<number>();
  const statGains = new Map<string, number>();
  for (const unlock of unlocks) {
    const name = t(`member.${unlock.member.id}`);
    for (const action of unlock.actions) lines.push(unlockLine(name, t(`action.${action}`)));
    if (unlock.slots > 0) {
      const after = memberSlotsFor(guildParts(guildArena()), unlock.member, unlock.rank);
      lines.push(unlockLine(name, t('guild.conquest.slots', { before: after - unlock.slots, after })));
    }
    if (unlock.statGain > 0) {
      gains.add(unlock.statGain);
      statGains.set(name, unlock.statGain);
    }
  }
  if (gains.size === 1 && statGains.size === guildArena().roster.length) {
    const [gain] = gains;
    if (gain !== undefined) {
      lines.push(unlockLine(t('guild.conquest.all'), t('guild.conquest.stat', { pct: Math.round(gain * 100) })));
    }
  } else {
    for (const [name, gain] of statGains) {
      lines.push(unlockLine(name, t('guild.conquest.stat', { pct: Math.round(gain * 100) })));
    }
  }
  if (lines.length === 0) return null;
  const box = document.createElement('div');
  box.className = 'arena-reveal-lines';
  for (const line of lines) {
    const item = document.createElement('div');
    item.className = 'arena-reveal-line';
    item.textContent = line;
    box.append(item);
  }
  return box;
}

function unlockLine(name: string, text: string): string {
  return t('guild.conquest.unlock', { name, text });
}

function memberRevealItem(member: GuildMember): HTMLElement {
  const item = document.createElement('div');
  item.className = 'arena-reveal-part fresh';
  const name = document.createElement('div');
  name.className = 'arena-reveal-name';
  name.textContent = t(`member.${member.id}`);
  const desc = document.createElement('div');
  desc.className = 'arena-reveal-desc';
  desc.textContent = memberMeta(guildArena(), member);
  item.append(name, desc);
  return item;
}

// The parts a first win added: what each one is, what it does, and a rule that shows how to use it.
function rewardReveal(parts: readonly ArenaPart[]): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  head.append(heading(t('arena.reveal.title'), 'arena-reveal-title', 'span'));
  box.append(head);
  const grid = document.createElement('div');
  grid.className = 'arena-reveal-grid';
  parts.forEach((part, index) => grid.append(rewardRevealPart(part, index)));
  box.append(grid);
  return box;
}

function rewardRevealPart(part: ArenaPart, index: number): HTMLElement {
  const item = document.createElement('div');
  item.className = 'arena-reveal-part fresh';
  const name = document.createElement('div');
  name.className = 'arena-reveal-name';
  const kind = document.createElement('span');
  kind.className = 'arena-reveal-kind';
  kind.textContent = arenaPartKind(part);
  const label = document.createElement('span');
  label.textContent = arenaPartName(part);
  name.append(kind, label);
  item.append(name);
  const desc = arenaPartDescription(part);
  if (desc) {
    const line = document.createElement('div');
    line.className = 'arena-reveal-desc';
    line.textContent = desc;
    item.append(line);
  }
  const example = document.createElement('div');
  example.className = 'arena-reveal-example';
  const text = document.createElement('span');
  text.textContent = t('arena.reveal.example', {
    className: t(`class.${part.example.classKind}`),
    when: t(`condition.${part.example.condition}`),
    then: t(`action.${part.example.action}`),
  });
  const build = document.createElement('button');
  build.type = 'button';
  build.className = 'arena-reveal-build';
  build.dataset.buildExample = String(index);
  build.textContent = t('arena.reveal.build');
  example.append(text, build);
  item.append(example);
  return item;
}

// The class's topmost row still at the plain attack, or its bottom row when every row is taken.
function applyArenaExample(index: number): void {
  const example = revealExamples[index];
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

function closeRewardReveal(): void {
  $('glResult').querySelector('.arena-reveal')?.remove();
  revealExamples = [];
}

// One animated floor has ended: show the cleared floor and the retreat check, then wait before the next floor.
function endDiveFloor(run: BattleRun): void {
  const dive = currentDive;
  if (!dive) return;
  stopTimer();
  const record = finishFloor(dive, run);
  showBetween(record);
  playFloorSfx(record);
  if (record.retreat && record.retreat.held !== null) markRetreatHit();
  const wait = VIEW_TUNE.betweenSec * 1000;
  if (dive.end) {
    timer = window.setTimeout(() => {
      timer = null;
      showDiveResult(dive);
    }, wait);
  } else {
    timer = window.setTimeout(() => {
      timer = null;
      startDiveFloor();
    }, wait);
  }
}

// The instant dive: every floor in a row, with the between-floor lines shown for the last floor only.
function finishDive(): void {
  const dive = currentDive;
  if (!dive) return;
  stopTimer();
  while (!dive.end) {
    let run = currentRun;
    if (!run || run.done) {
      run = startDiveBattle(dive);
      currentRun = run;
      renderStage(run);
      renderDiveStatus();
    }
    while (!run.done) {
      stepBattle(run);
      applyEvents(run, false);
    }
    field?.update(run);
    renderFightSeats(run);
    lastRun = run;
    const record = finishFloor(dive, run);
    showBetween(record);
    if (record.retreat && record.retreat.held !== null) markRetreatHit();
    currentRun = null;
  }
  showDiveResult(dive);
}

// One animated floor of the guild's dive has ended: show the cleared floor and the retreat row that held, then wait.
function endGuildDiveFloor(run: BattleRun): void {
  const dive = currentGuildDive;
  if (!dive) return;
  stopTimer();
  const record = finishGuildDiveFloor(guildArena(), dive, run);
  writeGuildProgress(guildArena());
  showGuildBetween(record);
  playFloorSfx(record);
  if (record.retreat && record.retreat.held !== null) markRetreatHit(record.retreat.held);
  const wait = VIEW_TUNE.betweenSec * 1000;
  if (dive.end) {
    timer = window.setTimeout(() => {
      timer = null;
      showGuildDiveResult(dive);
    }, wait);
  } else {
    timer = window.setTimeout(() => {
      timer = null;
      startGuildDiveFloor();
    }, wait);
  }
}

// The instant guild dive: every floor in a row, with the between-floor lines shown for the last floor only.
function finishGuildDive(): void {
  const dive = currentGuildDive;
  if (!dive) return;
  stopTimer();
  while (!dive.end) {
    let run = currentRun;
    if (!run || run.done) {
      run = startGuildDiveBattle(guildArena(), dive);
      currentRun = run;
      renderStage(run);
      renderGuildDiveStatus();
    }
    while (!run.done) {
      stepBattle(run);
      applyEvents(run, false);
    }
    field?.update(run);
    renderFightSeats(run);
    lastRun = run;
    const record = finishGuildDiveFloor(guildArena(), dive, run);
    showGuildBetween(record);
    if (record.retreat && record.retreat.held !== null) markRetreatHit(record.retreat.held);
    currentRun = null;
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
  const result = guildDiveResult(guildArena(), dive);
  const box = $('glDiveResult');
  restoreFightActions();
  box.replaceChildren();
  prepareFightActions();
  $('glBatch').hidden = true;
  const tone: BattleOutcome = result.end === 'clear' ? 'win' : result.end === 'wipe' ? 'lose' : 'draw';
  box.append(resultHeadline(t(`dive.end.${result.end}`), tone));
  box.append(resultMatchName(t(`dungeon.${dive.dungeon}`)));
  box.append(resultFacts([t('dive.depth', { n: result.depth }), t('dive.materials', { n: result.money })]));
  const shares = diveExpShares(dive);
  if (shares.some(share => share.exp > 0)) {
    box.append(resultNote(t('dive.expTitle')));
    const list = document.createElement('div');
    list.className = 'dive-exp';
    for (const share of shares) {
      const row = document.createElement('div');
      row.className = 'dive-exp-row';
      const name = document.createElement('span');
      name.className = 'dive-exp-name';
      name.textContent = `${t(`member.${share.id}`)} `;
      const amount = document.createElement('span');
      amount.className = 'dive-exp-value';
      amount.textContent = String(share.exp);
      row.append(name, amount);
      list.append(row);
    }
    box.append(list);
  }
  if (result.end === 'wipe') {
    box.append(resultNote(t('dive.strandedNote', { floor: dive.floorIndex + 1 })));
  }
  if (result.floors.length) {
    box.append(resultNote(t('dive.floorsTitle')));
    for (const floor of result.floors) box.append(diveTraceRow(floor));
  }
  $('glAgain').hidden = true;
  $('glRebuild').hidden = true;
  $('glGuildReturn').hidden = false;
  $<HTMLButtonElement>('glGuildReturn').classList.add('primary');
  box.append(resultActions());
  box.append(resultCloseButton());
  box.hidden = false;
  lastResultBox = box;
  $('glResultReopen').hidden = true;
  updateStageFilm();
  const jingle: JingleKind | null = result.end === 'clear' ? 'win' : null;
  if (jingle) playJingle(jingle);
  else duckResultMusic(true);
  playDiveEndSfx(result.end);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

// The dive's experience split the same way the guild pays it: an even share with the remainder to the first members.
function diveExpShares(dive: GuildDive): { id: string; exp: number }[] {
  const count = dive.members.length;
  if (count === 0) return [];
  const share = Math.floor(dive.exp / count);
  let rest = dive.exp - share * count;
  return dive.members.map(member => {
    const extra = rest > 0 ? 1 : 0;
    rest -= extra;
    return { id: member.id, exp: share + extra };
  });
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
  const result = diveResult(dive);
  const box = $('glDiveResult');
  restoreFightActions();
  box.replaceChildren();
  prepareFightActions();
  const tone: BattleOutcome = result.end === 'clear' ? 'win' : result.end === 'wipe' ? 'lose' : 'draw';
  box.append(resultHeadline(t(`dive.end.${result.end}`), tone));
  box.append(resultMatchName(t(`dungeon.${dungeonId()}`)));
  box.append(
    resultFacts([t('dive.depth', { n: result.depth }), t('dive.reward', { exp: result.exp, money: result.money })]),
  );
  if (result.floors.length) {
    box.append(resultNote(t('dive.floorsTitle')));
    for (const floor of result.floors) box.append(diveTraceRow(floor));
  }
  $<HTMLButtonElement>('glAgain').classList.add('primary');
  box.append(resultActions());
  box.append(resultCloseButton());
  box.hidden = false;
  lastResultBox = box;
  $('glResultReopen').hidden = true;
  updateStageFilm();
  const jingle: JingleKind | null = result.end === 'clear' ? 'win' : null;
  if (jingle) playJingle(jingle);
  else duckResultMusic(true);
  playDiveEndSfx(result.end);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

function diveTraceRow(floor: ReturnType<typeof finishFloor>): HTMLElement {
  const row = document.createElement('div');
  row.className = 'dive-trace';
  const label = document.createElement('span');
  label.textContent = t('dive.floorRow', { n: floor.floor, name: t(`encounter.${floor.encounter}`) });
  const bar = document.createElement('div');
  bar.className = 'bar gl-bar gl-bar-hp hp';
  const fill = document.createElement('span');
  fill.style.width = `${Math.max(0, Math.min(1, floor.hpRatio)) * 100}%`;
  bar.append(fill);
  const text = document.createElement('span');
  text.className = 'dive-pct';
  text.textContent = pct(floor.hpRatio);
  row.append(label, bar, text);
  return row;
}

function scheduleTick(extraSec = 0): void {
  stopTimer();
  const run = currentRun;
  if (!run || run.done) return;
  const multiplier = speed === 'instant' ? 1 : speed;
  const ms = (BATTLE_TUNE.dt * 1000) / multiplier + extraSec * 1000;
  timer = window.setTimeout(() => {
    timer = null;
    const active = currentRun;
    if (!active || active.done) return;
    const wasAlive = livingIds(active);
    const wasAirborne = airborneIds(active);
    const wasCasting = castingIds(active);
    stepBattle(active);
    field?.update(active);
    const fell = [...wasAlive].some(id => !isAlive(active, id));
    applyEvents(active, true);
    playStepSounds(active, wasAlive, wasAirborne, wasCasting);
    if (active.done) {
      if (currentGuildDive) endGuildDiveFloor(active);
      else if (currentDive) endDiveFloor(active);
      else if (isArenaMode()) endArenaMatch(active);
      else showResult(battleResult(active));
    } else scheduleTick(fell ? VIEW_TUNE.downSlowSec : 0);
  }, ms);
}

function livingIds(run: BattleRun): Set<string> {
  const ids = new Set<string>();
  for (const unit of [...run.allies, ...run.enemies]) if (unit.alive) ids.add(unit.id);
  return ids;
}

function isAlive(run: BattleRun, id: string): boolean {
  for (const unit of [...run.allies, ...run.enemies]) if (unit.id === id) return unit.alive;
  return false;
}

function airborneIds(run: BattleRun): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const enemy of run.enemies) if (enemy.alive) map.set(enemy.id, enemy.airborne);
  return map;
}

function castingIds(run: BattleRun): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const enemy of run.enemies) if (enemy.alive) map.set(enemy.id, enemy.casting);
  return map;
}

function actorSfxInfo(run: BattleRun, id: string): SfxActor | null {
  for (const ally of run.allies) {
    if (ally.id === id) return { attack: ally.attack, classKind: ally.classKind, side: 'ally' };
  }
  for (const enemy of run.enemies) {
    if (enemy.id === id) return { attack: enemy.attack, classKind: null, side: 'enemy' };
  }
  return null;
}

// The battle's own sounds: the events of this step, the two sides' fallen, and a flying enemy taking off or landing.
// "instant" says nothing here; only the result's sound follows.
function playStepSounds(
  run: BattleRun,
  beforeAlive: ReadonlySet<string>,
  beforeAirborne: ReadonlyMap<string, boolean>,
  beforeCasting: ReadonlyMap<string, boolean>,
): void {
  if (speed === 'instant') return;
  playSfxCues(
    battleSfxCues(run.events, id => actorSfxInfo(run, id), speed, run.steps),
    (name, gap, accent) => playSfx(name, gap, accent),
  );
  for (const enemy of run.enemies) {
    if (beforeCasting.get(enemy.id) === true && !enemy.casting) stopCast();
  }
  for (const unit of run.allies) {
    if (beforeAlive.has(unit.id) && !unit.alive) sfx('gl.allyDown', SFX_GAP['gl.allyDown']);
  }
  for (const unit of run.enemies) {
    if (beforeAlive.has(unit.id) && !unit.alive) sfx('gl.enemyDown', SFX_GAP['gl.enemyDown']);
  }
  for (const enemy of run.enemies) {
    const was = beforeAirborne.get(enemy.id);
    if (was === undefined || !enemy.alive || was === enemy.airborne) continue;
    if (speed >= 4 && run.steps % 2 === 1) continue;
    const name = enemy.airborne ? 'gl.takeoff' : 'gl.land';
    sfx(name, SFX_GAP[name]);
  }
}

function stopTimer(): void {
  if (timer === null) return;
  window.clearTimeout(timer);
  timer = null;
}

function renderStage(run: BattleRun): void {
  labels = new Map();
  lastRules = new Map();
  for (const unit of [...run.allies, ...run.enemies]) labels.set(unit.id, unitLabel(unit, run));
  field?.render(run);
  renderFightSeats(run);
}

// The fight screen's plan rows: the front row on top, the back row below, one card for each member. A card carries the
// face, name and seat, HP bar and numbers, action bar, and one chip for each rule with the count this battle chose it.
// A member pushed into the other row joins that row; a downed member keeps its old seat as a thin line above the living
// member pushed into it. After the battle ends, the last run keeps the cards at their last HP and counts.
function renderFightSeats(run: BattleRun | null = currentRun ?? lastRun): void {
  const box = $('glFightSeats');
  // The old card positions let a pushed card slide from its old seat to the new one.
  const before = new Map<string, DOMRect>();
  for (const card of box.querySelectorAll<HTMLElement>('.seat[data-id]')) {
    const id = card.dataset.id;
    if (id) before.set(id, card.getBoundingClientRect());
  }
  const pushed = new Set<string>();
  for (const event of run?.events ?? []) {
    if (event.action === 'pushFront' && event.fromSeat && event.toSeat) pushed.add(event.actorId);
  }
  box.replaceChildren();
  const party = activeParty();
  const entries = party.map((slot, index) => {
    const ally = run?.allies[index] ?? null;
    return { slot, index, seat: ally?.seat ?? slot.seat ?? index + 1, ally };
  });
  for (const row of ['front', 'back'] as const) {
    const rowEntries = entries.filter(entry => seatRow(entry.seat) === row).sort((a, b) => a.seat - b.seat);
    if (!rowEntries.length) continue;
    const cells: { seat: number; entries: (typeof entries)[number][] }[] = [];
    for (const entry of rowEntries) {
      const last = cells[cells.length - 1];
      if (last && last.seat === entry.seat) last.entries.push(entry);
      else cells.push({ seat: entry.seat, entries: [entry] });
    }
    const line = document.createElement('div');
    line.className = `seat-row seat-row-${row}`;
    // Three cards in a row leave less width for the chips, so that row drops the chip words one step.
    if (cells.length >= 3) line.classList.add('seat-row-three');
    const label = document.createElement('span');
    label.className = 'seat-row-label';
    label.textContent = t(`row.${row}`);
    const grid = document.createElement('div');
    grid.className = 'seat-grid';
    // A row of one or two cards keeps each card within half the row, so a lone member does not stretch across it.
    grid.style.gridTemplateColumns = `repeat(${Math.max(2, cells.length)}, minmax(0, 1fr))`;
    for (const cell of cells) {
      // When every member sharing a seat has fallen, no card stays at full size: the small cards line up side by side.
      const allDowned =
        cell.entries.length > 1 && cell.entries.every(entry => entry.ally !== null && !entry.ally.alive);
      const cards = cell.entries.map(entry => {
        const rules = run?.allies[entry.index]?.gambitRules ?? activeRules()[entry.index] ?? [];
        const card = seatCard(entry.index, entry.seat, entry.ally, run?.tune.gaugeMax ?? BATTLE_TUNE.gaugeMax, rules);
        // A downed member keeps its old seat beside the member pushed into it, as a thin line above the living one.
        if (cell.entries.length > 1 && entry.ally && !entry.ally.alive) card.classList.add('seat-layered');
        return card;
      });
      if (cards.length === 1) {
        grid.append(cards[0]);
        continue;
      }
      const stack = document.createElement('div');
      stack.className = 'seat-stack';
      // Two fallen members in one seat are drawn as two small cards beside each other, not one over the other.
      if (allDowned) stack.classList.add('seat-stack-downed');
      stack.append(...cards);
      grid.append(stack);
    }
    line.append(label, grid);
    box.append(line);
  }
  // A chip whose words wrap onto a second line drops one size step, so a narrow card still shows the whole sentence.
  for (const chip of box.querySelectorAll<HTMLElement>('.fight-chip')) {
    const words = chip.querySelector<HTMLElement>('.fight-chip-text');
    if (!words) continue;
    const lineHeight = Number.parseFloat(getComputedStyle(words).lineHeight);
    if (lineHeight > 0 && words.getBoundingClientRect().height > lineHeight * 1.5) {
      chip.classList.add('fight-chip-small');
    }
  }
  if (pushed.size && speed !== 'instant') {
    for (const card of box.querySelectorAll<HTMLElement>('.seat[data-id]')) {
      const id = card.dataset.id;
      if (!id || !pushed.has(id)) continue;
      const from = before.get(id);
      if (!from) continue;
      const to = card.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const anim = card.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
        duration: VIEW_TUNE.pushSec * 1000,
        easing: 'ease-out',
      });
      anim.onfinish = () => card.removeAttribute('style');
    }
  }
}

// The status tags sit in the name row, so a member with many of them keeps the card's height. Two tags show and the
// rest fold into one more tag; the title carries the whole list.
const SEAT_MARK_LIMIT = 2;
// A card with this many rules gets the tighter chip rows, so the third rule still fits the card's height.
const SEAT_COMPACT_RULES = 3;

function seatMarks(marks: readonly { text: string; interrupt?: boolean }[]): HTMLElement {
  const box = document.createElement('span');
  box.className = 'seat-marks';
  box.title = marks.map(mark => mark.text).join(t('list.sep'));
  for (const mark of marks.slice(0, SEAT_MARK_LIMIT)) {
    const tag = document.createElement('span');
    tag.className = mark.interrupt ? 'seat-mark seat-interrupt' : 'seat-mark';
    tag.textContent = mark.text;
    if (!mark.interrupt) tag.style.color = VIEW_TUNE.statusMarkColor;
    box.append(tag);
  }
  if (marks.length > SEAT_MARK_LIMIT) {
    const more = document.createElement('span');
    more.className = 'seat-mark seat-mark-more';
    more.textContent = t('battle.statusMore', { n: marks.length - SEAT_MARK_LIMIT });
    more.style.color = VIEW_TUNE.statusMarkColor;
    box.append(more);
  }
  return box;
}

function seatCard(
  index: number,
  seat: number,
  ally: BattleRun['allies'][number] | null,
  gaugeMax: number,
  rules: readonly GambitRule[],
): HTMLElement {
  const item = document.createElement('div');
  item.className = 'seat';
  item.dataset.seat = String(seat);
  if (ally) {
    item.dataset.id = ally.id;
    if (!ally.alive) item.classList.add('downed');
    if (field?.isSelected(ally.id)) item.classList.add('selected');
    item.addEventListener('click', () => field?.toggleSelect(ally.id));
  }
  // The member who just moved keeps a thin amber line at its left edge while its chip glows.
  if (fightMemberActing(index)) item.classList.add('act');
  const classKind = ally?.classKind ?? activeParty()[index]?.classKind ?? 'swordsman';

  const memberId = activeMember(index)?.id;
  const faceUrl = memberId ? memberFaceUrl(memberId) : null;
  let emblem: HTMLElement;
  if (faceUrl) {
    emblem = faceImage({ className: 'seat-emblem', src: faceUrl, hidden: true });
  } else {
    const span = document.createElement('span');
    span.className = 'seat-emblem';
    span.style.setProperty('--gl-emblem-url', `url(${emblemImage(classKind)})`);
    emblem = span;
  }

  const body = document.createElement('div');
  body.className = 'seat-body';
  const head = document.createElement('div');
  head.className = 'seat-head';
  const name = document.createElement('span');
  name.className = 'seat-name';
  name.textContent = memberName(index);
  const cls = document.createElement('span');
  cls.className = 'seat-class';
  cls.textContent = t('battle.seatLabel', { row: t(`row.${seatRow(seat)}`), seat });
  head.append(name, cls);
  const held = ally ? lastRules.get(ally.id) : undefined;
  if (held !== undefined && held !== null) {
    const rule = document.createElement('span');
    rule.className = 'rule-badge seat-rule';
    rule.textContent = t('battle.ruleTag', { n: held + 1 }).trim();
    head.append(rule);
  }
  body.append(head);

  body.append(seatBar('hp', t('battle.hpLabel'), ally?.hp ?? null, ally?.maxHp ?? null));
  if (ally) {
    if (ally.maxMp > 0) body.append(seatBar('mp', t('battle.mpLabel'), ally.mp, ally.maxMp));
    else if (ally.maxSpirit > 0) body.append(seatBar('spirit', t('battle.spiritLabel'), ally.spirit, ally.maxSpirit));
    const marks: { text: string; interrupt?: boolean }[] = [];
    if (ally.taunting) marks.push({ text: t('field.taunt') });
    if (ally.guarding) marks.push({ text: t('field.guard') });
    if (ally.covering) marks.push({ text: t('field.cover') });
    if (ally.slowTimer > 0) marks.push({ text: t('field.slow') });
    if (ally.wardTimer > 0) marks.push({ text: t('field.ward') });
    if (ally.classKind === 'archer' && ally.interrupts > 0) {
      marks.push({ text: t('field.interrupts', { n: ally.interrupts }), interrupt: true });
    }
    if (marks.length) head.append(seatMarks(marks));
  }

  const action = document.createElement('div');
  action.className = 'fight-action';
  const untilLabel = document.createElement('span');
  untilLabel.className = 'fight-action-label';
  untilLabel.textContent = t('battle.actionUntil');
  const gauge = document.createElement('div');
  gauge.className = 'seat-gauge gl-bar gl-bar-action';
  const gaugeFill = document.createElement('span');
  const gaugeRatio = ally ? Math.max(0, Math.min(1, ally.gauge / gaugeMax)) : 0;
  gaugeFill.style.width = `${gaugeRatio * 100}%`;
  gauge.append(gaugeFill);
  if (ally && ally.slowTimer > 0) gauge.classList.add('slowed');
  action.append(untilLabel, gauge);
  body.append(action);

  const chips = document.createElement('div');
  chips.className = 'fight-rules';
  if (rules.length >= SEAT_COMPACT_RULES) chips.classList.add('fight-rules-many');
  rules.forEach((rule, slot) => {
    const count = hitTally?.hits[index]?.[slot] ?? 0;
    chips.append(
      fightChip({
        index,
        slot,
        text: `${slot + 1} ${actionLabel(rule.then, ruleTextInput())}`,
        title: ruleSentence(rule.when, rule.then, ruleTextInput()),
        count,
        lit: fightChipLit(index, slot),
      }),
    );
  });
  body.append(chips);

  item.append(emblem, body);
  if (ally && !ally.alive) {
    const down = document.createElement('span');
    down.className = 'seat-down';
    down.textContent = t('field.downed');
    item.append(down);
  }
  return item;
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

function applyEvents(run: BattleRun, animate: boolean): void {
  tallyHits(run.events);
  const log = $('glLog');
  const allies = new Set(run.allies.map(unit => unit.id));
  for (const event of run.events) {
    log.append(eventLine(event));
    // Keep the rule number on the member's card after the seat redraw; an enemy has no member card.
    if (allies.has(event.actorId)) lastRules.set(event.actorId, event.rule);
    if (animate) flashRule(event);
  }
  if (animate) {
    for (const event of run.events) if (allies.has(event.actorId)) markFightMove(event);
    // Redraw after the tally so the chips show this step's counts, then light the row that just moved.
    renderFightSeats(run);
  }
  field?.play(run, animate);
  if (run.events.length) log.scrollTop = log.scrollHeight;
}

// One rule held: count it for the acting member. An enemy's event has no rule number.
function tallyHits(events: readonly BattleEvent[]): void {
  if (hitTally) tallyInto(hitTally, events);
}

// Freeze the battle's counts into the rows. The rows keep reading the same tally after the fight ends, so the member
// cards hold the last battle's counts until the next battle starts. The build rows read shownHits.
function publishHits(): void {
  shownHits = hitTally ? { hits: hitTally.hits, misses: hitTally.misses, average: false } : null;
  renderHits();
}

// Light the rule row that held, or the character's name when no rule held. An enemy has no row to light.
function flashRule(event: BattleEvent): void {
  const run = currentRun;
  if (!run || !run.allies.some(unit => unit.id === event.actorId)) return;
  const memberIndex = Number(event.actorId.split('-').pop());
  const area = $('glParty');
  const target =
    event.rule === null
      ? area.querySelector<HTMLElement>(`[data-member="${memberIndex}"] .member-name`)
      : area.querySelector<HTMLElement>(`.rule[data-member="${memberIndex}"][data-slot="${event.rule}"]`);
  if (!target) return;
  clearFlash();
  target.classList.add('flash');
  target.style.animationDuration = `${VIEW_TUNE.ruleFlashSec}s`;
  flashTimer = window.setTimeout(() => {
    target.classList.remove('flash');
    flashTimer = null;
  }, VIEW_TUNE.ruleFlashSec * 1000);
}

function clearFlash(): void {
  if (flashTimer !== null) {
    window.clearTimeout(flashTimer);
    flashTimer = null;
  }
  $('glParty')
    .querySelectorAll<HTMLElement>('.flash')
    .forEach(element => element.classList.remove('flash'));
}

// A log line with the weak point, the crit and the interrupt kept in their own colors.
function eventLine(event: BattleEvent): HTMLElement {
  const line = document.createElement('div');
  line.className = 'log-line';
  if (event.interrupted && event.targets.length) {
    line.classList.add('log-interrupt');
    line.textContent = formatEvent(event);
    return line;
  }
  const actor = labels.get(event.actorId) ?? event.actorId;
  const rule = event.rule === null ? '' : t('battle.ruleTag', { n: event.rule + 1 });
  const action = t(`action.${event.action}`);
  line.append(document.createTextNode(`${actor} ${rule}${action} → `));
  if (!event.targets.length) {
    line.append(document.createTextNode(t('battle.noTarget')));
  } else {
    event.targets.forEach((target, index) => {
      if (index) line.append(document.createTextNode(t('list.sep')));
      const name = labels.get(target.id) ?? target.id;
      if (target.effect === 'blocked') {
        line.append(document.createTextNode(`${name} ${t('battle.blocked')}`));
      } else if (target.heal > 0) {
        line.append(document.createTextNode(`${name} +${target.heal}`));
      } else if (target.damage > 0) {
        line.append(document.createTextNode(`${name} `));
        const number = document.createElement('span');
        number.textContent = `-${target.damage}`;
        const className =
          target.effect === 'strong'
            ? 'log-weak'
            : target.effect === 'weak'
              ? 'log-faint'
              : target.crit
                ? 'log-crit'
                : '';
        if (className) number.className = className;
        line.append(number);
        if (target.effect === 'strong') line.append(tagSpan(` ${t('battle.strong')}`, 'log-weak'));
        if (target.crit) line.append(tagSpan(` ${t('battle.crit')}`, 'log-crit'));
        if (target.effect === 'weak') line.append(tagSpan(` ${t('battle.weak')}`, 'log-faint'));
      } else {
        line.append(document.createTextNode(name));
      }
    });
  }
  if (event.delayed) line.append(tagSpan(` ${t('battle.delayed')}`, 'log-faint'));
  if (event.aimMoved) line.append(tagSpan(` ${t('battle.aimMoved')}`, 'log-faint'));
  return line;
}

function tagSpan(text: string, className: string): HTMLElement {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

function formatEvent(event: BattleEvent): string {
  const actor = labels.get(event.actorId) ?? event.actorId;
  const rule = event.rule === null ? '' : t('battle.ruleTag', { n: event.rule + 1 });
  const action = t(`action.${event.action}`);
  const targets = event.targets.length
    ? event.targets
        .map(target => {
          const name = labels.get(target.id) ?? target.id;
          if (target.effect === 'blocked') return `${name} ${t('battle.blocked')}`;
          if (target.heal > 0) return `${name} +${target.heal}`;
          if (target.damage > 0) {
            const tags: string[] = [];
            if (target.effect === 'strong') tags.push(t('battle.strong'));
            if (target.effect === 'weak') tags.push(t('battle.weak'));
            if (target.crit) tags.push(t('battle.crit'));
            return `${name} -${target.damage}${tags.map(tag => ` ${tag}`).join('')}`;
          }
          return name;
        })
        .join(t('list.sep'))
    : t('battle.noTarget');
  if (event.interrupted && event.targets.length) {
    const target = labels.get(event.targets[0].id) ?? event.targets[0].id;
    const cast = t(`battle.cast.${event.interruptedCast ?? 'generic'}`);
    return t('battle.interruptLog', { actor, rule, action, target, cast });
  }
  const effects: string[] = [];
  if (event.delayed) effects.push(t('battle.delayed'));
  if (event.aimMoved) effects.push(t('battle.aimMoved'));
  return t('battle.event', { actor, rule, action, targets }) + effects.map(effect => ` ${effect}`).join('');
}
function showResult(result: ReturnType<typeof battleResult>): void {
  publishHits();
  const box = $('glResult');
  restoreFightActions();
  box.replaceChildren();
  prepareFightActions();
  box.append(resultHeadline(t(`result.${result.outcome}`), result.outcome));
  box.append(resultMatchName(t(`encounter.${pageData().encounter}`)));
  box.append(
    resultFacts([
      t('result.time', { sec: result.sec.toFixed(1) }),
      t('result.hp', { ally: pct(result.allyHpRatio), enemy: pct(result.enemyHpRatio) }),
    ]),
  );
  $<HTMLButtonElement>('glAgain').classList.add('primary');
  box.append(resultActions());
  box.append(resultCloseButton());
  box.hidden = false;
  lastResultBox = box;
  $('glResultReopen').hidden = true;
  updateStageFilm();
  const jingle: JingleKind | null = result.outcome === 'win' ? 'win' : result.outcome === 'lose' ? 'lose' : null;
  if (jingle) playJingle(jingle);
  else duckResultMusic(true);
  playResultSfx(result.outcome);
}

// The build screen's test run: fights the chosen league match VIEW_TUNE.batchRuns times with different seeds, then puts
// the average hits beside each rule row and the share of wins in the result box. It never settles the match, so a win
// here does not advance the guild.
function runArenaTestRun(): void {
  if (!isArenaMode()) return;
  stopTimer();
  const base = randomSeed();
  let wins = 0;
  let totalSec = 0;
  const totals = emptyTallyForRows();
  for (let i = 0; i < VIEW_TUNE.batchRuns; i++) {
    const run = startArenaBattle(guildArena(), arenaMatch(), (base + i) >>> 0);
    while (!run.done) {
      stepBattle(run);
      tallyInto(totals, run.events);
    }
    const result = battleResult(run);
    if (result.outcome === 'win') wins++;
    totalSec += result.sec;
  }
  shownHits = {
    hits: totals.hits.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
    misses: totals.misses.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
    average: true,
  };
  hitTally = null;
  renderHits();
  const box = $('glBuildBatchResult');
  box.replaceChildren();
  box.append(titleLine(t('batch.title')));
  box.append(textLine(t('batch.runs', { n: VIEW_TUNE.batchRuns })));
  box.append(textLine(`${t('batch.winRateLabel')}: ${((wins / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`));
  box.append(textLine(t('batch.avgTimeLabel', { sec: (totalSec / VIEW_TUNE.batchRuns).toFixed(1) })));
  box.hidden = false;
}

function runBatch(): void {
  if (isArenaMode() || isDungeonMode()) return;
  stopTimer();
  currentRun = null;
  currentDive = null;
  currentGuildDive = null;
  hitTally = null;
  shownHits = null;
  renderHits();
  hide($('glDiveStatus'));
  if (isDiveMode()) runDiveBatch();
  else runBattleBatch();
}

function runBattleBatch(): void {
  stopTimer();
  hide($('glResult'));
  hide($('glDiveResult'));
  const base = randomSeed();
  let wins = 0;
  let hp = 0;
  const totals = emptyTallyForRows();
  for (let i = 0; i < VIEW_TUNE.batchRuns; i++) {
    const run = createBattle({
      encounter: pageData().encounter,
      seed: (base + i) >>> 0,
      level: pageData().level,
      partyGambits: pageData().rules,
    });
    while (!run.done) {
      stepBattle(run);
      tallyInto(totals, run.events);
    }
    const result = battleResult(run);
    if (result.outcome === 'win') wins++;
    hp += result.allyHpRatio;
  }
  shownHits = {
    hits: totals.hits.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
    misses: totals.misses.map(row => row.map(count => count / VIEW_TUNE.batchRuns)),
    average: true,
  };
  hitTally = null;
  renderHits();
  const box = $('glBatchResult');
  box.replaceChildren();
  box.append(titleLine(t('batch.title')));
  box.append(textLine(t('batch.runs', { n: VIEW_TUNE.batchRuns })));
  box.append(textLine(`${t('batch.winRateLabel')}: ${((wins / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`));
  box.append(textLine(`${t('batch.avgHpLabel')}: ${((hp / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`));
  box.hidden = false;
}

// A hundred dives with different seeds: how each one ended, the depth distribution and the average reward.
function runDiveBatch(): void {
  stopTimer();
  hide($('glResult'));
  hide($('glDiveResult'));
  const base = randomSeed();
  const dungeon = DUNGEONS[dungeonId()];
  const counts: Record<string, number> = { return: 0, clear: 0, wipe: 0 };
  const depths = new Array<number>(dungeon.floors.length + 1).fill(0);
  let depth = 0;
  let exp = 0;
  let money = 0;
  for (let i = 0; i < VIEW_TUNE.batchRuns; i++) {
    const result = runDive({
      dungeon: dungeonId(),
      seed: (base + i) >>> 0,
      level: pageData().level,
      retreat: [pageData().retreat],
      partyGambits: pageData().rules,
    });
    counts[result.end] = (counts[result.end] ?? 0) + 1;
    depths[result.depth] = (depths[result.depth] ?? 0) + 1;
    depth += result.depth;
    exp += result.exp;
    money += result.money;
  }
  const box = $('glBatchResult');
  box.replaceChildren();
  box.append(titleLine(t('dive.batch.title')));
  box.append(textLine(t('batch.runs', { n: VIEW_TUNE.batchRuns })));
  box.append(
    textLine(
      t('dive.batch.outcomes', {
        return: rate(counts.return ?? 0),
        clear: rate(counts.clear ?? 0),
        wipe: rate(counts.wipe ?? 0),
      }),
    ),
  );
  box.append(textLine(t('dive.batch.avgDepth', { n: (depth / VIEW_TUNE.batchRuns).toFixed(1) })));
  box.append(
    textLine(
      t('dive.batch.avgReward', {
        exp: (exp / VIEW_TUNE.batchRuns).toFixed(1),
        money: (money / VIEW_TUNE.batchRuns).toFixed(1),
      }),
    ),
  );
  box.append(textLine(t('dive.batch.distribution')));
  const most = Math.max(...depths);
  depths.forEach((count, floor) => box.append(distributionRow(floor, count, most)));
  box.hidden = false;
}

function rate(count: number): string {
  return `${((count / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`;
}

function distributionRow(floor: number, count: number, most: number): HTMLElement {
  const row = document.createElement('div');
  row.className = 'dive-dist';
  const label = document.createElement('span');
  label.textContent = t('dive.batch.depthLabel', { n: floor });
  const bar = document.createElement('div');
  bar.className = 'bar gl-bar';
  const fill = document.createElement('span');
  fill.style.width = `${most === 0 ? 0 : (count / most) * 100}%`;
  bar.append(fill);
  const number = document.createElement('span');
  number.className = 'dive-count';
  number.textContent = String(count);
  row.append(label, bar, number);
  return row;
}

function resultHeadline(text: string, tone: BattleOutcome): HTMLElement {
  const line = document.createElement('div');
  line.className = `result-headline ${tone}`;
  line.textContent = text;
  return line;
}

// The result's own sound: a win and a loss are the jingle's effect, and a time-up draw is the lower pair.
function playResultSfx(outcome: BattleOutcome): void {
  if (outcome !== 'draw') return;
  sfx('gl.timeout', SFX_GAP['gl.timeout']);
}

function playDiveEndSfx(end: DiveEnd): void {
  if (end === 'clear') return; // the victory jingle already plays
  const name = end === 'wipe' ? 'gl.wipe' : 'gl.diveReturn';
  sfx(name, SFX_GAP[name]);
}

// A cleared floor, then the retreat row that held, a beat later so the two do not overlap.
function playFloorSfx(record: DiveFloor): void {
  if (speed === 'instant') return;
  if (record.outcome === 'win') sfx('gl.floorClear', SFX_GAP['gl.floorClear']);
  if (record.retreat && record.retreat.held !== null) {
    window.setTimeout(() => sfx('gl.retreat', SFX_GAP['gl.retreat']), SFX_TUNE.rewardDelayMs / 2);
  }
}

// The conquest, the companion who joins, and the skill or slot the new rank opens, each a beat after the last.
function playRewardSfx(settle: ReturnType<typeof finishArenaMatch>): void {
  let delay = SFX_TUNE.rewardDelayMs;
  if (settle.conquered.length > 0) {
    // the conquest jingle already plays the fanfare; only the companions and the skills follow it
    if (jingleTimer === null) window.setTimeout(() => sfx('gl.conquest', SFX_GAP['gl.conquest']), delay);
    delay += SFX_GAP['gl.conquest'];
  }
  if (settle.recruited.length > 0) {
    window.setTimeout(() => sfx('gl.recruit', SFX_GAP['gl.recruit']), delay);
    delay += SFX_GAP['gl.recruit'];
  }
  if (settle.masteryUnlocks.length > 0 || settle.rewards.length > 0) {
    window.setTimeout(() => sfx('gl.skillOpen', SFX_GAP['gl.skillOpen']), delay);
  }
}

function resultMatchName(name: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-match';
  line.textContent = name;
  return line;
}

function resultFacts(lines: readonly string[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'result-facts';
  for (const text of lines) {
    const line = document.createElement('div');
    line.className = 'result-line';
    line.textContent = text;
    box.append(line);
  }
  return box;
}

function resultNote(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-note';
  line.textContent = text;
  return line;
}

function resultCloseButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'result-close';
  button.textContent = t('result.close');
  return button;
}

function titleLine(text: string): HTMLElement {
  return heading(text, 'result-title gl-head');
}

function textLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}
