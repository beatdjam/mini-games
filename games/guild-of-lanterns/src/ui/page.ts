// The page: build a gambit for each party member, then watch one battle at a fixed step or run a hundred. It reads
// the battle's state and never changes the battle's rules or values.
import { el, pct, t } from '@engine/core/index.ts';
import { musicVolume, setMusic, setRoom, sfx, setVolumes, unlockAudio } from '@engine/audio/index.ts';
import { CLASSES, PARTY } from '../data/classes.ts';
import { DUNGEONS, DUNGEON_IDS } from '../data/dungeons.ts';
import { ALLY_ELEMENTS, ELEMENTS, ELEMENT_BEATS } from '../data/elements.ts';
import { ENCOUNTERS, ENCOUNTER_IDS } from '../data/encounters.ts';
import { ENEMIES } from '../data/enemies.ts';
import { ARENA_MATCHES, ARENA_TUNE, type ArenaExample, type ArenaMatch, type ArenaPart } from '../data/arena.ts';
import { LEAGUES, leagueMatchIndexes, leagueRewardParts, matchGrantsReward, type League } from '../data/leagues.ts';
import {
  BACK_SEATS,
  FORMATION_TUNE,
  FRONT_SEATS,
  ROSTER,
  SEATS,
  formationFrontMax,
  memberElements,
  seatRow,
  type GuildMember,
} from '../data/roster.ts';
import {
  ACTION_TARGET,
  COMMON_ACTIONS,
  DEFAULT_RETREAT,
  LOGIC_IDS,
  RETREAT_KINDS,
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
  type LogicId,
  type RetreatCondition,
  type RetreatConditionKind,
  type RetreatRule,
} from '../data/gambits.ts';
import { BATTLE_TUNE, CLASS_TUNE, GAMBIT_TUNE } from '../data/tune.ts';
import { SFX_GAP, SFX_TUNE, SOUND_ROOM, playSfx, stopCast } from '../data/sfx.ts';
import { WIPE_TUNE } from '../data/dive.ts';
import { BATTLE_RULES } from '../data/rules.ts';
import { JINGLES, MUSIC_TUNE, isStrongMatch, sceneMusic, type JingleKind, type MusicScene } from '../data/music.ts';
import type { DungeonId, Element, EncounterId, EnemyKind, EnemySpawn, PartySlot, Row, Seat } from '../data/types.ts';
import {
  battleResult,
  createBattle,
  partyBase,
  stepBattle,
  type BattleEvent,
  type BattleOutcome,
  type BattleRun,
} from '../logic/battle.ts';
import { conditionTarget, deadRules, type DeadRuleReason, type GambitActor } from '../logic/gambit.ts';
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
  archivePartHolders,
  arenaFresh,
  arenaMatchOpen,
  arenaMatchWon,
  deployedMembers,
  deployedSlots,
  dungeonOpen,
  finishArenaMatch,
  firstOpenMatch,
  guildParts,
  leagueConquered,
  leagueOpen,
  leagueProgress,
  markArenaUsed,
  memberActions,
  memberConditions,
  memberRank,
  memberRow,
  memberRuleAllowed,
  memberSeat,
  memberSlotsFor,
  normalizeFormation,
  partySeats,
  readyMemberIds,
  rewardPartSources,
  reviveMember,
  setMemberSeat,
  startArenaBattle,
  type ArenaParts,
  type ArenaSkillKind,
  type GuildProgress,
  type MasteryUnlock,
  type RewardPartSource,
} from '../logic/arena.ts';
import {
  ACTION_KINDS,
  CONDITION_KINDS,
  LEVELS,
  actionAllowed,
  loadPageSave,
  makeCondition,
  makeRetreatCondition,
  presetRules,
  writePageSave,
  type PageLocation,
  type PageSave,
} from './save.ts';
import { loadGuildProgress, resetGuildProgress, writeGuildProgress } from './arenaSave.ts';
import { BattleField, backdropSourceUrl } from './field.ts';
import {
  BuildBoard,
  enemySeat,
  groupSlots,
  type BoardAllyToken,
  type BoardEnemyToken,
  type BoardModel,
} from './board.ts';
import { describeAction, describeCondition, describeEnemy } from './describe.ts';
import {
  BATTLE_ENCOUNTER_BACKDROPS,
  BATTLE_LEAGUE_BACKDROPS,
  BATTLE_MATCH_BACKDROPS,
  VIEW_TUNE,
  type BattleBackdropId,
} from '../data/view.ts';
import { elementCycle, elementMatchups, elementOfAction } from '../logic/elements.ts';
import { battleSfxCues, playSfxCues, type SfxActor } from '../logic/sfx.ts';
import { masteryStatMul } from '../logic/mastery.ts';
import { elementChip, elementColor, weaknessNotes } from './elementHints.ts';
import { emblemFor, drawEmblem, foeSourceUrl } from './monsters.ts';
import { memberFaceUrl, memberPortraitUrl } from './members.ts';
import panelEmblemUrl from '../../assets/ui/panel-emblem.webp';
import { reachMark, type ReachActor, type ReachMark } from '../logic/reach.ts';
import { emptyTally, tallyInto, type BattleTally } from '../logic/tally.ts';

type Speed = number | 'instant';

const data: PageSave = loadPageSave();
// The page opens on the guild. A league opens the arena's builder, a dungeon opens the guild's dive builder, and the
// trial keeps the one battle.
type PageMode = 'guild' | 'league' | 'trial' | 'dungeon';
// The guild's lists share the top tabs; a league, a dungeon or the trial opens the build screen, and the fight button
// opens the fight screen.
type Screen = 'build' | 'fight';
type GuildTab = 'leagues' | 'roster' | 'archive' | 'dungeons';
let pageMode: PageMode = 'guild';
let screen: Screen = 'build';
let guildTab: GuildTab = 'leagues';
let arena: GuildProgress = loadGuildProgress();
let selectedLeague: string = firstOpenLeague().id;
let arenaMatch = firstOpenMatch(arena.cleared, selectedLeague);
// The league whose match list the guild shows, or null while no league card has been opened.
let leagueDetail: string | null = null;
// Whether the league list is asking before it wipes the guild's progress.
let resetConfirming = false;
// The match the fight on screen started, so "Again" replays it after a win moves the arena to the next match.
let lastArenaMatch: number | null = null;
// The member whose rules the build screen shows, and the action whose reach the opponent row marks.
let selectedMemberIndex = 0;
let reachMemberIndex = 0;
let reachAction: ActionKind = 'attack';
// The condition of the rule whose reach the board shows; the default attack looks for the nearest enemy.
let reachWhen: GambitCondition | null = { kind: 'nearestEnemy' };
// The enemy token whose explanation took the rules column's place. An ally's token puts the rules back.
let enemyHelp: { seat: number; kind: EnemyKind; count: number } | null = null;
let speed: Speed = 1;
let currentRun: BattleRun | null = null;
// The run the last battle or floor left. The member cards keep its last HP and rule counts after the fight ends, until
// the next battle begins.
let lastRun: BattleRun | null = null;
let currentDive: DiveState | null = null;
// The guild's dive in progress, its dungeon and the party's retreat rows. The departure screen keeps the rows until the
// dive starts.
let currentGuildDive: GuildDive | null = null;
let diveDungeon: DungeonId = 'forest';
let diveRetreat: RetreatRule[] = [cloneRetreat(DEFAULT_RETREAT)];
let diveRescueFloor: number | null = null;
// The departure screen's own choice of members and seats. It starts from the arena party and leaves the arena alone.
let divePicks: string[] = [];
let divePickSeats: Record<string, Seat> = {};
let diveFloorView = 0;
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
  // The guild replaced the arena, so an older save's arena setting opens the one-battle trial instead.
  if (data.dungeon === 'arena') data.dungeon = 'single';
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
  renderElementChart();
  wireButtons();
  renderSoundSettings();
  applySoundSettings();
  setRoom(SOUND_ROOM);
  unlockAudio();
  $<HTMLSelectElement>('glDungeon').value = data.dungeon;
  $<HTMLSelectElement>('glEncounter').value = data.encounter;
  $<HTMLSelectElement>('glLevel').value = String(data.level);
  renderLocation();
  renderRetreat();
  setSpeed(speed);
  updateAgain();
  showClearIfWon();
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

// The matchup chart: the cycle and the straight edges ELEMENT_BEATS holds, drawn with each attribute's color.
function renderElementChart(): void {
  const box = $('glElementChart');
  box.replaceChildren();
  const head = document.createElement('div');
  head.className = 'element-chart-head';
  head.textContent = t('element.chart.title');
  box.append(head);

  const cycle = elementCycle();
  if (cycle.length) box.append(elementChain(cycle));

  const pairs: HTMLElement[] = [];
  for (const from of ELEMENTS) {
    const to = ELEMENT_BEATS[from];
    if (!to || cycle.includes(from)) continue;
    pairs.push(elementPair(from, to));
  }
  if (pairs.length) {
    const line = document.createElement('div');
    line.className = 'element-chart-pairs';
    line.append(...pairs);
    box.append(line);
  }
}

// The cycle as one small row: fire -> wind -> earth -> water -> fire.
function elementChain(cycle: readonly Element[]): HTMLElement {
  const chain = document.createElement('div');
  chain.className = 'element-chain';
  cycle.forEach(element => {
    chain.append(elementNode(element));
    const arrow = document.createElement('span');
    arrow.className = 'element-arrow';
    arrow.textContent = '→';
    chain.append(arrow);
  });
  const first = cycle[0];
  if (first) chain.append(elementNode(first));
  return chain;
}

function elementPair(from: Element, to: Element): HTMLElement {
  const pair = document.createElement('span');
  pair.className = 'element-pair';
  const arrow = document.createElement('span');
  arrow.className = 'element-beat';
  arrow.textContent = '→';
  pair.append(elementNode(from), arrow, elementNode(to));
  return pair;
}

function elementNode(element: Element): HTMLElement {
  const node = document.createElement('span');
  node.className = `element-node ${element}`;
  node.textContent = t(`element.${element}`);
  node.style.color = elementColor(element);
  return node;
}

function wireButtons(): void {
  $<HTMLSelectElement>('glDungeon').addEventListener('change', () => {
    data.dungeon = $<HTMLSelectElement>('glDungeon').value as PageLocation;
    if (isArenaMode()) arenaMatch = Math.min(arena.cleared, ARENA_MATCHES.length - 1);
    changed();
    renderLocation();
    renderRetreat();
  });
  $<HTMLSelectElement>('glEncounter').addEventListener('change', () => {
    data.encounter = $<HTMLSelectElement>('glEncounter').value as EncounterId;
    changed();
    renderBuildTitle();
    renderParty();
    renderReach();
  });
  $<HTMLSelectElement>('glLevel').addEventListener('change', () => {
    data.level = Number($<HTMLSelectElement>('glLevel').value) || 1;
    changed();
  });
  $<HTMLButtonElement>('glLoadPreset').addEventListener('click', () => {
    const preset = $<HTMLSelectElement>('glPreset').value as LogicId;
    data.rules = presetRules(preset);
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
  $<HTMLButtonElement>('glSoundButton').addEventListener('click', toggleSoundMenu);
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(button => {
    button.addEventListener('click', () => setSpeed(parseSpeed(button.dataset.speed)));
  });
  $<HTMLInputElement>('glSfxVolume').addEventListener('input', () => {
    data.settings.sfx = Number($<HTMLInputElement>('glSfxVolume').value);
    applySoundSettings();
    showSoundValues();
  });
  $<HTMLInputElement>('glSfxVolume').addEventListener('change', saveSoundSettings);
  $<HTMLInputElement>('glBgmVolume').addEventListener('input', () => {
    data.settings.bgm = Number($<HTMLInputElement>('glBgmVolume').value);
    applySoundSettings();
    showSoundValues();
  });
  $<HTMLInputElement>('glBgmVolume').addEventListener('change', saveSoundSettings);
  $<HTMLInputElement>('glMute').addEventListener('change', () => {
    data.settings.muted = $<HTMLInputElement>('glMute').checked;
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
      if (!leagueDetail || !arenaMatchOpen(arena.cleared, index)) return;
      openLeagueMatch(leagueDetail, index);
      return;
    }
    const match = target.closest<HTMLButtonElement>('[data-match]');
    if (match) {
      const index = Number(match.dataset.match);
      if (!leagueDetail || !arenaMatchOpen(arena.cleared, index)) return;
      openLeagueMatch(leagueDetail, index);
      return;
    }
    if (target.closest('[data-reset-yes]')) {
      resetArena();
      return;
    }
    if (target.closest('[data-reset-no]')) {
      resetConfirming = false;
      renderLeagueMatches();
      return;
    }
    if (target.closest('#glArenaReset')) {
      resetConfirming = true;
      renderLeagueMatches();
    }
  });
  $('glGuildTabs').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-guild-tab]');
    if (!button) return;
    guildTab = (button.dataset.guildTab as GuildTab) ?? 'leagues';
    renderGuild();
  });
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
    toggleDivePick(button.dataset.divePick ?? '');
  });
  $('glDungeonFloors').addEventListener('click', event => {
    const chip = (event.target as HTMLElement).closest<HTMLElement>('[data-dive-floor]');
    if (!chip || !isDungeonMode() || currentGuildDive) return;
    diveFloorView = Number(chip.dataset.diveFloor) || 0;
    renderDungeonFloors();
    renderBoard();
  });
  $('glRoster').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const revive = target.closest<HTMLButtonElement>('[data-revive]');
    if (revive) {
      reviveGuildMember(revive.dataset.revive ?? '');
      return;
    }
    const button = target.closest<HTMLButtonElement>('[data-member]');
    if (!button) return;
    toggleDeploy(button.dataset.member ?? '');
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
  $<HTMLButtonElement>('glClearRecord').addEventListener('click', openClear);
  $<HTMLButtonElement>('glClearClose').addEventListener('click', closeClear);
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

function renderSoundSettings(): void {
  $<HTMLInputElement>('glSfxVolume').value = String(data.settings.sfx);
  $<HTMLInputElement>('glBgmVolume').value = String(data.settings.bgm);
  $<HTMLInputElement>('glMute').checked = data.settings.muted;
  renderMuteState();
  showSoundValues();
}

// The sound button crosses a slash over its mark while both volumes are muted.
function renderMuteState(): void {
  const muted = data.settings.muted;
  const button = $<HTMLButtonElement>('glSoundButton');
  button.classList.toggle('muted', muted);
  button.setAttribute('aria-pressed', String(muted));
}

// The top band's sound button opens the small popup with the mute and the two volumes. The battle info popup shares the
// same corner, so opening one puts the other away.
function toggleSoundMenu(): void {
  const open = $('glSoundMenu').hidden;
  if (open) closeFightInfo();
  setSoundMenuOpen(open);
}

// The numbers beside the two sliders, always on screen as 0..1 with two decimals.
function showSoundValues(): void {
  $('glSfxValue').textContent = data.settings.sfx.toFixed(2);
  $('glBgmValue').textContent = data.settings.bgm.toFixed(2);
}

function saveSoundSettings(): void {
  writePageSave(data);
  sfx('gl.button', SFX_GAP['gl.button']);
}

// The engine's two volumes; a mute keeps the saved values and sends 0 to both buses.
function applySoundSettings(): void {
  const { sfx: effects, bgm, muted } = data.settings;
  setVolumes(muted ? 0 : effects, muted ? 0 : bgm);
  musicVolume(); // the music bus reads the volume the engine now holds
}

// The screen's song: the guild, the build screen and the dungeon have their own, and a fight takes its battlefield's
// colour. A strong fight is the fight's own strong arrangement, not the engine's boss arrangement.
function sceneNow(): { name: string; boss: boolean } {
  let scene: MusicScene = 'guild';
  if (!isGuildMode()) {
    if (isDungeonMode() || isDiveMode()) scene = 'dungeon';
    else if (screen === 'build') scene = 'build';
    else scene = isArenaMode() && isStrongMatch(arenaMatch) ? 'strong' : 'fight';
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
  if (isArenaMode() || isDungeonMode()) writeGuildProgress(arena);
  else writePageSave(data);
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
  return pageMode === 'guild';
}

function isArenaMode(): boolean {
  return pageMode === 'league';
}

function isDiveMode(): boolean {
  return pageMode === 'trial' && data.dungeon !== 'single';
}

// The guild's dive: the departure builder and the playback both keep this mode.
function isDungeonMode(): boolean {
  return pageMode === 'dungeon';
}

// The battle is still playing on the fight screen: a run is going, or a dive is between its floors, and no result
// frame has shown yet. Leaving then asks once before the page goes back to the games list.
function battleInProgress(): boolean {
  if (screen !== 'fight') return false;
  if (currentGuildDive) return !currentGuildDive.end;
  if (currentDive) return !currentDive.end;
  return currentRun !== null && !currentRun.done;
}

function dungeonId(): DungeonId {
  if (isDungeonMode()) return diveDungeon;
  return data.dungeon === 'single' || data.dungeon === 'arena' ? 'forest' : data.dungeon;
}

// The first league not yet conquered, or the last one when every league is done.
function firstOpenLeague(): League {
  return LEAGUES.find(league => !leagueConquered(arena.cleared, league)) ?? LEAGUES[LEAGUES.length - 1]!;
}

function selectedLeagueData(): League {
  return LEAGUES.find(league => league.id === selectedLeague) ?? LEAGUES[0]!;
}

// The open match of the chosen league, or null when every match in it is won.
function nextLeagueMatch(): number | null {
  const indexes = leagueMatchIndexes(selectedLeagueData());
  return indexes.find(index => index >= arena.cleared) ?? null;
}

function openGuild(): void {
  pageMode = 'guild';
  screen = 'build';
  resetConfirming = false;
  diveDungeon = 'forest';
  diveRescueFloor = null;
  resetBattle();
  renderLocation();
}

// A dungeon card or its rescue button opens the departure builder. The party is the guild's deployed one; a rescue
// names the deepest floor the stranded members wait on.
function openDungeonDeparture(id: DungeonId, rescue: boolean): void {
  if (!dungeonOpen(arena, id)) return;
  diveDungeon = id;
  diveRescueFloor = rescue ? deepestStrandedFloor(id) : null;
  diveRetreat = [cloneRetreat(DEFAULT_RETREAT)];
  diveFloorView = 0;
  resetDivePicks();
  pageMode = 'dungeon';
  screen = 'build';
  selectedMemberIndex = 0;
  reachMemberIndex = 0;
  reachAction = 'attack';
  resetBattle();
  renderLocation();
  renderRetreat();
}

// A dive the guild kept goes back to the fight screen at the floor it stopped on.
function resumeGuildDive(index: number): void {
  const dive = arena.dives[index];
  if (!dive || dive.end) return;
  diveDungeon = dive.dungeon;
  diveRescueFloor = null;
  pageMode = 'dungeon';
  screen = 'fight';
  resetBattle();
  currentGuildDive = dive;
  lastSeed = dive.seed;
  $('glSeed').textContent = String(dive.seed);
  renderLocation();
  startGuildDiveFloor();
}

function deepestStrandedFloor(id: DungeonId): number | null {
  let deepest: number | null = null;
  for (const entry of Object.values(arena.stranded)) {
    if (entry.dungeon !== id) continue;
    if (deepest === null || entry.floor > deepest) deepest = entry.floor;
  }
  return deepest;
}

// The departure's starting party: the arena's deployed members and their seats, with unavailable members left out.
function resetDivePicks(): void {
  divePicks = deployedMembers(arena)
    .map(member => member.id)
    .slice(0, partySeats(arena.cleared));
  divePickSeats = {};
  for (const id of divePicks) {
    const seat = arena.seats[id];
    if (seat !== undefined) divePickSeats[id] = seat;
  }
  normalizeDivePicks();
}

// Give every picked member a seat, keep the front row within its bounds, and put the picks in seat order. The same
// rules as the arena's formation, so the departure's board reads the same way.
function normalizeDivePicks(): void {
  const capacity = partySeats(arena.cleared);
  divePicks = divePicks.filter((id, at) => ROSTER[id] && divePicks.indexOf(id) === at).slice(0, capacity);
  const used = new Set<Seat>();
  for (const id of divePicks) {
    const seat = divePickSeats[id];
    if (seat === undefined || used.has(seat)) {
      delete divePickSeats[id];
      continue;
    }
    used.add(seat);
  }
  for (const id of divePicks) {
    if (divePickSeats[id] !== undefined) continue;
    const preferred = ROSTER[id]?.row === 'back' ? BACK_SEATS : FRONT_SEATS;
    const seat = preferred.find(item => !used.has(item)) ?? SEATS.find(item => !used.has(item));
    if (seat === undefined) break;
    divePickSeats[id] = seat;
    used.add(seat);
  }
  let front = divePicks.filter(id => seatRow(divePickSeats[id] ?? 1) === 'front');
  if (front.length < FORMATION_TUNE.frontMin) {
    const free = FRONT_SEATS.filter(seat => !used.has(seat));
    const back = divePicks.filter(id => seatRow(divePickSeats[id] ?? 1) === 'back');
    for (let i = 0; i < FORMATION_TUNE.frontMin - front.length; i++) {
      const seat = free[i];
      const id = back[i];
      if (seat === undefined || id === undefined) break;
      divePickSeats[id] = seat;
      used.add(seat);
    }
    front = divePicks.filter(id => seatRow(divePickSeats[id] ?? 1) === 'front');
  }
  const frontMax = formationFrontMax(capacity);
  if (front.length > frontMax) {
    const free = BACK_SEATS.filter(seat => !used.has(seat));
    const moving = front.slice().reverse();
    for (let i = 0; i < front.length - frontMax; i++) {
      const seat = free[i];
      const id = moving[i];
      if (seat === undefined || id === undefined) break;
      divePickSeats[id] = seat;
      used.add(seat);
    }
  }
  divePicks = [...divePicks].sort((a, b) => (divePickSeats[a] ?? 1) - (divePickSeats[b] ?? 1));
}

// The departure's members read out as battle slots: each seated in the row its seat belongs to.
function divePickSlots(): PartySlot[] {
  return divePicks.map(id => {
    const seat = divePickSeats[id] ?? 1;
    return { classKind: ROSTER[id]!.classKind, row: seatRow(seat), seat };
  });
}

// Add or remove a member in the departure's party. When the party is full, the picked member takes the selected
// member's place, so a bench member can be swapped in from the board.
function toggleDivePick(id: string): void {
  if (!isDungeonMode() || currentGuildDive) return;
  if (!readyMemberIds(arena).includes(id)) return;
  const at = divePicks.indexOf(id);
  if (at >= 0) {
    divePicks.splice(at, 1);
    delete divePickSeats[id];
  } else if (divePicks.length >= partySeats(arena.cleared)) {
    const selected = activeMember(selectedMemberIndex);
    const swapAt = selected ? divePicks.indexOf(selected.id) : -1;
    if (!selected || swapAt < 0) return;
    const seat = divePickSeats[selected.id];
    divePicks[swapAt] = id;
    delete divePickSeats[selected.id];
    if (seat !== undefined) divePickSeats[id] = seat;
  } else {
    divePicks.push(id);
  }
  normalizeDivePicks();
  clampSelection();
  renderBuildScreen();
}

// Move the selected member to one of the departure's seats; an occupied seat swaps the two. The front row keeps its
// bounds, as it does in the arena's formation.
function moveDiveMemberTo(seat: Seat): void {
  const member = activeMember(selectedMemberIndex);
  if (!member) return;
  const current = divePickSeats[member.id];
  if (current === undefined || current === seat) return;
  const occupant = divePicks.find(other => other !== member.id && divePickSeats[other] === seat);
  const next = new Map(Object.entries(divePickSeats));
  next.set(member.id, seat);
  if (occupant) next.set(occupant, current);
  const front = divePicks.filter(id => seatRow(next.get(id) ?? 1) === 'front').length;
  if (front < FORMATION_TUNE.frontMin) return;
  if (front > formationFrontMax(partySeats(arena.cleared))) return;
  divePickSeats = Object.fromEntries(next) as Record<string, Seat>;
  divePicks = [...divePicks].sort((a, b) => (divePickSeats[a] ?? 1) - (divePickSeats[b] ?? 1));
  const at = divePicks.indexOf(member.id);
  if (at >= 0) {
    selectedMemberIndex = at;
    reachMemberIndex = at;
  }
  renderParty();
  renderReach();
}

// A league card opens its matches in the guild; the build screen waits behind a match.
function showLeagueMatches(leagueId: string): void {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (!league || !leagueOpen(arena.cleared, league)) return;
  selectedLeague = league.id;
  leagueDetail = league.id;
  resetConfirming = false;
  pageMode = 'guild';
  screen = 'build';
  resetBattle();
  renderLocation();
}

function openLeagueMatch(leagueId: string, index: number): void {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (!league || !leagueOpen(arena.cleared, league) || !arenaMatchOpen(arena.cleared, index)) return;
  selectedLeague = league.id;
  leagueDetail = league.id;
  arenaMatch = index;
  pageMode = 'league';
  screen = 'build';
  selectedMemberIndex = 0;
  reachMemberIndex = 0;
  reachAction = 'attack';
  resetBattle();
  renderLocation();
}

function startTrial(location: PageLocation): void {
  pageMode = 'trial';
  screen = 'build';
  data.dungeon = location;
  $<HTMLSelectElement>('glDungeon').value = location;
  writePageSave(data);
  selectedMemberIndex = 0;
  reachMemberIndex = 0;
  reachAction = 'attack';
  resetBattle();
  renderLocation();
  renderRetreat();
}

// The fight button moves to the fight screen and starts the battle there. Going back to the build screen keeps the
// chosen match and rules.
function enterFight(): void {
  screen = 'fight';
  renderLocation();
  startRun(true);
}

function openBuild(): void {
  if (isGuildMode()) return;
  screen = 'build';
  resetBattle();
  renderLocation();
}

// "Again" replays the match just fought; a win has already moved the arena on, so it steps back first.
function replayRun(): void {
  if (isArenaMode() && lastArenaMatch !== null) arenaMatch = lastArenaMatch;
  startRun(false);
}

// "Next match" opens the build screen on the open match of the chosen league.
function openNextArenaMatch(): void {
  const next = nextLeagueMatch();
  if (next === null) {
    openGuild();
    return;
  }
  arenaMatch = next;
  openBuild();
}

function selectMember(index: number): void {
  const count = activeParty().length;
  selectedMemberIndex = count === 0 ? 0 : Math.max(0, Math.min(count - 1, index));
  reachMemberIndex = selectedMemberIndex;
  // The arrow follows the picked member's first rule, the row the rule column highlights, not a fixed default.
  const first = activeRules()[selectedMemberIndex]?.[0];
  reachAction = first?.then ?? 'attack';
  reachWhen = first?.when ?? { kind: 'nearestEnemy' };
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
  enemyHelp = { seat, kind, count };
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
  enemyHelp = null;
  $('glParty').hidden = false;
  const box = $('glEnemyHelp');
  box.hidden = true;
  box.replaceChildren();
}

function activeParts(): ArenaParts {
  return guildParts(arena);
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
  return divePicks.map(id => ROSTER[id]).filter((member): member is GuildMember => member !== undefined);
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
  if (isArenaMode()) return deployedMembers(arena)[index] ?? null;
  if (isDungeonMode()) return dungeonMembers()[index] ?? null;
  return null;
}

function activeParty(): readonly PartySlot[] {
  if (isArenaMode()) return deployedSlots(arena);
  if (isDungeonMode()) return dungeonSlots();
  return PARTY;
}

function memberSlotCount(index: number): number {
  const member = activeMember(index);
  return member ? memberSlotsFor(activeParts(), member, memberRank(arena, member.id)) : GAMBIT_TUNE.slots;
}

function activeRules(): GambitRule[][] {
  if (isArenaMode()) return deployedMembers(arena).map(member => arena.rules[member.id] ?? []);
  if (isDungeonMode()) return dungeonMembers().map(member => arena.rules[member.id] ?? []);
  return data.rules;
}

function conditionKinds(memberIndex: number): readonly ConditionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberConditions(activeParts(), member, memberRank(arena, member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  const actions = availableActions(memberIndex);
  return CONDITION_KINDS.filter(kind => actions.some(action => pairAllowed(kind, action)));
}

function availableActions(memberIndex: number): readonly ActionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberActions(activeParts(), member, memberRank(arena, member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  return ACTION_KINDS.filter(action => actionAllowed(classKind, action));
}

function actionsFor(memberIndex: number, condition: GambitCondition): readonly ActionKind[] {
  return availableActions(memberIndex).filter(action => pairAllowed(condition.kind, action));
}

// The skills a member carries: the actions beyond the four every class has.
function skillActions(actions: readonly ActionKind[]): ActionKind[] {
  return actions.filter(action => !COMMON_ACTIONS.includes(action));
}

// The member's skills as name chips. Each chip keeps its one-line effect in the title.
function skillChips(actions: readonly ActionKind[], className: string): HTMLElement | null {
  const skills = skillActions(actions);
  if (skills.length === 0) return null;
  const box = document.createElement('span');
  box.className = className;
  for (const action of skills) {
    const chip = document.createElement('span');
    chip.className = 'skill-chip gl-chip';
    chip.dataset.skill = action;
    chip.textContent = t(`action.${action}`);
    chip.title = describeAction(action, currentOpponents().length || undefined);
    box.append(chip);
  }
  return box;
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

function maxFloor(): number {
  return DUNGEONS[dungeonId()].floors.length;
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
  $('glTopBuildActions').hidden = guild || screen !== 'build';
  $('glTopFightActions').hidden = guild || screen !== 'fight';
  $('glBuildTitle').hidden = guild || screen !== 'build';
  $('glFightLeague').hidden = guild || screen !== 'fight';
  $('glFightTitle').hidden = guild || screen !== 'fight';
  syncMusic();
  if (guild) {
    renderGuild();
    return;
  }
  $('glBuild').hidden = screen !== 'build';
  $('glBattle').hidden = screen !== 'fight';
  if (screen === 'build') renderBuildScreen();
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
  else if (dive || guildDive) renderDungeonFloors();
  renderDivePicks();
  renderBuildTitle();
  labelControls();
  renderParty();
  renderReach();
}

// The departure screen's one extra line: the floor a rescue party is going for.
function renderDiveNote(): void {
  const box = $('glDiveNote');
  box.replaceChildren();
  if (!isDungeonMode() || diveRescueFloor === null) {
    box.hidden = true;
    return;
  }
  box.textContent = t('guild.dungeonRescueTarget', {
    dungeon: t(`dungeon.${diveDungeon}`),
    floor: diveRescueFloor,
  });
  box.hidden = false;
}

// The departure's members as a compact row: every member who can go out now, marked when picked. A picked member is
// pressed to leave the party, and an unpicked one joins it (or swaps with the selected member when the party is full).
function renderDivePicks(): void {
  const box = $('glDivePicks');
  if (!isDungeonMode() || currentGuildDive) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  box.hidden = false;
  box.replaceChildren();
  const label = document.createElement('span');
  label.className = 'dive-picks-label';
  label.textContent = t('guild.deployedLabel');
  box.append(label);
  for (const id of readyMemberIds(arena)) {
    if (!ROSTER[id]) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dive-pick gl-chip';
    button.dataset.divePick = id;
    button.textContent = t(`member.${id}`);
    const picked = divePicks.includes(id);
    button.setAttribute('aria-pressed', String(picked));
    if (picked) button.classList.add('picked');
    box.append(button);
  }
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

function setSoundMenuOpen(open: boolean): void {
  $('glSoundMenu').hidden = !open;
  $<HTMLButtonElement>('glSoundButton').setAttribute('aria-expanded', String(open));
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
  $('glBuildTitle').textContent = matchHeading();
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
    const match = ARENA_MATCHES[arenaMatch];
    const position = Math.max(1, indexes.indexOf(arenaMatch) + 1);
    return {
      line: t('arena.matchLine', { league: t(`league.${league.id}`), n: position }),
      title: match ? t(`arena.match.${match.id}`) : '',
    };
  }
  if (isDungeonMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  if (isDiveMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  return { line: t('battle.trialTitle'), title: t(`encounter.${data.encounter}`) };
}

// A match picks its own battlefield; a match with no entry uses the league's default. The trial borrows the nearest
// encounter's field and the dive walks a forest.
function battleBackdrop(): BattleBackdropId {
  if (isArenaMode()) {
    const match = ARENA_MATCHES[arenaMatch];
    const own = match ? BATTLE_MATCH_BACKDROPS[match.id] : undefined;
    return own ?? BATTLE_LEAGUE_BACKDROPS[selectedLeagueData().id] ?? 'yard';
  }
  if (isDungeonMode() || isDiveMode()) return 'forest';
  return BATTLE_ENCOUNTER_BACKDROPS[data.encounter] ?? 'yard';
}

// The heading names the league, the match in it and the match itself; the trial names its encounter or dungeon.
function matchHeading(): string {
  if (isArenaMode()) {
    const league = selectedLeagueData();
    const indexes = leagueMatchIndexes(league);
    const match = ARENA_MATCHES[arenaMatch];
    const position = Math.max(1, indexes.indexOf(arenaMatch) + 1);
    return t('arena.matchHeading', {
      league: t(`league.${league.id}`),
      n: position,
      name: match ? t(`arena.match.${match.id}`) : '',
    });
  }
  if (isDungeonMode()) return t('dive.departHeading', { dungeon: t(`dungeon.${dungeonId()}`) });
  if (isDiveMode()) return t('battle.diveHeading', { dungeon: t(`dungeon.${dungeonId()}`) });
  return t('battle.trialHeading', { encounter: t(`encounter.${data.encounter}`) });
}

function clampSelection(): void {
  const count = activeParty().length;
  if (count === 0) {
    selectedMemberIndex = 0;
    return;
  }
  if (selectedMemberIndex >= count) selectedMemberIndex = count - 1;
  if (reachMemberIndex >= count) reachMemberIndex = selectedMemberIndex;
}

function labelControls(): void {
  $('glBackToGuild').textContent = t(isArenaMode() ? 'guild.backToLeague' : 'guild.back');
  $('glFight').textContent = t(
    isArenaMode() ? 'arena.fight' : isDungeonMode() || isDiveMode() ? 'battle.dive' : 'battle.fight',
  );
  $('glBatch').textContent = t(isDiveMode() ? 'battle.diveBatch' : 'battle.batch');
  $('glTestRun').textContent = t('arena.testRun');
}

function renderDungeonFloors(): void {
  const box = $('glDungeonFloors');
  box.replaceChildren();
  const dungeon = DUNGEONS[dungeonId()];
  dungeon.floors.forEach((encounter, index) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'floor-chip gl-chip';
    chip.dataset.diveFloor = String(index);
    chip.textContent = t('dungeon.floor', { n: index + 1, name: t(`encounter.${encounter}`) });
    if (isDungeonMode() && !currentGuildDive && index === diveFloorView) chip.classList.add('active');
    box.append(chip);
  });
}

function resetArena(): void {
  arena = resetGuildProgress();
  selectedLeague = firstOpenLeague().id;
  leagueDetail = selectedLeague;
  arenaMatch = firstOpenMatch(arena.cleared, selectedLeague);
  resetConfirming = false;
  resetBattle();
  renderLocation();
}

function renderArena(): void {
  const league = selectedLeagueData();
  const indexes = leagueMatchIndexes(league);
  if (!indexes.includes(arenaMatch) || !arenaMatchOpen(arena.cleared, arenaMatch)) {
    arenaMatch = indexes.find(index => index <= arena.cleared) ?? indexes[0] ?? 0;
  }
  renderArenaReward();
  $('glArena').hidden = $('glArenaReward').hidden;
}

// The opened league's matches in the guild: number and name, the enemy faces, the reward when the match has one, and
// how far each has come, with the ways into the chosen match and a one-line how-to-play below them. The build screen
// carries only the chosen match's reward.
function renderLeagueMatches(): void {
  const box = $('glLeagueMatches');
  const split = $('glLeagueSplit');
  const league = leagueDetail ? LEAGUES.find(item => item.id === leagueDetail) : null;
  box.replaceChildren();
  if (!league) {
    box.hidden = true;
    split.classList.remove('detail');
    return;
  }
  box.hidden = false;
  split.classList.add('detail');
  const progress = leagueProgress(arena, league);
  const head = document.createElement('div');
  head.className = 'league-matches-head gl-head';
  head.textContent = t('guild.leagueProgress', {
    league: t(`league.${league.id}`),
    won: progress.won,
    total: progress.total,
  });
  const list = document.createElement('div');
  list.className = 'league-match-list';
  const current = leagueCurrentMatch(league);
  leagueMatchIndexes(league).forEach((index, position) =>
    list.append(leagueMatchRow(index, position, index === current)),
  );
  box.append(head, list, leagueActions(current), leagueHint());
}

// The next match of a league still to win: the one whose row draws the thin amber line and whose name the main button
// carries. A league with every match won has none.
function leagueCurrentMatch(league: League): number | null {
  return (
    leagueMatchIndexes(league).find(
      index => arenaMatchOpen(arena.cleared, index) && !arenaMatchWon(arena.cleared, index),
    ) ?? null
  );
}

function leagueActions(current: number | null): HTMLElement {
  const row = document.createElement('div');
  row.className = 'league-actions';
  const match = current === null ? null : ARENA_MATCHES[current];
  if (match) {
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'league-go gl-btn gl-btn-main';
    go.dataset.matchGo = String(current);
    go.textContent = t('guild.matchGo', { match: t(`arena.match.${match.id}`) });
    row.append(go);
  }
  row.append(leagueResetRow());
  return row;
}

// The one line under the match list: what a player does next and what the guild gains.
function leagueHint(): HTMLElement {
  const hint = document.createElement('div');
  hint.className = 'league-hint';
  hint.textContent = t('guild.leagueHint');
  return hint;
}

function matchEnemyKinds(match: ArenaMatch): EnemyKind[] {
  const kinds: EnemyKind[] = [];
  for (const spawn of match.enemies) {
    if (!kinds.includes(spawn.kind)) kinds.push(spawn.kind);
  }
  return kinds;
}

function leagueMatchRow(index: number, position: number, current: boolean): HTMLElement {
  const match = ARENA_MATCHES[index];
  const won = arenaMatchWon(arena.cleared, index);
  const open = arenaMatchOpen(arena.cleared, index);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'league-match';
  button.dataset.match = String(index);
  button.disabled = !open || !match;
  if (won) button.classList.add('won');
  if (!open) button.classList.add('locked');
  if (current) button.classList.add('current');
  const number = document.createElement('span');
  number.className = 'league-match-num';
  number.textContent = String(position + 1);
  const name = document.createElement('span');
  name.className = 'league-match-name';
  name.textContent = match ? t(`arena.match.${match.id}`) : '';
  const mark = document.createElement('span');
  mark.className = 'league-match-mark';
  mark.textContent = won ? t('arena.won') : open ? t('arena.open') : t('arena.locked');
  const detail = document.createElement('span');
  detail.className = 'league-match-detail';
  const foes = document.createElement('span');
  foes.className = 'league-match-foes';
  for (const kind of match ? matchEnemyKinds(match) : []) {
    const tile = document.createElement('span');
    tile.className = 'league-match-foe';
    const image = document.createElement('img');
    image.src = foeSourceUrl(kind);
    image.alt = t(`enemy.${kind}`);
    image.draggable = false;
    tile.append(image);
    foes.append(tile);
  }
  detail.append(foes);
  if (match && matchGrantsReward(index) && match.reward.length > 0) {
    const reward = document.createElement('span');
    reward.className = 'league-match-reward';
    reward.textContent = t('arena.rewardWon', { parts: match.reward.map(arenaPartLabel).join(t('list.sep')) });
    detail.append(reward);
  }
  if (!open) {
    const lockReason = document.createElement('span');
    lockReason.className = 'league-match-lock-reason';
    lockReason.textContent = t('guild.matchLockedReason');
    detail.append(lockReason);
  }
  button.append(number, name, mark, detail);
  return button;
}

// "Start over" waits under the match list and asks before wiping the guild's progress.
function leagueResetRow(): HTMLElement {
  const row = document.createElement('div');
  row.className = 'league-reset';
  if (resetConfirming) {
    const ask = document.createElement('span');
    ask.className = 'league-reset-ask';
    ask.textContent = t('arena.resetConfirm');
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.id = 'glArenaResetYes';
    yes.dataset.resetYes = '';
    yes.textContent = t('arena.reset');
    const no = document.createElement('button');
    no.type = 'button';
    no.id = 'glArenaResetNo';
    no.dataset.resetNo = '';
    no.textContent = t('arena.cancel');
    row.append(ask, yes, no);
  } else {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'glArenaReset';
    button.textContent = t('arena.reset');
    row.append(button);
  }
  return row;
}

// The build screen's reach marks: the selected member and the action the player is on decide what reaches each enemy.
function memberReachActor(index: number): ReachActor | null {
  const slot = activeParty()[index];
  if (!slot) return null;
  const member = activeMember(index);
  const row = member ? memberRow(arena, member.id) : slot.row;
  return { row, reach: CLASS_TUNE[slot.classKind].reach, attack: CLASSES[slot.classKind].attack, airborne: false };
}

function enemyReachActor(kind: EnemyKind, row: Row): ReachActor {
  const def = ENEMIES[kind];
  return { row, reach: def.reach, attack: def.attack, airborne: def.traits.includes('flying') };
}

// The screen's own view of one enemy, with every field a condition may read. Damage and timing stay in the battle.
function enemyGambitActor(kind: EnemyKind, row: Row): GambitActor {
  const def = ENEMIES[kind];
  return {
    classKind: null,
    hp: def.hp,
    maxHp: def.hp,
    mp: 0,
    maxMp: 0,
    spirit: 0,
    maxSpirit: 0,
    alive: true,
    row,
    traits: def.traits,
    element: def.element,
    attack: def.attack,
    reach: def.reach,
    airborne: def.traits.includes('flying'),
    casting: false,
    aimTarget: null,
  };
}

// The selected member as a condition sees it. A rule that picks an ally or the member itself finds no enemy arrow.
function selectedGambitActor(): GambitActor | null {
  const slot = activeParty()[reachMemberIndex];
  if (!slot) return null;
  const member = activeMember(reachMemberIndex);
  const row = member ? memberRow(arena, member.id) : slot.row;
  return {
    classKind: slot.classKind,
    hp: 1,
    maxHp: 1,
    mp: 0,
    maxMp: 0,
    spirit: 0,
    maxSpirit: 0,
    alive: true,
    row,
    traits: [],
    element: null,
    attack: CLASSES[slot.classKind].attack,
    reach: CLASS_TUNE[slot.classKind].reach,
    airborne: false,
    casting: false,
    aimTarget: null,
  };
}

interface EnemyPlacement {
  kind: EnemyKind;
  row: Row;
  count: number;
  slot: number;
  name: string;
  spawnIndexes: number[]; // positions in currentOpponents(), so a condition's pick maps back to its token
}

// One token per enemy when the row has seats for them, so a condition's pick has one token to point at. A row with more
// enemies than seats keeps the old grouping by kind and adds the count.
function enemyPlacements(spawns: readonly EnemySpawn[]): EnemyPlacement[] {
  const totals = new Map<EnemyKind, number>();
  for (const spawn of spawns) totals.set(spawn.kind, (totals.get(spawn.kind) ?? 0) + 1);
  const seen = new Map<EnemyKind, number>();
  const numbers = spawns.map(spawn => {
    const number = (seen.get(spawn.kind) ?? 0) + 1;
    seen.set(spawn.kind, number);
    return number;
  });
  const placements: EnemyPlacement[] = [];
  for (const row of ['front', 'back'] as const) {
    const entries = spawns.map((spawn, index) => ({ spawn, index })).filter(entry => entry.spawn.row === row);
    if (entries.length > FRONT_SEATS.length) {
      const groups = new Map<EnemyKind, number[]>();
      for (const entry of entries) {
        const members = groups.get(entry.spawn.kind) ?? [];
        members.push(entry.index);
        groups.set(entry.spawn.kind, members);
      }
      const slots = groupSlots(groups.size);
      let at = 0;
      for (const [kind, indexes] of groups) {
        const slot = slots[at++];
        if (slot === undefined) continue;
        placements.push({ kind, row, count: indexes.length, slot, name: t(`enemy.${kind}`), spawnIndexes: indexes });
      }
      continue;
    }
    const slots = groupSlots(entries.length);
    entries.forEach((entry, at) => {
      const slot = slots[at];
      if (slot === undefined) return;
      const kindName = t(`enemy.${entry.spawn.kind}`);
      const total = totals.get(entry.spawn.kind) ?? 1;
      const name = total > 1 ? t('board.enemyNumbered', { name: kindName, n: numbers[entry.index]! }) : kindName;
      placements.push({
        kind: entry.spawn.kind,
        row,
        count: 1,
        slot,
        name,
        spawnIndexes: [entry.index],
      });
    });
  }
  return placements;
}

// The token the picked rule aims at: the condition's pick among the enemies, or none for an ally rule.
function reachTargetToken(placements: readonly EnemyPlacement[], spawns: readonly EnemySpawn[]): EnemyPlacement | null {
  if (!reachWhen) return null;
  const self = selectedGambitActor();
  if (!self) return null;
  const actors = spawns.map(spawn => enemyGambitActor(spawn.kind, spawn.row));
  const target = conditionTarget(reachWhen, { self, allies: [self], enemies: actors });
  if (!target) return null;
  const index = actors.indexOf(target);
  if (index < 0) return null;
  return placements.find(placement => placement.spawnIndexes.includes(index)) ?? null;
}

// The chosen action's reach only means something for an enemy; a self or ally action falls back to the normal attack.
function reachActionFor(action: ActionKind): ActionKind {
  return ACTION_TARGET[action] === 'enemy' ? action : 'attack';
}

function renderReach(): void {
  if (isGuildMode() || screen !== 'build') return;
  reachAction = reachActionFor(reachAction);
  renderBoard();
}

// The board reads the same state as the rule column: the seats, the opponents and what the picked action reaches.
function renderBoard(): void {
  if (!board || isGuildMode() || screen !== 'build') return;
  const model = boardModel();
  if (
    enemyHelp &&
    !model.enemies.some(token => token.kind === enemyHelp?.kind && enemySeat(token.row, token.slot) === enemyHelp.seat)
  ) {
    hideEnemyHelp();
    model.selectedEnemySeat = null;
  }
  board.render(model);
}

function boardModel(): BoardModel {
  const allies: BoardAllyToken[] = [];
  activeParty().forEach((slot, index) => {
    const seat = memberSeatFor(slot, index);
    const row = seatRow(seat);
    const member = activeMember(index);
    const elements = member ? memberElementChoices(member) : [];
    const note =
      slot.classKind === 'swordsman' && row === 'back'
        ? t('guild.formation.noReach')
        : slot.classKind === 'archer' && row === 'front'
          ? t('guild.formation.frontPenalty')
          : null;
    allies.push({
      index,
      memberId: member?.id ?? null,
      seat,
      name: memberName(index),
      title: note ? `${memberName(index)}${t('list.sep')}${note}` : memberName(index),
      meta: member
        ? `${t(`class.${member.classKind}`)}${t('builder.memberMetaSep')}${t(`temperament.${member.temperament}`)}`
        : `${t(`class.${slot.classKind}`)}${t('builder.memberMetaSep')}${t(`row.${row}`)}`,
      classKind: slot.classKind,
      elements,
      weak: member ? memberHitsWeakness(member) : false,
      note,
    });
  });

  const spawns = currentOpponents();
  const placements = enemyPlacements(spawns);
  const target = reachTargetToken(placements, spawns);
  const actor = memberReachActor(reachMemberIndex);
  const enemies: BoardEnemyToken[] = placements.map(placement => {
    const reach = actor ? reachMark(actor, enemyReachActor(placement.kind, placement.row), reachAction) : null;
    return {
      kind: placement.kind,
      row: placement.row,
      count: placement.count,
      slot: placement.slot,
      reach,
      name: placement.name,
      arrow: placement === target && reach === 'reach',
      title: boardEnemyTitle(placement.name, placement.kind, placement.count),
    };
  });

  return {
    allies,
    enemies,
    allyLabel: t('board.side.ally'),
    enemyLabel: t('board.side.enemy'),
    reachFromIndex: reachMemberIndex,
    selectedEnemySeat: enemyHelp?.seat ?? null,
    emptyTitle: t('guild.formation.empty'),
    moveTitle: t('guild.formation.moveHere'),
  };
}

// The token's title carries the detail the board draws small: the attribute, the traits and the weak points.
function boardEnemyTitle(name: string, kind: EnemyKind, count: number): string {
  const def = ENEMIES[kind];
  const parts = [t('builder.enemyCount', { name, n: count })];
  if (def.element) parts.push(t(`element.${def.element}`));
  for (const trait of def.traits) parts.push(t(`trait.${trait}`));
  for (const note of weaknessNotes(def.element)) {
    if (note.textContent) parts.push(note.textContent);
  }
  return parts.join(t('list.sep'));
}

function renderArenaReward(): void {
  const box = $('glArenaReward');
  box.replaceChildren();
  const match = ARENA_MATCHES[arenaMatch];
  if (!match || !matchGrantsReward(arenaMatch) || match.reward.length === 0) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const title = document.createElement('div');
  title.className = 'arena-reward-title';
  title.textContent = t('arena.rewardTitle');
  box.append(title);
  const line = document.createElement('div');
  line.className = 'arena-reward-parts';
  line.textContent = match.reward.map(arenaPartLabel).join(t('list.sep'));
  box.append(line);
  if (arenaMatchWon(arena.cleared, arenaMatch)) {
    const taken = document.createElement('div');
    taken.className = 'arena-reward-taken';
    taken.textContent = t('arena.rewardTaken');
    box.append(taken);
  }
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

function arenaPartLabel(part: ArenaPart): string {
  switch (part.kind) {
    case 'condition':
      return t(`condition.${part.condition}`);
    case 'action':
      return t(`action.${part.action}`);
    case 'slots':
      return t('arena.part.slot', { n: part.slots });
    case 'seats':
      return t('arena.part.seat', { n: part.seats });
    case 'ally':
      return t('arena.part.ally', { className: t(`class.${part.ally.classKind}`), row: t(`row.${part.ally.row}`) });
  }
}

// The reveal names a part apart from its kind, so "an ally" does not read as "Ally: swordsman".
function arenaPartKind(part: ArenaPart): string {
  return t(`arena.partKind.${part.kind}`);
}

function arenaPartName(part: ArenaPart): string {
  switch (part.kind) {
    case 'condition':
      return t(`condition.${part.condition}`);
    case 'action':
      return t(`action.${part.action}`);
    case 'slots':
      return t('arena.part.slot', { n: part.slots });
    case 'seats':
      return t('arena.part.seat', { n: part.seats });
    case 'ally':
      return t('arena.reveal.allyName', {
        className: t(`class.${part.ally.classKind}`),
        row: t(`row.${part.ally.row}`),
      });
  }
}

// The guild: the leagues, the roster and the archive behind the top tabs. Every list reads the saved guild state.
function renderGuild(): void {
  renderGuildTabs();
  $('glDeployed').textContent = t('guild.deployedCount', {
    n: deployedMembers(arena).length,
    max: partySeats(arena.cleared),
  });
  renderLeagues();
  renderLeagueMatches();
  renderClearRecord();
  renderRoster();
  renderArchive();
  renderDungeons();
  renderDiveStates();
}

function renderGuildTabs(): void {
  document.querySelectorAll<HTMLButtonElement>('#glGuildTabs [data-guild-tab]').forEach(button => {
    button.classList.toggle('active', button.dataset.guildTab === guildTab);
  });
  document.querySelectorAll<HTMLElement>('#glGuild [data-guild-panel]').forEach(panel => {
    panel.hidden = panel.dataset.guildPanel !== guildTab;
  });
}

function allLeaguesConquered(): boolean {
  return LEAGUES.every(league => leagueConquered(arena.cleared, league));
}

function renderClearRecord(): void {
  $('glClearRecord').hidden = !allLeaguesConquered();
}

// The clear screen waits for every league and for the deep league's conquest reward, then shows once.
function showClearIfWon(): void {
  if (arena.clearSeen || !allLeaguesConquered()) return;
  arena.clearSeen = true;
  writeGuildProgress(arena);
  openClear();
}

function openClear(): void {
  renderClearScreen();
  $('glClear').hidden = false;
  playJingle('clear');
}

function closeClear(): void {
  $('glClear').hidden = true;
  openGuild();
}

function renderClearScreen(): void {
  $('glClearTitle').textContent = t('guild.clear.title');
  const leagues = $('glClearLeagues');
  leagues.replaceChildren();
  for (const league of LEAGUES) {
    const item = document.createElement('span');
    item.className = 'clear-league';
    item.textContent = t(`league.${league.id}`);
    leagues.append(item);
  }
  const members = $('glClearMembers');
  members.replaceChildren();
  for (const id of arena.roster) {
    const member = ROSTER[id];
    if (!member) continue;
    const item = document.createElement('div');
    item.className = 'clear-member';
    const portrait = document.createElement('img');
    portrait.className = 'clear-portrait';
    portrait.src = memberPortraitUrl(id) ?? emblemImage(member.classKind);
    portrait.alt = t(`member.${id}`);
    portrait.draggable = false;
    item.append(portrait);
    members.append(item);
  }
  $('glClearLine').textContent = t('guild.clear.line');
}

// The enemy kinds a league's matches bring, in the order they first appear.
function leagueEnemyKinds(league: League): EnemyKind[] {
  const kinds: EnemyKind[] = [];
  for (const index of leagueMatchIndexes(league)) {
    for (const spawn of ARENA_MATCHES[index]?.enemies ?? []) {
      if (!kinds.includes(spawn.kind)) kinds.push(spawn.kind);
    }
  }
  return kinds;
}

// The enemy faces on a league's card: small pixel pictures, dark shapes alone while the league stays locked.
function leagueFoeList(league: League, open: boolean): HTMLElement {
  const list = document.createElement('span');
  list.className = 'league-foes';
  for (const kind of leagueEnemyKinds(league)) {
    const tile = document.createElement('span');
    tile.className = 'league-foe';
    const image = document.createElement('img');
    image.src = foeSourceUrl(kind);
    image.alt = open ? t(`enemy.${kind}`) : '';
    image.draggable = false;
    tile.append(image);
    list.append(tile);
  }
  return list;
}

// What conquering the league brings: the companion stays a dark portrait behind a question mark, and the parts
// follow as one line of names. The line keeps the full list in its title.
function leagueRewardPreview(league: League): HTMLElement {
  const row = document.createElement('span');
  row.className = 'league-reward';
  const portrait = league.recruit ? memberPortraitUrl(league.recruit) : null;
  if (portrait) {
    const tile = document.createElement('span');
    tile.className = 'league-recruit';
    tile.title = t('guild.leagueRecruit');
    const image = document.createElement('img');
    image.src = portrait;
    image.alt = '';
    image.draggable = false;
    const mark = document.createElement('span');
    mark.className = 'league-recruit-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = t('guild.leagueRewardHidden');
    tile.append(image, mark);
    row.append(tile);
  }
  const names = leagueRewardParts(league).map(arenaPartName);
  if (names.length > 0) {
    const text = document.createElement('span');
    text.className = 'league-reward-text';
    text.textContent = names.join(t('guild.metaSep'));
    text.title = names.join(t('guild.metaSep'));
    row.append(text);
  }
  return row;
}

function leagueBackdropId(league: League): BattleBackdropId {
  return BATTLE_LEAGUE_BACKDROPS[league.id] ?? 'yard';
}

// The league's battlefield laid under the top of its card: bright while the league can be played, grey and dark
// under a lock.
function leagueArt(league: League): HTMLElement {
  const art = document.createElement('span');
  art.className = 'league-art';
  art.setAttribute('aria-hidden', 'true');
  const image = document.createElement('img');
  image.src = backdropSourceUrl(leagueBackdropId(league));
  image.alt = '';
  image.draggable = false;
  art.append(image);
  return art;
}

function renderLeagues(): void {
  const box = $('glLeagues');
  box.replaceChildren();
  for (const league of LEAGUES) {
    const progress = leagueProgress(arena, league);
    const conquered = leagueConquered(arena.cleared, league);
    const open = leagueOpen(arena.cleared, league);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'league gl-panel';
    button.dataset.league = league.id;
    button.disabled = !open;
    if (conquered) button.classList.add('conquered');
    else if (open) button.classList.add('open');
    if (!open) button.classList.add('locked');
    if (league.id === selectedLeague) button.classList.add('selected');
    // The lamp lights for a league that can be played, burns brightest once conquered, and stays dark under a lock.
    const lamp = document.createElement('span');
    lamp.className = 'league-lamp';
    lamp.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'league-name';
    name.textContent = t(`league.${league.id}`);
    const mark = document.createElement('span');
    mark.className = 'league-mark';
    mark.textContent = conquered ? t('guild.conquered') : open ? t('guild.open') : t('guild.locked');
    const head = document.createElement('span');
    head.className = 'league-head';
    head.append(lamp, name, mark);
    const theme = document.createElement('span');
    theme.className = 'league-theme';
    theme.textContent = t(`league.${league.id}.theme`);
    const foot = document.createElement('span');
    foot.className = 'league-foot';
    const meta = document.createElement('span');
    meta.className = 'league-meta';
    meta.textContent = t('guild.leagueMatches', { won: progress.won, total: progress.total });
    const reward = document.createElement('span');
    reward.className = 'league-reward-group';
    const rewardLabel = document.createElement('span');
    rewardLabel.className = 'league-reward-label';
    rewardLabel.textContent = t('guild.conquest.title');
    reward.append(rewardLabel, leagueRewardPreview(league));
    reward.title = reward.textContent ?? '';
    foot.append(meta, reward);
    const body = document.createElement('span');
    body.className = 'league-body';
    body.append(head, theme, leagueFoeList(league, open), foot);
    button.append(leagueArt(league), body);
    box.append(button);
  }
}

// The enemy kinds a dungeon's floors bring, once each, in the order they first appear.
function dungeonEnemyKinds(id: DungeonId): EnemyKind[] {
  const kinds: EnemyKind[] = [];
  for (const encounter of DUNGEONS[id].floors) {
    for (const spawn of ENCOUNTERS[encounter].enemies) {
      if (!kinds.includes(spawn.kind)) kinds.push(spawn.kind);
    }
  }
  return kinds;
}

function dungeonFoeList(id: DungeonId, open: boolean): HTMLElement {
  const list = document.createElement('span');
  list.className = 'dungeon-foes';
  for (const kind of dungeonEnemyKinds(id)) {
    const tile = document.createElement('span');
    tile.className = 'league-foe';
    const image = document.createElement('img');
    image.src = foeSourceUrl(kind);
    image.alt = open ? t(`enemy.${kind}`) : '';
    image.draggable = false;
    tile.append(image);
    list.append(tile);
  }
  return list;
}

// The dungeon tab: an open dungeon's card, or a locked one's condition, then the dives and stranded groups.
function renderDungeons(): void {
  const box = $('glDungeons');
  box.replaceChildren();
  for (const id of DUNGEON_IDS) {
    const def = DUNGEONS[id];
    const open = dungeonOpen(arena, id);
    const card = document.createElement('div');
    card.className = 'dungeon gl-panel';
    card.dataset.dungeon = id;
    if (!open) card.classList.add('locked');
    const art = document.createElement('div');
    art.className = 'dungeon-art';
    art.setAttribute('aria-hidden', 'true');
    const image = document.createElement('img');
    image.src = backdropSourceUrl('forest');
    image.alt = '';
    image.draggable = false;
    art.append(image);
    const body = document.createElement('div');
    body.className = 'dungeon-body';
    const head = document.createElement('div');
    head.className = 'dungeon-head';
    const name = document.createElement('span');
    name.className = 'dungeon-name';
    name.textContent = t(`dungeon.${id}`);
    const mark = document.createElement('span');
    mark.className = 'dungeon-mark';
    mark.textContent = open ? t('guild.open') : t('guild.locked');
    head.append(name, mark);
    const meta = document.createElement('div');
    meta.className = 'dungeon-meta';
    meta.textContent = t('guild.dungeonFloors', { n: def.floors.length });
    body.append(head, meta, dungeonFoeList(id, open));
    if (open) {
      const actions = document.createElement('div');
      actions.className = 'dungeon-actions';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'gl-btn gl-btn-main';
      go.dataset.dungeonGo = id;
      go.textContent = t('guild.dungeonGo');
      actions.append(go);
      if (deepestStrandedFloor(id) !== null) {
        const rescue = document.createElement('button');
        rescue.type = 'button';
        rescue.className = 'gl-btn';
        rescue.dataset.dungeonRescue = id;
        rescue.textContent = t('guild.dungeonRescue');
        actions.append(rescue);
      }
      body.append(actions);
    } else {
      const locked = document.createElement('div');
      locked.className = 'dungeon-locked-line';
      locked.textContent = t('guild.dungeonLocked', { league: t(`league.${def.openLeague}`) });
      body.append(locked);
    }
    card.append(art, body);
    box.append(card);
  }
}

// The dives in progress and every stranded group, by dungeon and floor. The list stays empty when there is nothing.
function renderDiveStates(): void {
  const box = $('glDiveStates');
  box.replaceChildren();
  const rows: HTMLElement[] = [];
  arena.dives.forEach((dive, index) => {
    const names = dive.members.map(member => t(`member.${member.id}`)).join(t('list.sep'));
    const row = stateRow(
      t('guild.diveStateRow', {
        dungeon: t(`dungeon.${dive.dungeon}`),
        floor: Math.min(dive.floorIndex + 1, DUNGEONS[dive.dungeon].floors.length),
        total: DUNGEONS[dive.dungeon].floors.length,
        names,
      }),
    );
    const resume = document.createElement('button');
    resume.type = 'button';
    resume.className = 'gl-btn dive-resume';
    resume.dataset.diveResume = String(index);
    resume.textContent = t('guild.diveResume');
    row.append(resume);
    rows.push(row);
  });
  for (const [floor, ids] of strandedGroups()) {
    const [dungeon, number] = floor.split(':');
    const names = ids.map(id => t(`member.${id}`)).join(t('list.sep'));
    rows.push(
      stateRow(
        t('guild.strandedGroup', {
          dungeon: t(`dungeon.${dungeon}`),
          floor: number,
          names,
        }),
        'dive-state-stranded',
      ),
    );
  }
  if (rows.length === 0) {
    box.hidden = true;
    return;
  }
  const title = document.createElement('div');
  title.className = 'dive-states-title';
  title.textContent = t('guild.diveStatesTitle');
  box.append(title, ...rows);
  box.hidden = false;
}

function stateRow(text: string, className = ''): HTMLElement {
  const row = document.createElement('div');
  row.className = `dive-state-row ${className}`.trim();
  row.textContent = text;
  return row;
}

// The stranded members grouped by dungeon and floor, deepest last.
function strandedGroups(): [string, string[]][] {
  const groups = new Map<string, string[]>();
  for (const [id, entry] of Object.entries(arena.stranded)) {
    const key = `${entry.dungeon}:${entry.floor}`;
    const ids = groups.get(key) ?? [];
    ids.push(id);
    groups.set(key, ids);
  }
  return [...groups.entries()].sort((a, b) => {
    const [dungeonA, floorA] = a[0].split(':');
    const [dungeonB, floorB] = b[0].split(':');
    return dungeonA === dungeonB ? Number(floorA) - Number(floorB) : dungeonA.localeCompare(dungeonB);
  });
}

function memberName(index: number): string {
  const member = activeMember(index);
  if (member) return t(`member.${member.id}`);
  const slot = activeParty()[index];
  return slot ? t('builder.member', { className: t(`class.${slot.classKind}`), n: memberNumber(index) }) : '';
}

function memberMeta(member: GuildMember, row: Row = member.row, withTemperament = true): string {
  const rank = memberRank(arena, member.id);
  const parts = [
    t(`class.${member.classKind}`),
    t(`row.${row}`),
    t('guild.slotCount', { n: memberSlotsFor(guildParts(arena), member, rank) }),
  ];
  if (withTemperament) parts.splice(2, 0, t(`temperament.${member.temperament}`));
  return parts.join(t('guild.metaSep'));
}

// The attributes a member may cast: only a mage names them.
function memberElementChoices(member: GuildMember): readonly Element[] {
  return member.classKind === 'mage' ? memberElements(member) : [];
}

// The member's attributes as colored marks. A class without attributes shows none.
function memberElementChips(member: GuildMember, className: string): HTMLElement | null {
  const elements = memberElementChoices(member);
  if (elements.length === 0) return null;
  const box = document.createElement('span');
  box.className = className;
  box.title = t('guild.elements');
  for (const element of elements) box.append(elementChip(element, 'element-mark'));
  return box;
}

// Whether the member's attributes beat one of the opponents the builder shows now.
function memberHitsWeakness(member: GuildMember): boolean {
  const elements = memberElementChoices(member);
  if (elements.length === 0) return false;
  for (const spawn of currentOpponents()) {
    const defender = ENEMIES[spawn.kind].element;
    if (!defender) continue;
    const match = elementMatchups(defender);
    if (elements.some(element => match.strong.includes(element))) return true;
  }
  return false;
}

// A trial slot carries no guild id, so its seat comes from its place in the fixed party. A guild member reads the
// seat of the dive being built, or the dive in progress.
function memberSeatFor(unit: GuildMember | PartySlot, index: number): number {
  if ('id' in unit) {
    if (isDungeonMode()) {
      const dive = currentGuildDive;
      const seat = dive?.members.find(member => member.id === unit.id)?.seat ?? divePickSeats[unit.id];
      if (seat !== undefined) return seat;
    }
    return memberSeat(arena, unit.id);
  }
  return unit.seat ?? index + 1;
}

// The row a member stands in on the screen it is being built for. A dive member reads the dive's seat.
function activeMemberRow(member: GuildMember): Row {
  if (!isDungeonMode()) return memberRow(arena, member.id);
  const dive = currentGuildDive;
  const seat = dive?.members.find(entry => entry.id === member.id)?.seat ?? divePickSeats[member.id];
  return seat === undefined ? member.row : seatRow(seat);
}

// A member's values with its class growth at the guild's fixed level and its own mastery gain, as a match sends them.
function memberStats(member: GuildMember): {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  spirit: number;
} {
  const slot = { classKind: member.classKind, row: member.row };
  const base = partyBase(ARENA_TUNE.level, BATTLE_RULES, [slot])[0]!;
  const mul = masteryStatMul(memberRank(arena, member.id));
  return {
    hp: Math.round(base.maxHp * mul),
    atk: Math.round(base.atk * mul),
    def: Math.round(base.def),
    speed: Math.round(base.speed),
    mp: base.maxMp,
    spirit: base.maxSpirit,
  };
}

// One roster card: the member's portrait, name, class, row, slots, temperament and attributes, with the deploy
// toggle. A member who can go out keeps the deployed card's brightness and a main button. A deployed card also names
// its first rule in the builder's own words.
function rosterCard(member: GuildMember, deployed: boolean): HTMLElement {
  const item = document.createElement('div');
  item.className = 'roster-member gl-panel';
  item.dataset.rosterMember = member.id;
  const partyFull = arena.party.length >= partySeats(arena.cleared);
  const stranded = arena.stranded[member.id] ?? null;
  const downed = arena.downed.includes(member.id);
  const unavailable = stranded !== null || downed;
  const inParty = arena.party.includes(member.id);
  const canDeploy = !deployed && !partyFull && !unavailable;
  if (deployed) item.classList.add('deployed');
  else if (!canDeploy) item.classList.add('benched');
  if (stranded) item.classList.add('stranded');
  if (downed) item.classList.add('downed');
  // The member's portrait, so the roster reads like the member cards in a fight.
  const portrait = document.createElement('img');
  portrait.className = 'roster-emblem';
  portrait.src = memberPortraitUrl(member.id) ?? emblemImage(member.classKind);
  portrait.alt = '';
  portrait.setAttribute('aria-hidden', 'true');
  portrait.draggable = false;
  const body = document.createElement('div');
  body.className = 'roster-body';
  const head = document.createElement('div');
  head.className = 'roster-head';
  const name = document.createElement('span');
  name.className = 'roster-name';
  name.textContent = t(`member.${member.id}`);
  head.append(name);
  const meta = document.createElement('div');
  meta.className = 'roster-meta';
  meta.textContent = memberMeta(member, deployed ? memberRow(arena, member.id) : member.row, false);
  const temperament = document.createElement('span');
  temperament.className = 'roster-temperament';
  temperament.textContent = t(`temperament.${member.temperament}`);
  const elements = memberElementChips(member, 'roster-elements');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'roster-toggle';
  button.dataset.member = member.id;
  button.textContent =
    unavailable && inParty
      ? t('guild.undeploy')
      : stranded
        ? t('guild.strandedShort')
        : downed
          ? t('guild.downed')
          : deployed
            ? t('guild.undeploy')
            : t('guild.deploy');
  button.disabled = !deployed && !(unavailable && inParty) && (partyFull || unavailable);
  if (canDeploy) button.classList.add('primary');
  body.append(head, meta, temperament, rosterStats(member));
  if (elements) body.append(elements);
  if (stranded) {
    const state = document.createElement('span');
    state.className = 'roster-state';
    state.textContent = t('guild.stranded', {
      dungeon: t(`dungeon.${stranded.dungeon}`),
      floor: stranded.floor,
      left: stranded.left,
    });
    body.append(state);
  } else if (downed) {
    const state = document.createElement('span');
    state.className = 'roster-state downed';
    state.textContent = t('guild.downed');
    body.append(state);
  }
  body.append(button);
  if (downed) {
    const revive = document.createElement('button');
    revive.type = 'button';
    revive.className = 'roster-revive gl-btn';
    revive.dataset.revive = member.id;
    revive.textContent = t('guild.revive', { n: WIPE_TUNE.reviveMaterials });
    revive.disabled = arena.materials < WIPE_TUNE.reviveMaterials;
    body.append(revive);
  }
  if (button.disabled && !unavailable) {
    const reason = document.createElement('span');
    reason.className = 'roster-full-reason';
    reason.textContent = t('guild.rosterFull', { max: partySeats(arena.cleared) });
    body.append(reason);
  }
  item.append(portrait, body);
  const skills = skillChips(memberActions(guildParts(arena), member, memberRank(arena, member.id)), 'roster-skills');
  if (skills) {
    const label = document.createElement('span');
    label.className = 'roster-skills-label';
    label.textContent = t('guild.skills');
    skills.prepend(label);
    // One line on every card: the chips that do not fit are cut, and the row's title names them all.
    skills.title = skillActions(memberActions(guildParts(arena), member, memberRank(arena, member.id)))
      .map(action => t(`action.${action}`))
      .join(' · ');
    item.append(skills);
  }
  if (deployed) {
    const rule = arena.rules[member.id]?.[0];
    if (rule) {
      const line = document.createElement('div');
      line.className = 'roster-rule';
      line.dataset.line = '1';
      line.dataset.ruleSentence = ruleSentence(rule.when, rule.then);
      line.textContent = line.dataset.ruleSentence;
      item.append(line);
    }
  }
  return item;
}

// The member's numbers in a small table: HP, attack, defence and speed, then the pool its class spends (MP or spirit).
// Each number keeps its one-line explanation in its title, so the card stays names and numbers.
function rosterStats(member: GuildMember): HTMLElement {
  const stats = memberStats(member);
  const box = document.createElement('dl');
  box.className = 'roster-stats';
  const hints: Record<string, string> = {
    hp: t('guild.statHint.hp'),
    atk: t('guild.statHint.atk'),
    def: t('guild.statHint.def'),
    speed: t('guild.statHint.speed'),
    mp: t('guild.statHint.mp'),
    spirit: t('guild.statHint.spirit'),
  };
  const rows: [string, string, number][] = [
    ['hp', t('guild.stat.hp'), stats.hp],
    ['atk', t('guild.stat.atk'), stats.atk],
    ['def', t('guild.stat.def'), stats.def],
    ['speed', t('guild.stat.speed'), stats.speed],
  ];
  if (stats.mp > 0) rows.push(['mp', t('guild.stat.mp'), stats.mp]);
  else rows.push(['spirit', t('guild.stat.spirit'), stats.spirit]);
  for (const [key, label, value] of rows) {
    const cell = document.createElement('div');
    cell.className = 'roster-stat';
    cell.dataset.stat = key;
    const term = document.createElement('dt');
    term.textContent = label;
    const amount = document.createElement('dd');
    amount.textContent = String(value);
    amount.title = hints[key] ?? '';
    cell.append(term, amount);
    box.append(cell);
  }
  return box;
}

// The deployed members in the shape the board uses: front seats 1-3 and back seats 4-6, with an empty seat left as a
// dotted slot. The roster only shows the seats; moving them stays on the board.
function rosterSeats(): HTMLElement {
  const area = document.createElement('div');
  area.className = 'roster-seats';
  const deployed = deployedMembers(arena);
  for (const row of ['front', 'back'] as const) {
    const line = document.createElement('div');
    line.className = `roster-seat-row roster-seat-row-${row}`;
    const label = document.createElement('span');
    label.className = 'roster-seat-row-label';
    label.textContent = t(`row.${row}`);
    const grid = document.createElement('div');
    grid.className = 'roster-seat-grid';
    for (const seat of row === 'front' ? FRONT_SEATS : BACK_SEATS) {
      const cell = document.createElement('div');
      cell.className = 'roster-seat';
      cell.dataset.rosterSeat = String(seat);
      const member = deployed.find(item => memberSeat(arena, item.id) === seat);
      if (member) {
        cell.append(rosterCard(member, true));
      } else {
        cell.classList.add('empty');
        cell.textContent = `${seat} ${t('guild.formation.empty')}`;
      }
      grid.append(cell);
    }
    line.append(label, grid);
    area.append(line);
  }
  return area;
}

// The members left behind below the seats. Only a full party dims them; a member with room to go out stays bright.
// Their cards keep the same toggle.
function rosterBench(deployed: ReadonlySet<string>): HTMLElement | null {
  const list = document.createElement('div');
  list.className = 'roster-bench-list';
  list.dataset.rosterBench = '';
  for (const id of arena.roster) {
    if (deployed.has(id)) continue;
    const member = ROSTER[id];
    if (member) list.append(rosterCard(member, false));
  }
  if (list.childElementCount === 0) return null;
  const section = document.createElement('section');
  section.className = 'roster-bench';
  const head = document.createElement('h3');
  head.className = 'roster-bench-title';
  head.textContent = t('guild.bench');
  section.append(head, list);
  return section;
}

// The deployed members' attributes: each mage's own set plus the attribute of any skill the member has learned. The
// cleric's plain attack carries light as the class's own attribute. The count says how many members carry it.
function deployedElementCounts(): Map<Element, number> {
  const counts = new Map<Element, number>();
  const parts = guildParts(arena);
  for (const member of deployedMembers(arena)) {
    const elements = new Set<Element>(memberElements(member));
    if (member.classKind === 'cleric') elements.add('light');
    for (const action of memberActions(parts, member, memberRank(arena, member.id))) {
      const element = elementOfAction(action);
      if (element) elements.add(element);
    }
    for (const element of elements) counts.set(element, (counts.get(element) ?? 0) + 1);
  }
  return counts;
}

function renderRosterSummary(): void {
  const box = $('glRosterSummary');
  box.replaceChildren();
  const label = document.createElement('span');
  label.className = 'roster-summary-label';
  label.textContent = t('guild.elementSummary');
  box.append(label);
  const counts = deployedElementCounts();
  if (counts.size === 0) {
    const none = document.createElement('span');
    none.className = 'roster-summary-none';
    none.textContent = t('guild.elementNone');
    box.append(none);
    return;
  }
  for (const element of ELEMENTS) {
    const count = counts.get(element);
    if (!count) continue;
    const total = document.createElement('span');
    total.className = 'roster-element-total';
    total.dataset.element = element;
    total.dataset.elementCount = String(count);
    const amount = document.createElement('span');
    amount.className = 'roster-element-count';
    amount.textContent = t('guild.elementCount', { n: count });
    total.append(elementChip(element, 'element-mark'), amount);
    box.append(total);
  }
}

function renderRoster(): void {
  renderRosterSummary();
  const box = $('glRoster');
  box.replaceChildren();
  const deployed = deployedMembers(arena);
  box.append(rosterSeats());
  const bench = rosterBench(new Set(deployed.map(member => member.id)));
  if (bench) box.append(bench);
}

function renderArchive(): void {
  const box = $('glArchive');
  box.replaceChildren();
  const parts = guildParts(arena);
  const sources = rewardPartSources();
  const conditions: HTMLElement[] = parts.conditions.map(condition =>
    archiveItem({
      key: `condition:${condition}`,
      name: t(`condition.${condition}`),
      desc: describeCondition(makeCondition(condition, { kind: 'nearestEnemy' })),
      fresh: arenaFresh(arena.fresh, 'condition', condition),
      holders: archivePartHolders(arena, parts, 'condition', condition),
    }),
  );
  box.append(archiveGroup(t('arena.partKind.condition'), conditions));
  const actions: HTMLElement[] = parts.actions.map(action =>
    archiveItem({
      key: `action:${action}`,
      name: t(`action.${action}`),
      desc: describeAction(action, currentOpponents().length || undefined),
      fresh: arenaFresh(arena.fresh, 'action', action),
      holders: archivePartHolders(arena, parts, 'action', action),
    }),
  );
  for (const source of sources) {
    if (source.part.kind !== 'action') continue;
    if (parts.actions.includes(source.part.action)) continue;
    actions.push(archiveLockedItem(`action:${source.part.action}`, t(`action.${source.part.action}`), source));
  }
  box.append(archiveGroup(t('arena.partKind.action'), actions));
  const slots: HTMLElement[] = [
    archiveItem({
      key: `slots:${parts.slots}`,
      name: t('guild.archive.slot', { n: parts.slots }),
      desc: '',
      fresh: false,
      holders: [],
    }),
  ];
  for (const source of sources) {
    if (source.part.kind !== 'slots') continue;
    if (source.part.slots <= parts.slots) continue;
    slots.push(
      archiveLockedItem(`slots:${source.part.slots}`, t('guild.archive.slot', { n: source.part.slots }), source),
    );
  }
  box.append(archiveGroup(t('arena.partKind.slots'), slots));
}

// One kind of part under its own heading, so the archive reads as three small lists.
function archiveGroup(title: string, items: readonly HTMLElement[]): HTMLElement {
  const group = document.createElement('section');
  group.className = 'archive-group';
  const head = document.createElement('h3');
  head.className = 'archive-group-title';
  head.textContent = title;
  const list = document.createElement('div');
  list.className = 'archive-list';
  list.append(...items);
  group.append(head, list);
  return group;
}

interface ArchiveItemOptions {
  key: string;
  name: string;
  desc: string;
  fresh: boolean;
  holders: readonly string[];
}

function archiveItem({ key, name, desc, fresh, holders }: ArchiveItemOptions): HTMLElement {
  const item = document.createElement('div');
  item.className = 'archive-item gl-panel';
  item.dataset.archiveKey = key;
  if (fresh) item.classList.add('fresh');
  const head = document.createElement('div');
  head.className = 'archive-head';
  const nameNode = document.createElement('span');
  nameNode.className = 'archive-name';
  nameNode.textContent = name;
  head.append(nameNode);
  const held = archiveHolders(holders);
  if (held) head.append(held);
  if (fresh) {
    const mark = document.createElement('span');
    mark.className = 'archive-new';
    mark.textContent = t('builder.new');
    head.append(mark);
  }
  item.append(head);
  if (desc) {
    const line = document.createElement('div');
    line.className = 'archive-desc';
    line.textContent = desc;
    item.append(line);
  }
  return item;
}

// The faces of the members who carry a part, or one word when every member does. Each face keeps the member's name in
// its title, so the card stays names and numbers.
function archiveHolders(holders: readonly string[]): HTMLElement | null {
  if (holders.length === 0) return null;
  const box = document.createElement('span');
  box.className = 'archive-holders';
  if (holders.length >= arena.roster.length) {
    const all = document.createElement('span');
    all.className = 'archive-all';
    all.textContent = t('guild.archive.all');
    box.append(all);
    return box;
  }
  for (const id of holders) {
    const face = document.createElement('img');
    face.className = 'archive-face';
    face.src = memberFaceUrl(id) ?? '';
    face.alt = '';
    face.title = t(`member.${id}`);
    face.draggable = false;
    box.append(face);
  }
  return box;
}

// A part still behind a lock: its name and the league and match that bring it, after the parts the guild holds.
function archiveLockedItem(key: string, name: string, source: RewardPartSource): HTMLElement {
  const item = document.createElement('div');
  item.className = 'archive-item gl-panel locked';
  item.dataset.archiveKey = key;
  const head = document.createElement('div');
  head.className = 'archive-head';
  const nameNode = document.createElement('span');
  nameNode.className = 'archive-name';
  nameNode.textContent = name;
  const mark = document.createElement('span');
  mark.className = 'archive-lock';
  mark.textContent = t('guild.locked');
  head.append(nameNode, mark);
  const line = document.createElement('div');
  line.className = 'archive-source';
  const league = t(`league.${source.league.id}`);
  const match = t(`arena.match.${source.match.id}`);
  line.textContent = source.conquest
    ? t('guild.archive.sourceConquest', { league, match })
    : t('guild.archive.source', { league, match });
  item.append(head, line);
  return item;
}

// Put a member in or out of the party. The guild keeps at most four out at a time and always one; a new member joins
// at the end of its class's row, and the front row is pulled back into its bounds.
function toggleDeploy(id: string): void {
  if (!arena.roster.includes(id)) return;
  const at = arena.party.indexOf(id);
  if (at >= 0) {
    if (arena.party.length <= 1) return;
    arena.party.splice(at, 1);
  } else {
    if (arena.stranded[id] || arena.downed.includes(id)) return;
    if (arena.party.length >= partySeats(arena.cleared)) return;
    arena.party.push(id);
  }
  normalizeFormation(arena);
  writeGuildProgress(arena);
  clampSelection();
  renderGuild();
}

// Pay the materials to bring a downed member back, then redraw the roster.
function reviveGuildMember(id: string): void {
  if (!reviveMember(arena, id)) return;
  writeGuildProgress(arena);
  renderGuild();
}

// Move the chosen member to a seat: an empty seat takes it, an occupied seat swaps the two. The selection follows the
// member to its new place.
function moveFormationTo(seat: number): void {
  if (isDungeonMode()) {
    if (currentGuildDive) return;
    moveDiveMemberTo(seat as Seat);
    return;
  }
  if (!isArenaMode()) return;
  const member = activeMember(selectedMemberIndex);
  if (!member) return;
  if (!setMemberSeat(arena, member.id, seat as Seat)) return;
  writeGuildProgress(arena);
  const at = deployedMembers(arena).findIndex(item => item.id === member.id);
  if (at >= 0) {
    selectedMemberIndex = at;
    reachMemberIndex = at;
  }
  renderParty();
  renderReach();
}

function renderRetreat(): void {
  const box = $('glRetreat');
  box.replaceChildren();
  const head = document.createElement('div');
  head.className = 'member-head';
  const title = document.createElement('span');
  title.className = 'member-name';
  title.textContent = t('builder.retreat');
  head.append(title);
  box.append(head);
  if (isDungeonMode()) {
    renderDungeonRetreatRows(box);
    return;
  }

  const row = document.createElement('div');
  row.className = 'rule retreat-rule';
  const number = document.createElement('span');
  number.className = 'rule-num';
  number.textContent = '↩';

  const when = document.createElement('select');
  when.className = 'rule-when';
  when.dataset.role = 'when';
  for (const kind of RETREAT_KINDS) when.append(option(kind, t(`retreat.${kind}`)));
  when.value = data.retreat.when.kind;

  const value = document.createElement('select');
  value.className = 'rule-value';
  value.dataset.role = 'value';
  fillRetreatValue(value, data.retreat.when);

  when.addEventListener('change', () => {
    data.retreat.when = makeRetreatCondition(when.value as RetreatConditionKind, data.retreat.when, maxFloor());
    fillRetreatValue(value, data.retreat.when);
    changed();
  });
  value.addEventListener('change', () => {
    const condition = data.retreat.when;
    if (condition.kind === 'reachedFloor') data.retreat.when = { kind: condition.kind, floor: Number(value.value) };
    else if (condition.kind === 'allyHpBelow' || condition.kind === 'mageMpBelow')
      data.retreat.when = { kind: condition.kind, pct: Number(value.value) };
    else return;
    changed();
  });

  row.append(number, when, value);
  box.append(row);
}

// The guild dive's retreat rows, read from the top. A row holds one condition; the value picker follows the kind.
// Adding a row starts it at "never", and the last remaining row cannot be removed.
function renderDungeonRetreatRows(box: HTMLElement): void {
  diveRetreat.forEach((rule, index) => {
    const row = document.createElement('div');
    row.className = 'rule retreat-rule retreat-row';
    row.dataset.slot = String(index);
    const number = document.createElement('span');
    number.className = 'rule-num';
    number.textContent = String(index + 1);
    const when = document.createElement('select');
    when.className = 'rule-when';
    when.dataset.role = 'when';
    when.dataset.slot = String(index);
    for (const kind of RETREAT_KINDS) when.append(option(kind, t(`retreat.${kind}`)));
    when.value = rule.when.kind;
    const value = document.createElement('select');
    value.className = 'rule-value';
    value.dataset.role = 'value';
    value.dataset.slot = String(index);
    fillRetreatValue(value, rule.when);
    const whenPart = document.createElement('span');
    whenPart.className = 'rule-part retreat-when-part';
    const whenWord = document.createElement('button');
    whenWord.type = 'button';
    whenWord.className = 'rule-word gl-chip retreat-word';
    whenWord.dataset.role = 'when-word';
    whenWord.dataset.slot = String(index);
    whenWord.textContent = formatRetreat(rule.when);
    whenPart.append(whenWord, when, value);
    whenWord.addEventListener('click', () => openRulePart(whenPart, whenWord, when));
    whenPart.addEventListener('focusout', event => {
      if (!whenPart.contains(event.relatedTarget as Node | null)) closeRulePart(whenPart, whenWord);
    });
    when.addEventListener('change', () => {
      diveRetreat[index] = {
        when: makeRetreatCondition(when.value as RetreatConditionKind, rule.when, maxFloor()),
      };
      renderRetreat();
    });
    value.addEventListener('change', () => {
      const condition = diveRetreat[index]?.when;
      if (!condition) return;
      if (condition.kind === 'reachedFloor')
        diveRetreat[index] = { when: { kind: condition.kind, floor: Number(value.value) } };
      else if (condition.kind === 'allyHpBelow' || condition.kind === 'mageMpBelow')
        diveRetreat[index] = { when: { kind: condition.kind, pct: Number(value.value) } };
      else return;
      renderRetreat();
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'retreat-remove';
    remove.dataset.role = 'remove';
    remove.textContent = '×';
    remove.title = t('dive.removeRetreatRow');
    remove.disabled = diveRetreat.length <= 1;
    remove.addEventListener('click', () => {
      if (diveRetreat.length <= 1) return;
      diveRetreat.splice(index, 1);
      renderRetreat();
    });
    row.append(number, whenPart, remove);
    box.append(row);
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'retreat-add gl-btn';
  add.dataset.role = 'add';
  add.textContent = t('dive.addRetreatRow');
  add.addEventListener('click', () => {
    diveRetreat.push(cloneRetreat(DEFAULT_RETREAT));
    renderRetreat();
  });
  box.append(add);
}

function cloneRetreat(rule: RetreatRule): RetreatRule {
  switch (rule.when.kind) {
    case 'reachedFloor':
      return { when: { kind: rule.when.kind, floor: rule.when.floor } };
    case 'allyHpBelow':
    case 'mageMpBelow':
      return { when: { kind: rule.when.kind, pct: rule.when.pct } };
    default:
      return { when: { kind: rule.when.kind } };
  }
}

function fillRetreatValue(select: HTMLSelectElement, condition: RetreatCondition): void {
  select.replaceChildren();
  if (condition.kind === 'reachedFloor') {
    for (let floor = 1; floor <= maxFloor(); floor++) select.append(option(String(floor), String(floor)));
    select.value = String(condition.floor);
    select.hidden = false;
    return;
  }
  if (condition.kind === 'allyHpBelow' || condition.kind === 'mageMpBelow') {
    const steps: number[] = [...VIEW_TUNE.hpPctSteps];
    if (!steps.includes(condition.pct)) steps.push(condition.pct);
    steps.sort((a, b) => a - b);
    for (const step of steps) select.append(option(String(step), `${step}%`));
    select.value = String(condition.pct);
    select.hidden = false;
    return;
  }
  select.hidden = true;
}

function formatRetreat(condition: RetreatCondition): string {
  switch (condition.kind) {
    case 'never':
      return t('retreat.never');
    case 'reachedFloor':
      return t('dive.retreatReached', { n: condition.floor });
    case 'allyFell':
      return t('retreat.allyFell');
    case 'allyHpBelow':
      return t('dive.retreatHp', { pct: condition.pct });
    case 'mageMpBelow':
      return t('dive.retreatMp', { pct: condition.pct });
  }
}

function renderParty(): void {
  hideEnemyHelp();
  const box = $('glParty');
  box.replaceChildren();
  clampSelection();
  renderMemberHeader();
  activeParty().forEach((slot, index) => {
    const section = renderMember(slot, index);
    section.hidden = index !== selectedMemberIndex;
    box.append(section);
  });
}

// The right column's top: the selected member's portrait, name and line, then the words the rule rows follow.
function renderMemberHeader(): void {
  const box = $('glMemberHead');
  box.replaceChildren();
  const index = selectedMemberIndex;
  const slot = activeParty()[index];
  if (!slot) {
    box.hidden = true;
    return;
  }
  const member = activeMember(index);
  const portrait = document.createElement('img');
  portrait.className = 'build-portrait';
  portrait.src = (member ? memberPortraitUrl(member.id) : null) ?? emblemImage(slot.classKind);
  portrait.alt = '';
  portrait.setAttribute('aria-hidden', 'true');
  portrait.draggable = false;
  const body = document.createElement('div');
  body.className = 'build-member-body';
  const name = document.createElement('div');
  name.className = 'build-member-name';
  name.textContent = memberName(index);
  const meta = document.createElement('div');
  meta.className = 'build-member-meta';
  const metaParts = member
    ? [
        t(`class.${member.classKind}`),
        t(`row.${activeMemberRow(member)}`),
        t(`temperament.${member.temperament}`),
        t('builder.ruleSlots', { n: memberSlotCount(index) }),
      ]
    : [t(`class.${slot.classKind}`), t(`row.${slot.row}`), t('builder.ruleSlots', { n: memberSlotCount(index) })];
  meta.textContent = metaParts.join(t('builder.memberMetaSep'));
  const heading = document.createElement('div');
  heading.className = 'build-member-heading';
  const headingName = document.createElement('span');
  headingName.textContent = t('builder.memberRules', { name: memberName(index) });
  const hint = document.createElement('span');
  hint.className = 'build-member-hint';
  hint.textContent = t('builder.ruleOrder');
  heading.append(headingName, hint);
  const skills = skillChips(availableActions(index), 'build-member-skills');
  body.append(name);
  if (skills) body.append(skills);
  body.append(meta, heading);
  box.append(portrait, body);
  box.hidden = false;
}

function memberNumber(index: number): number {
  const party = activeParty();
  let number = 0;
  for (let i = 0; i <= index; i++) if (party[i]?.classKind === party[index]?.classKind) number++;
  return number;
}

function renderMember(slot: PartySlot, memberIndex: number): HTMLElement {
  const section = document.createElement('section');
  section.className = 'member gl-panel';
  section.dataset.member = String(memberIndex);
  section.style.setProperty('--gl-rule-lift', `${VIEW_TUNE.ruleDragLift}px`);
  section.style.setProperty('--gl-rule-drop-line', `${VIEW_TUNE.ruleDropLine}px`);
  section.style.setProperty('--gl-rule-drop-color', VIEW_TUNE.ruleDropColor);
  section.style.setProperty('--gl-rule-drag-shadow', VIEW_TUNE.ruleDragShadow);
  const dead = deadRules(activeRules()[memberIndex] ?? [], slot.classKind);
  for (let slotIndex = 0; slotIndex < memberSlotCount(memberIndex); slotIndex++) {
    section.append(renderRuleRow(memberIndex, slotIndex, dead[slotIndex] ?? null));
  }
  return section;
}

// A row moves by swapping its place in the member's rule list. The save keeps the new order, and the counts follow
// the rows they belong to instead of staying on the old line numbers.
function moveRuleOrder(memberIndex: number, from: number, to: number): void {
  const rules = activeRules()[memberIndex];
  if (!rules || from === to || from < 0 || to < 0 || from >= rules.length || to >= rules.length) return;
  const [moved] = rules.splice(from, 1);
  if (!moved) return;
  rules.splice(to, 0, moved);
  if (shownHits) {
    const moveRow = (row: number[] | undefined): void => {
      if (!row) return;
      const [value] = row.splice(from, 1);
      row.splice(to, 0, value ?? 0);
    };
    moveRow(shownHits.hits[memberIndex]);
    moveRow(shownHits.misses[memberIndex]);
  }
  if (isArenaMode() || isDungeonMode()) writeGuildProgress(arena);
  else writePageSave(data);
  sfx('gl.rowMove', SFX_GAP['gl.rowMove']);
  renderParty();
  renderReach();
  if (helpMember === memberIndex) showRuleHelp(memberIndex, helpSlot);
}

// The grip starts a pointer drag. The row itself stays in place while a thin line shows where it will land; the line
// sits in the gap before the row under the pointer, or after the last row. Pointer capture keeps the moves coming
// even when the pointer leaves the grip.
function startRuleDrag(event: PointerEvent, memberIndex: number, row: HTMLElement, grip: HTMLElement): void {
  if (event.button !== 0) return;
  const section = row.parentElement;
  if (!section) return;
  event.preventDefault();
  event.stopPropagation();
  const rows = [...section.querySelectorAll<HTMLElement>('.rule')];
  const from = rows.indexOf(row);
  if (from < 0) return;
  const line = document.createElement('span');
  line.className = 'rule-drop-line';
  line.hidden = true;
  section.append(line);
  row.classList.add('dragging');
  let insert = from;
  const startY = event.clientY;
  const at = (clientY: number): number => {
    for (let index = 0; index < rows.length; index++) {
      const before = rows[index];
      if (!before) return index;
      const rect = before.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return index;
    }
    return rows.length;
  };
  const place = (index: number): void => {
    const before = rows[index];
    const previous = rows[index - 1];
    if (before) line.style.top = `${before.offsetTop}px`;
    else if (previous) line.style.top = `${previous.offsetTop + previous.offsetHeight}px`;
  };
  const onMove = (move: PointerEvent): void => {
    if (Math.abs(move.clientY - startY) < VIEW_TUNE.ruleDragThreshold) return;
    insert = at(move.clientY);
    place(insert);
    line.hidden = false;
  };
  const cleanup = (): void => {
    grip.removeEventListener('pointermove', onMove);
    grip.removeEventListener('pointerup', onUp);
    grip.removeEventListener('pointercancel', onCancel);
    line.remove();
    row.classList.remove('dragging');
    if (grip.hasPointerCapture(event.pointerId)) grip.releasePointerCapture(event.pointerId);
  };
  const onUp = (): void => {
    const target = insert > from ? insert - 1 : insert;
    cleanup();
    const last = rows.length - 1;
    const to = Math.max(0, Math.min(last, target));
    if (to !== from) moveRuleOrder(memberIndex, from, to);
  };
  const onCancel = (): void => {
    cleanup();
  };
  try {
    grip.setPointerCapture(event.pointerId);
  } catch {
    // A synthetic pointer in a test has no capture to take; the events still reach the grip.
  }
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', onUp);
  grip.addEventListener('pointercancel', onCancel);
}

function renderRuleRow(memberIndex: number, slotIndex: number, dead: DeadRuleReason | null): HTMLElement {
  const rule = activeRules()[memberIndex][slotIndex];
  const row = document.createElement('div');
  row.className = 'rule';
  row.dataset.member = String(memberIndex);
  row.dataset.slot = String(slotIndex);
  row.dataset.ruleSentence = ruleSentence(rule.when, rule.then);

  const number = document.createElement('span');
  number.className = 'rule-num';
  number.textContent = String(slotIndex + 1);

  // The left edge: a grip for dragging, and two small buttons for a keyboard or a tap. The first row has no "up"
  // and the last row has no "down".
  const grip = document.createElement('span');
  grip.className = 'rule-grip';
  grip.dataset.role = 'grip';
  grip.textContent = '⋮⋮';
  grip.title = t('builder.ruleGrip');
  grip.setAttribute('aria-hidden', 'true');
  grip.addEventListener('pointerdown', event => startRuleDrag(event, memberIndex, row, grip));
  grip.addEventListener('click', event => event.stopPropagation());

  const moveUp = document.createElement('button');
  moveUp.type = 'button';
  moveUp.className = 'rule-move';
  moveUp.dataset.role = 'move-up';
  moveUp.dataset.member = String(memberIndex);
  moveUp.dataset.slot = String(slotIndex);
  moveUp.textContent = '↑';
  moveUp.title = t('builder.moveUp');
  moveUp.setAttribute('aria-label', t('builder.moveUp'));
  moveUp.disabled = slotIndex === 0;
  moveUp.addEventListener('click', event => {
    event.stopPropagation();
    moveRuleOrder(memberIndex, slotIndex, slotIndex - 1);
  });

  const moveDown = document.createElement('button');
  moveDown.type = 'button';
  moveDown.className = 'rule-move';
  moveDown.dataset.role = 'move-down';
  moveDown.dataset.member = String(memberIndex);
  moveDown.dataset.slot = String(slotIndex);
  moveDown.textContent = '↓';
  moveDown.title = t('builder.moveDown');
  moveDown.setAttribute('aria-label', t('builder.moveDown'));
  moveDown.disabled = slotIndex >= memberSlotCount(memberIndex) - 1;
  moveDown.addEventListener('click', event => {
    event.stopPropagation();
    moveRuleOrder(memberIndex, slotIndex, slotIndex + 1);
  });

  const gripBox = document.createElement('div');
  gripBox.className = 'rule-grip-box';
  gripBox.append(grip, moveUp, moveDown);

  // The row reads as a sentence. Each part is a chip; pressing the chip shows its picker in place.
  const sentence = document.createElement('div');
  sentence.className = 'rule-sentence';

  const when = document.createElement('select');
  when.className = 'rule-when';
  when.dataset.member = String(memberIndex);
  when.dataset.slot = String(slotIndex);
  when.dataset.role = 'when';
  fillConditionOptions(when, rule.when, memberIndex);

  const whenPart = document.createElement('span');
  whenPart.className = 'rule-part rule-when-part';
  const whenWord = document.createElement('button');
  whenWord.type = 'button';
  whenWord.className = 'rule-word gl-chip rule-word-when';
  whenWord.dataset.role = 'when-word';
  whenWord.dataset.member = String(memberIndex);
  whenWord.dataset.slot = String(slotIndex);
  whenWord.textContent = conditionLabel(rule.when);
  whenPart.append(whenWord, when);
  whenWord.addEventListener('click', () => openRulePart(whenPart, whenWord, when));
  whenPart.addEventListener('focusout', event => {
    if (!whenPart.contains(event.relatedTarget as Node | null)) closeRulePart(whenPart, whenWord);
  });

  when.addEventListener('change', () => {
    const choice = conditionChoices(rule.when, memberIndex).find(condition => conditionKey(condition) === when.value);
    if (!choice) return;
    rule.when = choice;
    // A condition picks a kind of character; an action that does not fit it is replaced by the first that does.
    const allowed = actionsFor(memberIndex, rule.when);
    if (!allowed.includes(rule.then) && allowed.length) rule.then = allowed[0];
    row.dataset.ruleSentence = ruleSentence(rule.when, rule.then);
    markPartUsed('condition', rule.when.kind);
    reachMemberIndex = memberIndex;
    reachWhen = rule.when;
    reachAction = rule.then;
    changed();
    renderParty();
  });

  const action = document.createElement('select');
  action.className = 'rule-then';
  action.dataset.member = String(memberIndex);
  action.dataset.slot = String(slotIndex);
  action.dataset.role = 'then';
  const actionOptions = actionsFor(memberIndex, rule.when);
  if (!actionOptions.includes(rule.then) && actionOptions.length) rule.then = actionOptions[0];
  const groups: [string, readonly ActionKind[]][] = [
    ['builder.skillGroup', actionOptions.filter(action => !COMMON_ACTIONS.includes(action))],
    ['builder.commonGroup', actionOptions.filter(action => COMMON_ACTIONS.includes(action))],
  ];
  for (const [key, kinds] of groups) {
    if (!kinds.length) continue;
    const group = document.createElement('optgroup');
    group.label = t(key);
    for (const kind of kinds) {
      const item = option(kind, actionLabel(kind));
      item.title = describeAction(kind, currentOpponents().length || undefined);
      group.append(item);
    }
    action.append(group);
  }
  action.value = rule.then;
  markActionElement(action, rule.then);
  const effect = document.createElement('span');
  setEffectMark(effect, rule.then);

  const thenPart = document.createElement('span');
  thenPart.className = 'rule-part rule-then-part';
  const thenWord = document.createElement('button');
  thenWord.type = 'button';
  thenWord.className = 'rule-word gl-chip rule-word-then';
  thenWord.dataset.role = 'then-word';
  thenWord.dataset.member = String(memberIndex);
  thenWord.dataset.slot = String(slotIndex);
  thenWord.textContent = actionLabel(rule.then);
  thenPart.append(thenWord, action);
  thenWord.addEventListener('click', () => openRulePart(thenPart, thenWord, action));
  thenPart.addEventListener('focusout', event => {
    if (!thenPart.contains(event.relatedTarget as Node | null)) closeRulePart(thenPart, thenWord);
  });

  action.addEventListener('change', () => {
    rule.then = action.value as ActionKind;
    reachMemberIndex = memberIndex;
    reachAction = rule.then;
    reachWhen = rule.when;
    markActionElement(action, rule.then);
    setEffectMark(effect, rule.then);
    thenWord.textContent = actionLabel(rule.then);
    row.dataset.ruleSentence = ruleSentence(rule.when, rule.then);
    closeRulePart(thenPart, thenWord);
    const used = markPartUsed('action', rule.then);
    changed();
    if (used) renderParty();
  });

  const arrow = document.createElement('span');
  arrow.className = 'rule-arrow';
  arrow.textContent = t('builder.ruleArrow');
  sentence.append(whenPart, arrow, thenPart, effect);

  const deadMark = document.createElement('button');
  deadMark.type = 'button';
  deadMark.className = 'rule-dead-mark';
  deadMark.dataset.role = 'dead-mark';
  deadMark.textContent = t('builder.deadMark');
  deadMark.hidden = true;
  deadMark.addEventListener('click', event => {
    event.stopPropagation();
    const open = row.classList.toggle('dead-open');
    const reason = row.querySelector<HTMLElement>('.rule-dead-reason');
    if (reason) reason.hidden = !open;
  });

  const hits = document.createElement('span');
  hits.className = 'rule-hits';
  hits.dataset.role = 'hits';
  hits.dataset.member = String(memberIndex);
  hits.dataset.slot = String(slotIndex);

  const misses = document.createElement('span');
  misses.className = 'rule-miss';
  misses.dataset.member = String(memberIndex);
  misses.dataset.slot = String(slotIndex);
  misses.hidden = true;

  const counts = document.createElement('span');
  counts.className = 'rule-counts';
  counts.append(hits, misses);

  const deadReason = document.createElement('span');
  deadReason.className = 'rule-dead-reason';
  deadReason.dataset.role = 'dead-reason';
  deadReason.hidden = true;

  const deadBadge = document.createElement('span');
  deadBadge.className = 'rule-dead-badge';
  deadBadge.append(deadMark, deadReason);

  if (slotIndex > 0) {
    const fallthrough = document.createElement('span');
    fallthrough.className = 'rule-fallthrough';
    fallthrough.textContent = '↓';
    fallthrough.title = t('builder.fallthrough');
    row.append(fallthrough);
  }
  row.append(gripBox, number, sentence, counts, deadBadge);
  applyDeadMark(row, dead);
  applyHitMark(hits, memberIndex, slotIndex);
  applyMissMark(misses, memberIndex, slotIndex);
  const focusRow = (): void => {
    reachMemberIndex = memberIndex;
    reachAction = rule.then;
    reachWhen = rule.when;
    showRuleHelp(memberIndex, slotIndex);
    renderReach();
  };
  row.addEventListener('focusin', focusRow);
  row.addEventListener('click', focusRow);
  return row;
}

// A chip opens its picker in place and closes again once the picker loses focus.
function openRulePart(part: HTMLElement, word: HTMLButtonElement, select: HTMLSelectElement): void {
  part.classList.add('open');
  // Focus moves to the select before the word hides: hiding the focused word first drops the focus to nowhere, and the
  // part's focusout then reads that as a click outside and closes the part at once.
  select.focus();
  word.hidden = true;
  try {
    (select as HTMLSelectElement & { showPicker?: () => void }).showPicker?.();
  } catch {
    // A browser that cannot open the list at once still shows the picker for a second press.
  }
}

function closeRulePart(part: HTMLElement, word: HTMLButtonElement): void {
  if (!part.classList.contains('open')) return;
  part.classList.remove('open');
  word.hidden = false;
}

// The number steps a valued condition offers, keeping the value a saved rule carries even when the table lacks it.
function conditionSteps(steps: readonly number[], current: number | null): number[] {
  const values = [...steps];
  if (current !== null && !values.includes(current)) values.push(current);
  return values.sort((a, b) => a - b);
}

// A condition's key in the dropdown: the kind alone, or the kind with the number it carries folded in.
function conditionKey(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'enemyCountAtLeast':
      return `${condition.kind}:${condition.count}`;
    case 'enemyWeakTo':
      return `${condition.kind}:${condition.element}`;
    case 'allyHpBelow':
    case 'selfHpBelow':
      return `${condition.kind}:${condition.pct}`;
    default:
      return condition.kind;
  }
}

// The dropdown's choices: a condition that carries a number appears once per number, so one pick sets both.
function conditionChoices(current: GambitCondition, memberIndex: number): GambitCondition[] {
  const choices: GambitCondition[] = [];
  for (const kind of conditionKinds(memberIndex)) {
    switch (kind) {
      case 'enemyCountAtLeast':
        for (const count of conditionSteps(GAMBIT_TUNE.enemyCounts, current.kind === kind ? current.count : null))
          choices.push({ kind, count });
        break;
      case 'enemyWeakTo':
        for (const element of elementChoices(memberIndex)) choices.push({ kind, element });
        break;
      case 'allyHpBelow':
      case 'selfHpBelow':
        for (const pct of conditionSteps(VIEW_TUNE.hpPctSteps, current.kind === kind ? current.pct : null))
          choices.push({ kind, pct });
        break;
      default:
        choices.push(makeCondition(kind, current));
    }
  }
  return choices;
}

// The dropdown of conditions: each choice carries its own short explanation as the option title.
function fillConditionOptions(select: HTMLSelectElement, current: GambitCondition, memberIndex: number): void {
  for (const condition of conditionChoices(current, memberIndex)) {
    const item = option(conditionKey(condition), conditionLabel(condition));
    item.title = describeCondition(condition);
    select.append(item);
  }
  select.value = conditionKey(current);
}

// The words of a condition, with the value it carries folded in: "an ally at or below 25% HP", not a bare "n".
function conditionName(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'enemyCountAtLeast':
      return t('condition.enemyCountValue', { n: condition.count });
    case 'enemyWeakTo':
      return t('condition.enemyWeakToValue', { element: t(`element.${condition.element}`) });
    case 'allyHpBelow':
      return t('condition.allyHpBelowValue', { pct: condition.pct });
    case 'selfHpBelow':
      return t('condition.selfHpBelowValue', { pct: condition.pct });
    default:
      return t(`condition.${condition.kind}`);
  }
}

function conditionLabel(condition: GambitCondition): string {
  const fresh = isArenaMode() && arenaFresh(arena.fresh, 'condition', condition.kind);
  const name = conditionName(condition);
  return fresh ? `${name} ${t('builder.new')}` : name;
}

// A rule's first-line words, shared by the builder row and the roster's summary so both say the same thing.
function ruleSentence(when: GambitCondition, then: ActionKind): string {
  return `${conditionLabel(when)} ${t('builder.ruleArrow')} ${actionLabel(then)}`;
}

// The line under a row: the chosen pair read as "<whom> に <what>", then the two short explanations.
function updateRuleDesc(node: HTMLElement, rule: { when: GambitCondition; then: ActionKind }): void {
  node.textContent = t('builder.descLine', {
    when: conditionLabel(rule.when),
    then: actionLabel(rule.then),
    whenDesc: describeCondition(rule.when),
    thenDesc: describeAction(rule.then, currentOpponents().length || undefined),
  });
}

// A won skill stops being new once the player puts it in a rule. The page redraws the options after that.
function markPartUsed(kind: ArenaSkillKind, value: string): boolean {
  return isArenaMode() && markArenaUsed(arena.fresh, kind, value);
}

// A rule that can never be read turns blue-grey with a struck-through sentence and a mark. Pressing the mark shows the
// reason in place; the line above that stops it, or the line it repeats.
function applyDeadMark(row: HTMLElement, reason: DeadRuleReason | null): void {
  row.classList.toggle('dead', reason !== null);
  row.style.setProperty('--rule-dead-color', VIEW_TUNE.deadRuleColor);
  for (const word of row.querySelectorAll<HTMLElement>('.rule-word')) {
    word.classList.toggle('gl-chip-zero', reason !== null);
  }
  const mark = row.querySelector<HTMLElement>('.rule-dead-mark');
  const note = row.querySelector<HTMLElement>('.rule-dead-reason');
  if (mark) mark.hidden = reason === null;
  if (!reason) {
    row.classList.remove('dead-open');
    if (note) {
      note.hidden = true;
      note.textContent = '';
    }
    return;
  }
  if (!note) return;
  note.textContent = t(reason.kind === 'blockedByAlways' ? 'builder.deadBlocked' : 'builder.deadSame', {
    n: reason.line,
  });
  note.hidden = !row.classList.contains('dead-open');
}

// The count beside a row: the number of times it held in the last battle, or the average over a batch.
function applyHitMark(node: HTMLElement, memberIndex: number, slotIndex: number): void {
  const value = shownHits?.hits[memberIndex]?.[slotIndex] ?? null;
  node.classList.remove('zero');
  node.style.color = '';
  if (value === null || !shownHits) {
    node.textContent = '';
    return;
  }
  node.textContent = t(shownHits.average ? 'builder.hitsAvg' : 'builder.hits', {
    n: shownHits.average ? value.toFixed(1) : String(value),
  });
  if (value === 0) {
    node.classList.add('zero');
    node.style.color = VIEW_TUNE.zeroHitColor;
  }
}

// A held rule that found no target: shown beside the hit count, in its own line.
function applyMissMark(node: HTMLElement, memberIndex: number, slotIndex: number): void {
  const value = shownHits?.misses[memberIndex]?.[slotIndex] ?? null;
  node.hidden = value === null || value === 0;
  if (value === null || value === 0) {
    node.textContent = '';
    return;
  }
  node.style.color = VIEW_TUNE.missColor;
  node.textContent = t('builder.misses', { n: shownHits?.average ? value.toFixed(1) : String(value) });
}

// Re-read the rows after a rule or a setting changes: which can never be read, and the counts to clear.
function refreshRuleMarks(): void {
  const area = $('glParty');
  const party = activeParty();
  const rules = activeRules();
  for (let memberIndex = 0; memberIndex < party.length; memberIndex++) {
    const dead = deadRules(rules[memberIndex] ?? [], party[memberIndex].classKind);
    for (const row of area.querySelectorAll<HTMLElement>(`.rule[data-member="${memberIndex}"]`)) {
      const slotIndex = Number(row.dataset.slot);
      applyDeadMark(row, dead[slotIndex] ?? null);
    }
  }
  refreshRuleHelp();
  renderHits();
}

// The one explanation line under the rules column: it names the row the player is on and what the pair does.
let helpMember = -1;
let helpSlot = -1;

function showRuleHelp(memberIndex: number, slotIndex: number): void {
  const rule = activeRules()[memberIndex]?.[slotIndex];
  const help = $('glRuleHelp');
  if (!rule) {
    help.hidden = true;
    return;
  }
  helpMember = memberIndex;
  helpSlot = slotIndex;
  updateRuleDesc(help, rule);
  help.hidden = false;
}

function refreshRuleHelp(): void {
  if (helpMember < 0) return;
  const rule = activeRules()[helpMember]?.[helpSlot];
  if (rule) updateRuleDesc($('glRuleHelp'), rule);
}

function hideRuleHelp(): void {
  helpMember = -1;
  helpSlot = -1;
  const help = $('glRuleHelp');
  help.hidden = true;
  help.textContent = '';
}

function renderHits(): void {
  for (const node of $('glParty').querySelectorAll<HTMLElement>('.rule-hits')) {
    applyHitMark(node, Number(node.dataset.member), Number(node.dataset.slot));
  }
  for (const node of $('glParty').querySelectorAll<HTMLElement>('.rule-miss')) {
    applyMissMark(node, Number(node.dataset.member), Number(node.dataset.slot));
  }
}

type EffectMark = 'strong' | 'weak';

// The attributes of the opponents the builder shows: the arena's chosen match, the departure's chosen floor, or the
// one encounter.
function currentOpponents(): readonly EnemySpawn[] {
  if (isArenaMode()) return ARENA_MATCHES[arenaMatch]?.enemies ?? [];
  if (isDungeonMode()) {
    const floors = DUNGEONS[dungeonId()].floors;
    const encounter = floors[Math.max(0, Math.min(floors.length - 1, diveFloorView))];
    return encounter ? ENCOUNTERS[encounter].enemies : [];
  }
  if (isDiveMode()) return [];
  return ENCOUNTERS[data.encounter].enemies;
}

// Whether the attribute finds a weak opponent (◎), only opponents that shrug it off (△), or neither.
function actionEffect(element: Element | null): EffectMark | null {
  if (!element) return null;
  let strong = false;
  let weak = false;
  let neutral = false;
  for (const spawn of currentOpponents()) {
    const defender = ENEMIES[spawn.kind].element;
    if (!defender) {
      neutral = true;
      continue;
    }
    const match = elementMatchups(defender);
    if (match.strong.includes(element)) strong = true;
    else if (match.weak.includes(element)) weak = true;
    else neutral = true;
  }
  if (strong) return 'strong';
  if (weak && !neutral) return 'weak';
  return null;
}

function effectSymbol(mark: EffectMark | null): string {
  return mark === 'strong' ? '◎' : mark === 'weak' ? '△' : '';
}

function actionLabel(action: ActionKind): string {
  const mark = effectSymbol(actionEffect(elementOfAction(action)));
  const fresh = isArenaMode() && arenaFresh(arena.fresh, 'action', action);
  const name = t(`action.${action}`);
  const label = mark ? `${name} ${mark}` : name;
  return fresh ? `${label} ${t('builder.new')}` : label;
}

function setEffectMark(node: HTMLElement, action: ActionKind): void {
  const mark = actionEffect(elementOfAction(action));
  node.className = `rule-effect${mark ? ` ${mark}` : ''}`;
  node.textContent = effectSymbol(mark);
  node.hidden = mark === null;
}

function markActionElement(select: HTMLSelectElement, action: ActionKind): void {
  const element = elementOfAction(action);
  if (element) {
    select.dataset.element = element;
    select.style.color = elementColor(element);
  } else {
    delete select.dataset.element;
    select.style.removeProperty('color');
  }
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
  lastArenaMatch = arenaMatch;
  currentRun = startArenaBattle(arena, arenaMatch, seed);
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
    level: data.level,
    retreat: [data.retreat],
    partyGambits: data.rules,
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
  const dive = createGuildDive(arena, {
    dungeon: diveDungeon,
    seed,
    members: divePicks,
    seats: divePicks.map(id => divePickSeats[id] ?? 1),
    retreat: diveRetreat,
  });
  if (!dive) {
    openGuild();
    return;
  }
  currentGuildDive = dive;
  writeGuildProgress(arena);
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
  currentRun = startGuildDiveBattle(arena, dive);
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
  currentRun = createBattle({ encounter: data.encounter, seed, level: data.level, partyGambits: data.rules });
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
  const index = arenaMatch;
  const result = battleResult(run);
  const settle = finishArenaMatch(arena, index, run);
  publishHits();
  // Every match raises the mastery of who played, so the save takes the result even when the match is lost.
  writeGuildProgress(arena);
  if (settle.won) {
    const indexes = leagueMatchIndexes(selectedLeagueData());
    if (settle.advanced && indexes.includes(arena.cleared)) arenaMatch = arena.cleared;
    renderArena();
    renderParty();
  }
  showArenaResult(result, settle);
  showClearIfWon();
}

function showArenaResult(result: ReturnType<typeof battleResult>, settle: ReturnType<typeof finishArenaMatch>): void {
  const box = $('glResult');
  restoreFightActions();
  box.replaceChildren();
  revealExamples = [];
  const match = lastArenaMatch === null ? null : ARENA_MATCHES[lastArenaMatch];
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
  const title = document.createElement('span');
  title.className = 'arena-reveal-title';
  title.textContent = t('guild.conquest.title');
  head.append(title);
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
      const after = memberSlotsFor(guildParts(arena), unlock.member, unlock.rank);
      lines.push(unlockLine(name, t('guild.conquest.slots', { before: after - unlock.slots, after })));
    }
    if (unlock.statGain > 0) {
      gains.add(unlock.statGain);
      statGains.set(name, unlock.statGain);
    }
  }
  if (gains.size === 1 && statGains.size === arena.roster.length) {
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
  desc.textContent = memberMeta(member);
  item.append(name, desc);
  return item;
}

// The parts a first win added: what each one is, what it does, and a rule that shows how to use it.
function rewardReveal(parts: readonly ArenaPart[]): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  const title = document.createElement('span');
  title.className = 'arena-reveal-title';
  title.textContent = t('arena.reveal.title');
  head.append(title);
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
  const members = deployedMembers(arena);
  const memberIndex = members.findIndex(member => {
    const when = memberConditionFor(member, example.condition, { kind: 'nearestEnemy' });
    return (
      member.classKind === example.classKind &&
      memberRuleAllowed(parts, member, { when, then: example.action }, memberRank(arena, member.id))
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
  writeGuildProgress(arena);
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
  const record = finishGuildDiveFloor(arena, dive, run);
  writeGuildProgress(arena);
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
      run = startGuildDiveBattle(arena, dive);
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
    const record = finishGuildDiveFloor(arena, dive, run);
    showGuildBetween(record);
    if (record.retreat && record.retreat.held !== null) markRetreatHit(record.retreat.held);
    currentRun = null;
  }
  writeGuildProgress(arena);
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
  const result = guildDiveResult(arena, dive);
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

// The class emblems are drawn once per class and kept as data URLs, so a seat redraw does not redraw the canvas.
const EMBLEM_SIZE = 42;
const emblemImages = new Map<string, string>();

function emblemImage(classKind: string): string {
  const cached = emblemImages.get(classKind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(EMBLEM_SIZE * dpr));
  canvas.height = Math.max(1, Math.round(EMBLEM_SIZE * dpr));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawEmblem(
      ctx,
      emblemFor(classKind),
      EMBLEM_SIZE / 2,
      EMBLEM_SIZE / 2,
      EMBLEM_SIZE * 0.56,
      VIEW_TUNE.memberEmblemColor,
    );
  }
  const url = canvas.toDataURL();
  emblemImages.set(classKind, url);
  return url;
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
    const image = document.createElement('img');
    image.className = 'seat-emblem';
    image.src = faceUrl;
    image.alt = '';
    image.draggable = false;
    image.setAttribute('aria-hidden', 'true');
    emblem = image;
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
    const chip = document.createElement('span');
    chip.className = 'fight-chip gl-chip';
    chip.dataset.member = String(index);
    chip.dataset.slot = String(slot);
    chip.dataset.count = String(count);
    if (count === 0) chip.classList.add('gl-chip-zero');
    if (fightChipLit(index, slot)) chip.classList.add('gl-chip-run');
    // The chip keeps the row's number and action short; the whole sentence waits in its title.
    chip.title = ruleSentence(rule.when, rule.then);
    const words = document.createElement('span');
    words.className = 'fight-chip-text';
    words.textContent = `${slot + 1} ${actionLabel(rule.then)}`;
    const times = document.createElement('span');
    times.className = 'fight-chip-count';
    times.textContent = t('builder.hits', { n: String(count) });
    chip.append(words, times);
    chips.append(chip);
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

// One band of a member card: its short name, the numbers while it carries them, and the filled bar. HP, MP, spirit and
// the action gauge read the same way, so a band never asks the player to guess what it shows.
function seatBar(kind: 'hp' | 'mp' | 'spirit', label: string, value: number | null, max: number | null): HTMLElement {
  const row = document.createElement('div');
  row.className = 'seat-bar';
  row.dataset.bar = kind;
  const name = document.createElement('span');
  name.className = kind === 'hp' ? 'seat-bar-name fight-hp-label' : 'seat-bar-name';
  name.textContent = label;
  row.append(name);
  if (value !== null && max !== null) {
    const amount = document.createElement('span');
    amount.className = kind === 'hp' ? 'seat-bar-value fight-hp-value' : 'seat-bar-value';
    amount.textContent = `${value} / ${max}`;
    row.append(amount);
  }
  const bar = document.createElement('div');
  bar.className = kind === 'hp' ? 'bar gl-bar gl-bar-hp hp' : `bar gl-bar ${kind}`;
  const fill = document.createElement('span');
  fill.style.width = value !== null && max ? `${Math.max(0, Math.min(1, value / max)) * 100}%` : '100%';
  bar.append(fill);
  row.append(bar);
  return row;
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
  box.append(resultMatchName(t(`encounter.${data.encounter}`)));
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
    const run = startArenaBattle(arena, arenaMatch, (base + i) >>> 0);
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
      encounter: data.encounter,
      seed: (base + i) >>> 0,
      level: data.level,
      partyGambits: data.rules,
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
      level: data.level,
      retreat: [data.retreat],
      partyGambits: data.rules,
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
  const line = document.createElement('div');
  line.className = 'result-title gl-head';
  line.textContent = text;
  return line;
}

function textLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}
