// The page: build a gambit for each party member, then watch one battle at a fixed step or run a hundred. It reads
// the battle's state and never changes the battle's rules or values.
import { el, pct, t } from '@engine/core/index.ts';
import { CLASSES, PARTY } from '../data/classes.ts';
import { DUNGEONS, DUNGEON_IDS } from '../data/dungeons.ts';
import { ALLY_ELEMENTS, ELEMENTS, ELEMENT_BEATS } from '../data/elements.ts';
import { ENCOUNTERS, ENCOUNTER_IDS } from '../data/encounters.ts';
import { ENEMIES } from '../data/enemies.ts';
import { ARENA_MATCHES, type ArenaExample, type ArenaPart } from '../data/arena.ts';
import {
  LEAGUES,
  REWARD_PICK_COUNT,
  leagueMatchIndexes,
  matchGrantsReward,
  rewardPartByKey,
  type League,
} from '../data/leagues.ts';
import { BACK_SEATS, FRONT_SEATS, ROSTER, memberElements, seatRow, type GuildMember } from '../data/roster.ts';
import {
  ACTION_TARGET,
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
} from '../data/gambits.ts';
import { BATTLE_TUNE, CLASS_TUNE, GAMBIT_TUNE } from '../data/tune.ts';
import type { Element, EncounterId, EnemyKind, EnemySpawn, PartySlot, Row, Seat } from '../data/types.ts';
import { battleResult, createBattle, stepBattle, type BattleEvent, type BattleRun } from '../logic/battle.ts';
import { deadRules, type DeadRuleReason } from '../logic/gambit.ts';
import { createDive, diveResult, finishFloor, runDive, startDiveBattle, type DiveState } from '../logic/dive.ts';
import {
  arenaFresh,
  arenaMatchOpen,
  arenaMatchWon,
  chooseLeagueReward,
  deployedMembers,
  deployedSlots,
  finishArenaMatch,
  firstOpenMatch,
  guildParts,
  leagueConquered,
  leagueOpen,
  leagueProgress,
  markArenaUsed,
  memberActions,
  memberConditions,
  memberMasteryPoints,
  memberRank,
  memberRow,
  memberRuleAllowed,
  memberSeat,
  memberSlotsFor,
  normalizeFormation,
  partySeats,
  setMemberSeat,
  startArenaBattle,
  type ArenaParts,
  type ArenaSkillKind,
  type GuildProgress,
  type RewardOffer,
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
import { BattleField } from './field.ts';
import { describeAction, describeCondition } from './describe.ts';
import { VIEW_TUNE, type BattleBackdropId } from '../data/view.ts';
import { elementCycle, elementMatchups, elementOfAction } from '../logic/elements.ts';
import { masteryStatus } from '../logic/mastery.ts';
import { elementChip, elementColor, weaknessNotes } from './elementHints.ts';
import { emblemFor, drawEmblem } from './monsters.ts';
import { reachMark, type ReachActor, type ReachMark } from '../logic/reach.ts';

type Speed = number | 'instant';

const data: PageSave = loadPageSave();
// The page opens on the guild. A league opens the arena's builder, and the trial keeps the one battle and the dive.
type PageMode = 'guild' | 'league' | 'trial';
// The guild's three lists share the top tabs; a league or the trial opens the build screen, and the fight button opens
// the fight screen.
type Screen = 'build' | 'fight';
type GuildTab = 'leagues' | 'roster' | 'archive';
let pageMode: PageMode = 'guild';
let screen: Screen = 'build';
let guildTab: GuildTab = 'leagues';
let arena: GuildProgress = loadGuildProgress();
let selectedLeague: string = firstOpenLeague().id;
let arenaMatch = firstOpenMatch(arena.cleared, selectedLeague);
// The member whose rules the build screen shows, and the action whose reach the opponent row marks.
let selectedMemberIndex = 0;
let reachMemberIndex = 0;
let reachAction: ActionKind = 'attack';
let speed: Speed = 1;
let currentRun: BattleRun | null = null;
let currentDive: DiveState | null = null;
let timer: number | null = null;
let flashTimer: number | null = null;
let lastSeed: number | null = null;
let labels = new Map<string, string>();
// The rule each member last fired, kept beside its card until the next action replaces it. The field draws the number
// on the card; this map carries it across the seat redraw.
let lastRules = new Map<string, number | null>();
let field: BattleField | null = null;
let started = false;
// How often each rule held in the battle being fought, then in the last one shown. The counts are per party slot and
// rule index; a batch shows the average instead. A held rule with no target counts as a miss, apart from a hit.
interface BattleTally {
  hits: number[][];
  misses: number[][];
}
let hitTally: BattleTally | null = null;
let shownHits: (BattleTally & { average: boolean }) | null = null;
// The examples of the parts the last first win showed, in the order the reveal panel draws them.
let revealExamples: ArenaExample[] = [];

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
  fillDungeonOptions();
  fillEncounterOptions();
  fillLevelOptions();
  fillPresetOptions();
  renderElementChart();
  wireButtons();
  $<HTMLSelectElement>('glDungeon').value = data.dungeon;
  $<HTMLSelectElement>('glEncounter').value = data.encounter;
  $<HTMLSelectElement>('glLevel').value = String(data.level);
  renderLocation();
  renderRetreat();
  setSpeed(speed);
  updateAgain();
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
    renderEnemyList();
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
  $<HTMLButtonElement>('glAgain').addEventListener('click', () => startRun(false));
  $<HTMLButtonElement>('glRebuild').addEventListener('click', () => openBuild());
  $<HTMLButtonElement>('glBatch').addEventListener('click', runBatch);
  document.querySelectorAll<HTMLButtonElement>('#glBattle [data-speed]').forEach(button => {
    button.addEventListener('click', () => setSpeed(parseSpeed(button.dataset.speed)));
  });
  $('glArenaMatches').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-match]');
    if (!button) return;
    const index = Number(button.dataset.match);
    if (!arenaMatchOpen(arena.cleared, index)) return;
    arenaMatch = index;
    reachMemberIndex = selectedMemberIndex;
    reachAction = 'attack';
    renderArena();
    renderBuildTitle();
    renderParty();
    renderReach();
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
    openLeague(button.dataset.league ?? '');
  });
  $('glRoster').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-member]');
    if (!button) return;
    toggleDeploy(button.dataset.member ?? '');
  });
  $('glFormation').addEventListener('click', event => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-form-seat]');
    if (target) {
      moveFormationTo(Number(target.dataset.formSeat));
      return;
    }
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-member-index]');
    if (!card) return;
    selectMember(Number(card.dataset.memberIndex));
  });
  $<HTMLButtonElement>('glBackToGuild').addEventListener('click', openGuild);
  $<HTMLButtonElement>('glTrialSingle').addEventListener('click', () => startTrial('single'));
  $<HTMLButtonElement>('glTrialDive').addEventListener('click', () => startTrial('forest'));
  $<HTMLButtonElement>('glArenaReset').addEventListener('click', resetArena);
  $('glResult').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (handleRewardChoice(target)) return;
    if (target.closest('.arena-reveal-close')) {
      closeRewardReveal();
      return;
    }
    const build = target.closest<HTMLButtonElement>('[data-build-example]');
    if (build) applyArenaExample(Number(build.dataset.buildExample));
  });
  $('glPendingReward').addEventListener('click', event => {
    handleRewardChoice(event.target as HTMLElement);
  });
  // Reaching for the build panel puts the reveal away, so the new part does not cover the rows it goes into.
  $('glParty').addEventListener('pointerdown', closeRewardReveal);
  $('glParty').addEventListener('focusin', closeRewardReveal);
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
  if (isArenaMode()) writeGuildProgress(arena);
  else writePageSave(data);
  resetBattle();
  refreshRuleMarks();
  renderReach();
}

function resetBattle(): void {
  stopTimer();
  currentRun = null;
  currentDive = null;
  hitTally = null;
  shownHits = null;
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
}

function hide(box: HTMLElement): void {
  box.hidden = true;
  box.replaceChildren();
}

// Start counting the rules that hold in the battle about to run.
function beginHits(): void {
  hitTally = emptyTally();
  shownHits = null;
  renderHits();
}

function emptyTally(): BattleTally {
  const rows = activeRules().map(rules => rules.length);
  return {
    hits: rows.map(length => new Array<number>(length).fill(0)),
    misses: rows.map(length => new Array<number>(length).fill(0)),
  };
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

function dungeonId() {
  return data.dungeon === 'single' || data.dungeon === 'arena' ? 'forest' : data.dungeon;
}

// The first league not yet conquered, or the last one when every league is done.
function firstOpenLeague(): League {
  return LEAGUES.find(league => !leagueConquered(arena.cleared, league)) ?? LEAGUES[LEAGUES.length - 1]!;
}

function selectedLeagueData(): League {
  return LEAGUES.find(league => league.id === selectedLeague) ?? LEAGUES[0]!;
}

function openGuild(): void {
  pageMode = 'guild';
  screen = 'build';
  resetBattle();
  renderLocation();
}

function openLeague(leagueId: string): void {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (!league || !leagueOpen(arena.cleared, league)) return;
  selectedLeague = league.id;
  pageMode = 'league';
  screen = 'build';
  arenaMatch = firstOpenMatch(arena.cleared, league.id);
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

function selectMember(index: number): void {
  const count = activeParty().length;
  selectedMemberIndex = count === 0 ? 0 : Math.max(0, Math.min(count - 1, index));
  reachMemberIndex = selectedMemberIndex;
  reachAction = 'attack';
  hideRuleHelp();
  renderFormation();
  renderParty();
  renderReach();
}

function activeParts(): ArenaParts {
  return guildParts(arena);
}

function activeMember(index: number): GuildMember | null {
  return isArenaMode() ? (deployedMembers(arena)[index] ?? null) : null;
}

function activeParty(): readonly PartySlot[] {
  if (isArenaMode()) return deployedSlots(arena);
  return PARTY;
}

function memberSlotCount(index: number): number {
  const member = activeMember(index);
  return member ? memberSlotsFor(activeParts(), member, memberRank(arena, member.id)) : GAMBIT_TUNE.slots;
}

function activeRules(): GambitRule[][] {
  if (isArenaMode()) return deployedMembers(arena).map(member => arena.rules[member.id] ?? []);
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

function memberCondition(memberIndex: number, kind: ConditionKind, previous: GambitCondition): GambitCondition {
  const member = activeMember(memberIndex);
  return member ? memberConditionFor(member, kind, previous) : makeCondition(kind, previous);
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
  if (guild) {
    renderGuild();
    return;
  }
  $('glBuild').hidden = screen !== 'build';
  $('glBattle').hidden = screen !== 'fight';
  $('glScreenTitle').textContent =
    screen === 'build'
      ? t(isDiveMode() ? 'battle.diveTitle' : 'builder.title')
      : t(isArenaMode() ? 'battle.title' : isDiveMode() ? 'battle.diveTitle' : 'battle.trialTitle');
  if (screen === 'build') renderBuildScreen();
  else renderFightScreen();
}

function renderBuildScreen(): void {
  const arenaMode = isArenaMode();
  const dive = isDiveMode();
  clampSelection();
  $('glEncounterRow').hidden = dive || arenaMode;
  $('glEnemies').hidden = dive || arenaMode;
  $('glArenaEnemies').hidden = !arenaMode;
  $('glRetreat').hidden = !dive;
  $('glLevelRow').hidden = arenaMode;
  $('glPresetRow').hidden = arenaMode;
  $('glArena').hidden = !arenaMode;
  $('glDungeonRow').hidden = arenaMode;
  $('glDungeonFloors').hidden = !dive;
  if (arenaMode) renderArena();
  else if (dive) renderDungeonFloors();
  else renderEnemyList();
  renderBuildTitle();
  labelControls();
  renderFormation();
  renderParty();
  renderReach();
}

function renderFightScreen(): void {
  $('glBatch').hidden = isArenaMode();
  $('glAgain').hidden = false;
  $('glRebuild').hidden = false;
  renderFightTitle();
  labelControls();
  renderFightSeats();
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
  if (isDiveMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  return { line: t('battle.trialTitle'), title: t(`encounter.${data.encounter}`) };
}

// A league paints its own stage; the trial and the dive borrow the nearest one.
function battleBackdrop(): BattleBackdropId {
  if (isArenaMode()) {
    const id = selectedLeagueData().id;
    if (id === 'horde' || id === 'crypt' || id === 'deep') return id;
    return 'novice';
  }
  if (isDiveMode()) return 'horde';
  if (data.encounter === 'crypt') return 'crypt';
  if (data.encounter === 'sky' || data.encounter === 'pack' || data.encounter === 'gale') return 'horde';
  return 'novice';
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
  $('glFight').textContent = t(isArenaMode() ? 'arena.fight' : isDiveMode() ? 'battle.dive' : 'battle.fight');
  $('glBatch').textContent = t(isDiveMode() ? 'battle.diveBatch' : 'battle.batch');
}

function renderDungeonFloors(): void {
  const box = $('glDungeonFloors');
  box.replaceChildren();
  const dungeon = DUNGEONS[dungeonId()];
  dungeon.floors.forEach((encounter, index) => {
    const chip = document.createElement('span');
    chip.className = 'floor-chip';
    chip.textContent = t('dungeon.floor', { n: index + 1, name: t(`encounter.${encounter}`) });
    box.append(chip);
  });
}

function resetArena(): void {
  arena = resetGuildProgress();
  selectedLeague = firstOpenLeague().id;
  arenaMatch = firstOpenMatch(arena.cleared, selectedLeague);
  resetBattle();
  renderLocation();
}

function renderArena(): void {
  const league = selectedLeagueData();
  const indexes = leagueMatchIndexes(league);
  if (!indexes.includes(arenaMatch) || !arenaMatchOpen(arena.cleared, arenaMatch)) {
    arenaMatch = indexes.find(index => index <= arena.cleared) ?? indexes[0] ?? 0;
  }
  const progress = leagueProgress(arena, league);
  $('glArenaProgress').textContent = t('guild.leagueProgress', {
    league: t(`league.${league.id}`),
    won: progress.won,
    total: progress.total,
  });
  renderArenaMatches();
  renderArenaEnemies();
  renderArenaReward();
}

function renderArenaMatches(): void {
  const box = $('glArenaMatches');
  box.replaceChildren();
  const indexes = leagueMatchIndexes(selectedLeagueData());
  indexes.forEach((index, position) => {
    const match = ARENA_MATCHES[index];
    if (!match) return;
    const won = arenaMatchWon(arena.cleared, index);
    const open = arenaMatchOpen(arena.cleared, index);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'arena-match';
    button.dataset.match = String(index);
    button.disabled = !open;
    if (index === arenaMatch) button.classList.add('selected');
    if (won) button.classList.add('won');
    if (!open) button.classList.add('locked');
    const number = document.createElement('span');
    number.className = 'arena-match-num';
    number.textContent = String(position + 1);
    const name = document.createElement('span');
    name.className = 'arena-match-name';
    name.textContent = t(`arena.match.${match.id}`);
    const mark = document.createElement('span');
    mark.className = 'arena-match-mark';
    mark.textContent = won ? t('arena.won') : open ? '' : t('arena.locked');
    button.append(number, name, mark);
    box.append(button);
  });
}

function renderArenaEnemies(): void {
  const box = $('glArenaEnemies');
  box.replaceChildren();
  const match = ARENA_MATCHES[arenaMatch];
  if (!match) return;
  for (const row of ['front', 'back'] as const) {
    const line = document.createElement('div');
    line.className = `arena-row arena-row-${row}`;
    const label = document.createElement('span');
    label.className = 'arena-row-label';
    label.textContent = t(`row.${row}`);
    line.append(label);
    const groups = enemyGroups(match.enemies, row);
    for (const [kind, count] of groups) line.append(enemyCard(kind, count, opponentReach(kind, row)));
    if (groups.size === 0) {
      const empty = document.createElement('span');
      empty.className = 'arena-row-empty';
      empty.textContent = t('arena.none');
      line.append(empty);
    }
    box.append(line);
  }
}

function enemyGroups(enemies: readonly EnemySpawn[], row: 'front' | 'back'): Map<EnemyKind, number> {
  const groups = new Map<EnemyKind, number>();
  for (const spawn of enemies) {
    if (spawn.row !== row) continue;
    groups.set(spawn.kind, (groups.get(spawn.kind) ?? 0) + 1);
  }
  return groups;
}

function enemyCard(kind: EnemyKind, count: number, reach: ReachMark | null = null): HTMLElement {
  const card = document.createElement('span');
  card.className = 'arena-enemy';
  if (reach) {
    const cardClass = reach === 'reach' ? 'in-reach' : reach === 'out' ? 'out-reach' : 'air-reach';
    card.classList.add(cardClass);
    card.style.borderColor = reach === 'reach' ? VIEW_TUNE.reachColor : VIEW_TUNE.outReachColor;
    if (reach === 'out') card.style.opacity = String(VIEW_TUNE.outReachOpacity);
    const mark = document.createElement('span');
    mark.className = `reach-mark ${reach}`;
    mark.textContent = t(`builder.reach.${reach}`);
    mark.style.color = reach === 'air' ? VIEW_TUNE.airReachColor : '';
    card.append(mark);
  }
  const name = document.createElement('span');
  name.className = 'arena-enemy-name';
  name.textContent = t('builder.enemyCount', { name: t(`enemy.${kind}`), n: count });
  card.append(name);
  const element = ENEMIES[kind].element;
  if (element) card.append(elementChip(element, 'enemy-element'), ...weaknessNotes(element));
  for (const trait of ENEMIES[kind].traits) {
    const chip = document.createElement('span');
    chip.className = 'trait';
    chip.textContent = t(`trait.${trait}`);
    chip.title = t(`trait.desc.${trait}`);
    card.append(chip);
  }
  return card;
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

function opponentReach(kind: EnemyKind, row: Row): ReachMark | null {
  const actor = memberReachActor(reachMemberIndex);
  if (!actor) return null;
  return reachMark(actor, enemyReachActor(kind, row), reachAction);
}

// The chosen action's reach only means something for an enemy; a self or ally action falls back to the normal attack.
function reachActionFor(action: ActionKind): ActionKind {
  return ACTION_TARGET[action] === 'enemy' ? action : 'attack';
}

function renderReach(): void {
  if (isGuildMode() || screen !== 'build') return;
  reachAction = reachActionFor(reachAction);
  if (isArenaMode()) renderArenaEnemies();
  else if (!isDiveMode()) renderEnemyList();
  updateFormationSelection();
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
    return `${t(`condition.${part.condition}`)}: ${describeCondition(condition)}`;
  }
  if (part.kind === 'action')
    return `${t(`action.${part.action}`)}: ${describeAction(part.action, currentOpponents().length || undefined)}`;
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
  $('glDeployed').textContent = t('guild.deployedCount', { n: arena.party.length, max: partySeats(arena.cleared) });
  renderLeagues();
  renderPendingReward();
  renderRoster();
  renderArchive();
}

function renderGuildTabs(): void {
  document.querySelectorAll<HTMLButtonElement>('#glGuildTabs [data-guild-tab]').forEach(button => {
    button.classList.toggle('active', button.dataset.guildTab === guildTab);
  });
  document.querySelectorAll<HTMLElement>('#glGuild [data-guild-panel]').forEach(panel => {
    panel.hidden = panel.dataset.guildPanel !== guildTab;
  });
}

// A conquest the player closed before choosing waits here until it is taken.
function renderPendingReward(): void {
  const box = $('glPendingReward');
  box.replaceChildren();
  const offer = arena.offer;
  if (!offer) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.append(rewardChoiceSection(offer, t('guild.pending.title'), false));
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
    button.className = 'league';
    button.dataset.league = league.id;
    button.disabled = !open;
    if (conquered) button.classList.add('conquered');
    if (!open) button.classList.add('locked');
    if (league.id === selectedLeague) button.classList.add('selected');
    const name = document.createElement('span');
    name.className = 'league-name';
    name.textContent = t(`league.${league.id}`);
    const theme = document.createElement('span');
    theme.className = 'league-theme';
    theme.textContent = t(`league.${league.id}.theme`);
    const meta = document.createElement('span');
    meta.className = 'league-meta';
    meta.textContent = t('guild.leagueMatches', { won: progress.won, total: progress.total });
    const mark = document.createElement('span');
    mark.className = 'league-mark';
    mark.textContent = conquered ? t('guild.conquered') : open ? t('guild.open') : t('guild.locked');
    button.append(name, theme, meta, mark);
    box.append(button);
  }
}

function memberName(index: number): string {
  const member = activeMember(index);
  if (member) return t(`member.${member.id}`);
  const slot = activeParty()[index];
  return slot ? t('builder.member', { className: t(`class.${slot.classKind}`), n: memberNumber(index) }) : '';
}

function memberMeta(member: GuildMember, row: Row = member.row): string {
  const rank = memberRank(arena, member.id);
  return [
    t(`class.${member.classKind}`),
    t(`row.${row}`),
    t(`temperament.${member.temperament}`),
    t('guild.slotCount', { n: memberSlotsFor(guildParts(arena), member, rank) }),
  ].join(t('guild.metaSep'));
}

// The member's mastery rank and the points the next rank needs. At the league cap the line says so instead.
function memberMasteryLine(member: GuildMember): string {
  const status = masteryStatus(member, memberMasteryPoints(arena, member.id), arena.conquered.length);
  if (status.next === null) return t('guild.masteryCap', { rank: status.rank });
  return t('guild.masteryNext', { rank: status.rank, points: status.points, next: status.next });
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

// The members who go out, drawn on the six seats: 1-3 in the front row and 4-6 in the back. A card picks its member for
// the rules column; pressing a seat number or an empty seat moves the chosen member there, swapping with any occupant.
// The trial keeps the fixed party, so its cards carry no move.
function renderFormation(): void {
  const box = $('glFormation');
  box.replaceChildren();
  if (!isArenaMode()) {
    renderTrialFormation(box);
    return;
  }
  const members = deployedMembers(arena);
  const indexes = new Map(members.map((member, index) => [member.id, index]));
  for (const row of ['front', 'back'] as const) {
    const line = document.createElement('div');
    line.className = `formation-row formation-row-${row}`;
    const label = document.createElement('span');
    label.className = 'formation-row-label';
    label.textContent = t(`row.${row}`);
    const grid = document.createElement('div');
    grid.className = 'formation-seats';
    for (const seat of row === 'front' ? FRONT_SEATS : BACK_SEATS) {
      const id = members.find(member => memberSeat(arena, member.id) === seat)?.id ?? null;
      const member = id ? (members.find(item => item.id === id) ?? null) : null;
      grid.append(formationSeat(seat, member, member ? (indexes.get(member.id) ?? 0) : -1, true));
    }
    line.append(label, grid);
    box.append(line);
  }
}

function renderTrialFormation(box: HTMLElement): void {
  const party = activeParty();
  for (const row of ['front', 'back'] as const) {
    const line = document.createElement('div');
    line.className = `formation-row formation-row-${row}`;
    const label = document.createElement('span');
    label.className = 'formation-row-label';
    label.textContent = t(`row.${row}`);
    const grid = document.createElement('div');
    grid.className = 'formation-seats';
    for (const seat of row === 'front' ? FRONT_SEATS : BACK_SEATS) {
      const index = party.findIndex((slot, at) => (slot.seat ?? at + 1) === seat);
      grid.append(formationSeat(seat, index >= 0 ? party[index]! : null, index, false));
    }
    line.append(label, grid);
    box.append(line);
  }
}

function formationSeat(
  seat: number,
  unit: GuildMember | PartySlot | null,
  index: number,
  movable: boolean,
): HTMLElement {
  const cell = document.createElement('div');
  cell.className = 'formation-seat';
  cell.dataset.seat = String(seat);
  const number = document.createElement('button');
  number.type = 'button';
  number.className = 'formation-seat-number';
  number.textContent = String(seat);
  if (movable) {
    number.dataset.formSeat = String(seat);
    number.title = t('guild.formation.moveHere');
  } else {
    number.disabled = true;
  }
  cell.append(number);
  if (!unit) {
    const empty = document.createElement('button');
    empty.type = 'button';
    empty.className = 'formation-seat-empty';
    empty.textContent = t('guild.formation.empty');
    if (movable) {
      empty.dataset.formSeat = String(seat);
      empty.title = t('guild.formation.moveHere');
    } else {
      empty.disabled = true;
    }
    cell.append(empty);
    return cell;
  }
  cell.append(formationMember(unit, index));
  return cell;
}

function formationMember(unit: GuildMember | PartySlot, index: number): HTMLElement {
  const item = document.createElement('div');
  item.className = 'formation-member';
  if ('id' in unit) item.dataset.member = unit.id;
  item.dataset.memberIndex = String(index);
  item.title = t('builder.selectHint');
  if (index === selectedMemberIndex) item.classList.add('selected');
  const name = document.createElement('span');
  name.className = 'formation-member-name';
  name.textContent = 'id' in unit ? t(`member.${unit.id}`) : memberName(index);
  const className = document.createElement('span');
  className.className = 'formation-member-class';
  className.textContent = t(`class.${unit.classKind}`);
  item.append(name, className);
  if ('id' in unit) {
    const mastery = document.createElement('span');
    mastery.className = 'formation-mastery';
    mastery.textContent = memberMasteryLine(unit);
    item.append(mastery);
    const elements = memberElementChips(unit, 'formation-elements');
    if (elements) item.append(elements);
    if (memberHitsWeakness(unit)) {
      const weakness = document.createElement('span');
      weakness.className = 'formation-weakness';
      weakness.textContent = t('guild.formation.weakness');
      item.append(weakness);
    }
  }
  const row = seatRow(memberSeatFor(unit, index));
  const note = document.createElement('div');
  note.className = 'formation-note';
  if (unit.classKind === 'swordsman' && row === 'back') note.textContent = t('guild.formation.noReach');
  else if (unit.classKind === 'archer' && row === 'front') note.textContent = t('guild.formation.frontPenalty');
  if (note.textContent) item.append(note);
  return item;
}

// A trial slot carries no guild id, so its seat comes from its place in the fixed party.
function memberSeatFor(unit: GuildMember | PartySlot, index: number): number {
  if ('id' in unit) return memberSeat(arena, unit.id);
  return unit.seat ?? index + 1;
}

function updateFormationSelection(): void {
  document.querySelectorAll<HTMLElement>('#glFormation [data-member-index]').forEach(card => {
    card.classList.toggle('selected', Number(card.dataset.memberIndex) === selectedMemberIndex);
  });
}

function renderRoster(): void {
  const box = $('glRoster');
  box.replaceChildren();
  for (const id of arena.roster) {
    const member = ROSTER[id];
    if (!member) continue;
    const deployed = arena.party.includes(id);
    const item = document.createElement('div');
    item.className = 'roster-member';
    item.dataset.rosterMember = id;
    if (deployed) item.classList.add('deployed');
    const head = document.createElement('div');
    head.className = 'roster-head';
    const name = document.createElement('span');
    name.className = 'roster-name';
    name.textContent = t(`member.${id}`);
    const mark = document.createElement('span');
    mark.className = 'roster-mark';
    mark.textContent = deployed ? t('guild.deployed') : '';
    head.append(name, mark);
    const meta = document.createElement('div');
    meta.className = 'roster-meta';
    meta.textContent = memberMeta(member, deployed ? memberRow(arena, id) : member.row);
    const mastery = document.createElement('div');
    mastery.className = 'roster-mastery';
    mastery.textContent = memberMasteryLine(member);
    const elements = memberElementChips(member, 'roster-elements');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'roster-toggle';
    button.dataset.member = id;
    button.textContent = deployed ? t('guild.undeploy') : t('guild.deploy');
    button.disabled = !deployed && arena.party.length >= partySeats(arena.cleared);
    item.append(head, meta, mastery);
    if (elements) item.append(elements);
    item.append(button);
    box.append(item);
  }
}

function renderArchive(): void {
  const box = $('glArchive');
  box.replaceChildren();
  const parts = guildParts(arena);
  for (const condition of parts.conditions) {
    box.append(
      archiveItem(
        t('arena.partKind.condition'),
        t(`condition.${condition}`),
        describeCondition(makeCondition(condition, { kind: 'nearestEnemy' })),
        arenaFresh(arena.fresh, 'condition', condition),
      ),
    );
  }
  for (const action of parts.actions) {
    box.append(
      archiveItem(
        t('arena.partKind.action'),
        t(`action.${action}`),
        describeAction(action, currentOpponents().length || undefined),
        arenaFresh(arena.fresh, 'action', action),
      ),
    );
  }
  box.append(archiveItem(t('arena.partKind.slots'), t('guild.archive.slot', { n: parts.slots }), '', false));
}

function archiveItem(kind: string, name: string, desc: string, fresh: boolean): HTMLElement {
  const item = document.createElement('div');
  item.className = 'archive-item';
  const head = document.createElement('div');
  head.className = 'archive-head';
  const kindNode = document.createElement('span');
  kindNode.className = 'archive-kind';
  kindNode.textContent = kind;
  const nameNode = document.createElement('span');
  nameNode.className = 'archive-name';
  nameNode.textContent = name;
  head.append(kindNode, nameNode);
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

// Put a member in or out of the party. The guild keeps at most four out at a time and always one; a new member joins
// at the end of its class's row, and the front row is pulled back into its bounds.
function toggleDeploy(id: string): void {
  if (!arena.roster.includes(id)) return;
  const at = arena.party.indexOf(id);
  if (at >= 0) {
    if (arena.party.length <= 1) return;
    arena.party.splice(at, 1);
  } else {
    if (arena.party.length >= partySeats(arena.cleared)) return;
    arena.party.push(id);
  }
  normalizeFormation(arena);
  writeGuildProgress(arena);
  clampSelection();
  renderGuild();
}

// Move the chosen member to a seat: an empty seat takes it, an occupied seat swaps the two. The selection follows the
// member to its new place.
function moveFormationTo(seat: number): void {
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
  renderFormation();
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
  box.append(head, row);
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

function renderEnemyList(): void {
  const box = $('glEnemies');
  box.replaceChildren();
  const spawns = ENCOUNTERS[data.encounter].enemies;
  for (const row of ['front', 'back'] as const) {
    const line = document.createElement('div');
    line.className = `arena-row arena-row-${row}`;
    const label = document.createElement('span');
    label.className = 'arena-row-label';
    label.textContent = t(`row.${row}`);
    line.append(label);
    const groups = enemyGroups(spawns, row);
    for (const [kind, count] of groups) line.append(enemyCard(kind, count, opponentReach(kind, row)));
    if (groups.size === 0) {
      const empty = document.createElement('span');
      empty.className = 'arena-row-empty';
      empty.textContent = t('arena.none');
      line.append(empty);
    }
    box.append(line);
  }
}

function renderParty(): void {
  const box = $('glParty');
  box.replaceChildren();
  clampSelection();
  activeParty().forEach((slot, index) => {
    const section = renderMember(slot, index);
    section.hidden = index !== selectedMemberIndex;
    box.append(section);
  });
}

function memberNumber(index: number): number {
  const party = activeParty();
  let number = 0;
  for (let i = 0; i <= index; i++) if (party[i]?.classKind === party[index]?.classKind) number++;
  return number;
}

function renderMember(slot: PartySlot, memberIndex: number): HTMLElement {
  const section = document.createElement('section');
  section.className = 'member';
  section.dataset.member = String(memberIndex);
  const head = document.createElement('div');
  head.className = 'member-head';
  const title = document.createElement('span');
  title.className = 'member-name';
  title.textContent = memberName(memberIndex);
  const meta = document.createElement('span');
  meta.className = 'member-meta';
  const member = activeMember(memberIndex);
  meta.textContent = member ? memberMeta(member, memberRow(arena, member.id)) : t(`row.${slot.row}`);
  head.append(title, meta);
  section.append(head);
  const dead = deadRules(activeRules()[memberIndex] ?? [], slot.classKind);
  for (let slotIndex = 0; slotIndex < memberSlotCount(memberIndex); slotIndex++) {
    section.append(renderRuleRow(memberIndex, slotIndex, dead[slotIndex] ?? null));
  }
  return section;
}

function renderRuleRow(memberIndex: number, slotIndex: number, dead: DeadRuleReason | null): HTMLElement {
  const rule = activeRules()[memberIndex][slotIndex];
  const row = document.createElement('div');
  row.className = 'rule';
  row.dataset.member = String(memberIndex);
  row.dataset.slot = String(slotIndex);

  const number = document.createElement('span');
  number.className = 'rule-num';
  number.textContent = String(slotIndex + 1);

  const when = document.createElement('select');
  when.className = 'rule-when';
  when.dataset.member = String(memberIndex);
  when.dataset.slot = String(slotIndex);
  when.dataset.role = 'when';
  fillConditionOptions(when, rule.when, memberIndex);
  when.value = rule.when.kind;
  when.addEventListener('change', () => {
    rule.when = memberCondition(memberIndex, when.value as ConditionKind, rule.when);
    // A condition picks a kind of character; an action that does not fit it is replaced by the first that does.
    const allowed = actionsFor(memberIndex, rule.when);
    if (!allowed.includes(rule.then) && allowed.length) rule.then = allowed[0];
    markPartUsed('condition', rule.when.kind);
    changed();
    renderParty();
  });

  const valueSelect = document.createElement('select');
  valueSelect.className = 'rule-value';
  valueSelect.dataset.role = 'value';
  valueSelect.dataset.member = String(memberIndex);
  valueSelect.dataset.slot = String(slotIndex);
  fillValueOptions(valueSelect, rule.when, memberIndex);
  valueSelect.addEventListener('change', () => {
    if (rule.when.kind === 'enemyWeakTo') {
      rule.when = { kind: rule.when.kind, element: valueSelect.value as Element };
    } else if (rule.when.kind === 'allyHpBelow' || rule.when.kind === 'selfHpBelow') {
      rule.when = { kind: rule.when.kind, pct: Number(valueSelect.value) };
    } else {
      return;
    }
    refreshConditionTitles(when, rule.when, memberIndex);
    changed();
  });

  const action = document.createElement('select');
  action.className = 'rule-then';
  action.dataset.member = String(memberIndex);
  action.dataset.slot = String(slotIndex);
  action.dataset.role = 'then';
  const actionOptions = actionsFor(memberIndex, rule.when);
  if (!actionOptions.includes(rule.then) && actionOptions.length) rule.then = actionOptions[0];
  for (const kind of actionOptions) {
    const item = option(kind, actionLabel(kind));
    item.title = describeAction(kind, currentOpponents().length || undefined);
    action.append(item);
  }
  action.value = rule.then;
  markActionElement(action, rule.then);
  const effect = document.createElement('span');
  setEffectMark(effect, rule.then);
  action.addEventListener('change', () => {
    rule.then = action.value as ActionKind;
    reachMemberIndex = memberIndex;
    reachAction = rule.then;
    markActionElement(action, rule.then);
    setEffectMark(effect, rule.then);
    const used = markPartUsed('action', rule.then);
    changed();
    if (used) renderParty();
  });

  const thenWrap = document.createElement('div');
  thenWrap.className = 'rule-then-wrap';
  thenWrap.append(action, effect);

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

  const deadNote = document.createElement('span');
  deadNote.className = 'rule-dead-note';

  row.append(number, when, valueSelect, thenWrap, counts, deadNote);
  applyDeadMark(row, dead);
  applyHitMark(hits, memberIndex, slotIndex);
  applyMissMark(misses, memberIndex, slotIndex);
  const focusRow = (): void => {
    reachMemberIndex = memberIndex;
    reachAction = rule.then;
    showRuleHelp(memberIndex, slotIndex);
    renderReach();
  };
  row.addEventListener('focusin', focusRow);
  row.addEventListener('click', focusRow);
  return row;
}

// The dropdown of conditions: each choice carries its own short explanation as the option title.
function fillConditionOptions(select: HTMLSelectElement, current: GambitCondition, memberIndex: number): void {
  for (const kind of conditionKinds(memberIndex)) {
    const item = option(kind, conditionLabel(kind));
    item.title = describeCondition(memberCondition(memberIndex, kind, current));
    select.append(item);
  }
}

function refreshConditionTitles(select: HTMLSelectElement, current: GambitCondition, memberIndex: number): void {
  for (const item of select.options) {
    const kind = item.value as ConditionKind;
    item.textContent = conditionLabel(kind);
    item.title = describeCondition(memberCondition(memberIndex, kind, current));
  }
}

function conditionLabel(kind: ConditionKind): string {
  const fresh = isArenaMode() && arenaFresh(arena.fresh, 'condition', kind);
  const name = t(`condition.${kind}`);
  return fresh ? `${name} ${t('builder.new')}` : name;
}

// The line under a row: the chosen pair read as "<whom> に <what>", then the two short explanations.
function updateRuleDesc(node: HTMLElement, rule: { when: GambitCondition; then: ActionKind }): void {
  node.textContent = t('builder.descLine', {
    when: conditionLabel(rule.when.kind),
    then: actionLabel(rule.then),
    whenDesc: describeCondition(rule.when),
    thenDesc: describeAction(rule.then, currentOpponents().length || undefined),
  });
}

// A won skill stops being new once the player puts it in a rule. The page redraws the options after that.
function markPartUsed(kind: ArenaSkillKind, value: string): boolean {
  return isArenaMode() && markArenaUsed(arena.fresh, kind, value);
}

// A rule that can never be read is faint, with a note naming the line that stops it.
function applyDeadMark(row: HTMLElement, reason: DeadRuleReason | null): void {
  row.classList.toggle('dead', reason !== null);
  row.style.opacity = reason ? String(VIEW_TUNE.deadRuleOpacity) : '';
  const note = row.querySelector<HTMLElement>('.rule-dead-note');
  if (!note) return;
  note.hidden = reason === null;
  if (!reason) {
    note.textContent = '';
    return;
  }
  note.textContent = t(reason.kind === 'blockedByAlways' ? 'builder.deadBlocked' : 'builder.deadSame', {
    n: reason.line,
  });
  note.style.color = VIEW_TUNE.deadRuleColor;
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

// The attributes of the opponents the builder shows: the arena's chosen match or the one encounter.
function currentOpponents(): readonly EnemySpawn[] {
  if (isArenaMode()) return ARENA_MATCHES[arenaMatch]?.enemies ?? [];
  if (!isDiveMode()) return ENCOUNTERS[data.encounter].enemies;
  return [];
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

type PctCondition = Extract<GambitCondition, { kind: 'allyHpBelow' | 'selfHpBelow' }>;

function isPctCondition(condition: GambitCondition): condition is PctCondition {
  return condition.kind === 'allyHpBelow' || condition.kind === 'selfHpBelow';
}

// The one value a condition can carry: a HP share, an element, or nothing.
function fillValueOptions(select: HTMLSelectElement, condition: GambitCondition, memberIndex: number): void {
  select.replaceChildren();
  if (condition.kind === 'enemyWeakTo') {
    for (const element of elementChoices(memberIndex)) select.append(option(element, t(`element.${element}`)));
    select.value = condition.element;
    select.hidden = false;
    return;
  }
  if (isPctCondition(condition)) {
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
  document.querySelectorAll<HTMLButtonElement>('#glBattle [data-speed]').forEach(button => {
    button.classList.toggle('active', button.dataset.speed === speedKey(next));
  });
  if (next !== 'instant') return;
  if (currentDive && !currentDive.end) finishDive();
  else if (currentRun && !currentRun.done) finishRun();
}

function randomSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
}

function startRun(newSeed: boolean): void {
  if (isArenaMode()) startArenaRun(newSeed);
  else if (isDiveMode()) startDive(newSeed);
  else startBattle(newSeed);
}

function startArenaRun(newSeed: boolean): void {
  stopTimer();
  currentDive = null;
  beginHits();
  if (newSeed || lastSeed === null) lastSeed = randomSeed();
  const seed = lastSeed;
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
  if (newSeed || lastSeed === null) lastSeed = randomSeed();
  const seed = lastSeed;
  currentDive = createDive({
    dungeon: dungeonId(),
    seed,
    level: data.level,
    retreat: data.retreat,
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
  currentRun = startDiveBattle(dive);
  renderStage(currentRun);
  renderDiveStatus();
  if (speed === 'instant') finishDive();
  else scheduleTick();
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
  if (newSeed || lastSeed === null) lastSeed = randomSeed();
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
}

function showArenaResult(result: ReturnType<typeof battleResult>, settle: ReturnType<typeof finishArenaMatch>): void {
  const box = $('glResult');
  box.replaceChildren();
  revealExamples = [];
  // A conquest shows the member it brought, any seat it opened and the parts to choose from, in the same frame as
  // the new parts.
  if (settle.recruited.length || settle.rewardOffer || settle.autoRewards.length || settle.alwaysRewards.length) {
    box.append(conquestReveal(settle.recruited, settle.rewardOffer, settle.autoRewards, settle.alwaysRewards));
  }
  // A first win shows the parts it added above the result, each with one way to use it.
  if (settle.rewards.length) {
    revealExamples = settle.rewards.map(part => part.example);
    box.append(rewardReveal(settle.rewards));
  }
  // A rank the win reached shows the skills the members learned, in the same reward frame.
  if (settle.won && settle.masteryUnlocks.length > 0) {
    box.append(masteryReveal(settle.masteryUnlocks));
  }
  box.append(titleLine(t('arena.resultTitle')));
  box.append(textLine(t('result.outcome', { outcome: t(`outcome.${result.outcome}`) })));
  box.append(textLine(t('result.time', { sec: result.sec.toFixed(1) })));
  box.append(textLine(t('result.hp', { ally: pct(result.allyHpRatio), enemy: pct(result.enemyHpRatio) })));
  for (const league of settle.conquered) {
    box.append(textLine(t('guild.conqueredLine', { league: t(`league.${league.id}`) })));
  }
  if (settle.rewards.length) {
    box.append(textLine(t('arena.rewardWon', { parts: settle.rewards.map(arenaPartLabel).join(t('list.sep')) })));
  } else if (settle.won) {
    box.append(textLine(t('arena.replayWon')));
  } else {
    box.append(textLine(t('arena.loseHint')));
  }
  box.hidden = false;
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

// The conquest frame: the member who joins, the candidates, and the take button. A choice that was already auto
// granted (fewer than three candidates) is named instead of offered.
function conquestReveal(
  members: readonly GuildMember[],
  offer: RewardOffer | null,
  autoRewards: readonly string[],
  alwaysRewards: readonly ArenaPart[],
): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  const title = document.createElement('span');
  title.className = 'arena-reveal-title';
  title.textContent = t('guild.conquest.title');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'arena-reveal-close';
  close.textContent = t('arena.reveal.close');
  head.append(title, close);
  box.append(head);
  for (const member of members) box.append(memberRevealItem(member));
  const seats = alwaysRewards.reduce((sum, part) => (part.kind === 'seats' ? sum + part.seats : sum), 0);
  if (seats > 0) box.append(textLine(t('guild.conquest.seats', { n: seats })));
  if (offer) {
    box.append(textLine(t('guild.conquest.choose', { n: REWARD_PICK_COUNT })));
    appendRewardChoices(box, offer);
  } else if (autoRewards.length) {
    box.append(textLine(t('guild.conquest.auto', { parts: autoRewards.map(rewardKeyLabel).join(t('list.sep')) })));
  }
  return box;
}

function memberRevealItem(member: GuildMember): HTMLElement {
  const item = document.createElement('div');
  item.className = 'arena-reveal-part';
  const name = document.createElement('div');
  name.className = 'arena-reveal-name';
  name.textContent = t(`member.${member.id}`);
  const desc = document.createElement('div');
  desc.className = 'arena-reveal-desc';
  desc.textContent = memberMeta(member);
  item.append(name, desc);
  return item;
}

function rewardChoiceSection(offer: RewardOffer, title: string, closable: boolean): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  const label = document.createElement('span');
  label.className = 'arena-reveal-title';
  label.textContent = title;
  head.append(label);
  if (closable) {
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'arena-reveal-close';
    close.textContent = t('arena.reveal.close');
    head.append(close);
  }
  box.append(head);
  box.append(textLine(t('guild.conquest.choose', { n: REWARD_PICK_COUNT })));
  appendRewardChoices(box, offer);
  return box;
}

function appendRewardChoices(box: HTMLElement, offer: RewardOffer): void {
  const selected = new Set<string>();
  const need = Math.min(REWARD_PICK_COUNT, offer.keys.length);
  const take = document.createElement('button');
  take.type = 'button';
  take.className = 'arena-reveal-take';
  take.dataset.rewardTake = '1';
  take.textContent = t('guild.conquest.take');
  const refresh = (): void => {
    for (const button of box.querySelectorAll<HTMLButtonElement>('[data-reward-key]')) {
      const key = button.dataset.rewardKey ?? '';
      const picked = selected.has(key);
      button.classList.toggle('picked', picked);
      button.textContent = picked ? t('guild.conquest.picked') : t('guild.conquest.pick');
    }
    take.disabled = selected.size !== need;
  };
  for (const key of offer.keys) {
    const part = rewardPartByKey(key);
    if (!part) continue;
    const item = document.createElement('div');
    item.className = 'arena-reveal-part';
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
    example.textContent = t('arena.reveal.example', {
      className: t(`class.${part.example.classKind}`),
      when: t(`condition.${part.example.condition}`),
      then: t(`action.${part.example.action}`),
    });
    item.append(example);
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'arena-reveal-pick';
    pick.dataset.rewardKey = key;
    pick.addEventListener('click', () => {
      if (selected.has(key)) selected.delete(key);
      else if (selected.size < need) selected.add(key);
      refresh();
    });
    item.append(pick);
    box.append(item);
  }
  take.addEventListener('click', () => takeReward([...selected]));
  box.append(take);
  refresh();
}

function handleRewardChoice(target: HTMLElement): boolean {
  const take = target.closest<HTMLButtonElement>('[data-reward-take]');
  if (!take) return false;
  const box = take.closest('.arena-reveal');
  if (!box) return false;
  const keys: string[] = [];
  for (const button of box.querySelectorAll<HTMLButtonElement>('[data-reward-key].picked')) {
    if (button.dataset.rewardKey) keys.push(button.dataset.rewardKey);
  }
  takeReward(keys);
  return true;
}

function takeReward(keys: readonly string[]): void {
  if (!chooseLeagueReward(arena, keys)) return;
  writeGuildProgress(arena);
  closeRewardReveal();
  if (isGuildMode()) {
    renderGuild();
    return;
  }
  renderArena();
  renderParty();
}

function rewardKeyLabel(key: string): string {
  const part = rewardPartByKey(key);
  return part ? arenaPartName(part) : key;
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
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'arena-reveal-close';
  close.textContent = t('arena.reveal.close');
  head.append(title, close);
  box.append(head);
  parts.forEach((part, index) => box.append(rewardRevealPart(part, index)));
  return box;
}

// The skills a win's mastery ranks opened: the member, the rank, and what the rank teaches.
function masteryReveal(unlocks: ReturnType<typeof finishArenaMatch>['masteryUnlocks']): HTMLElement {
  const box = document.createElement('section');
  box.className = 'arena-reveal';
  const head = document.createElement('div');
  head.className = 'arena-reveal-head';
  const title = document.createElement('span');
  title.className = 'arena-reveal-title';
  title.textContent = t('arena.masteryTitle');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'arena-reveal-close';
  close.textContent = t('arena.reveal.close');
  head.append(title, close);
  box.append(head);
  for (const unlock of unlocks) {
    const item = document.createElement('div');
    item.className = 'arena-reveal-part';
    const name = document.createElement('div');
    name.className = 'arena-reveal-name';
    name.textContent = t(`member.${unlock.member.id}`);
    item.append(name);
    const desc = document.createElement('div');
    desc.className = 'arena-reveal-desc';
    desc.textContent = t('arena.masteryLine', {
      rank: unlock.rank,
      skills: unlock.actions.map(action => t(`action.${action}`)).join(t('list.sep')),
    });
    item.append(desc);
    box.append(item);
  }
  return box;
}

function rewardRevealPart(part: ArenaPart, index: number): HTMLElement {
  const item = document.createElement('div');
  item.className = 'arena-reveal-part';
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
  if (memberIndex < 0) return;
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
  if (record.retreat?.held) markRetreatHit();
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
    const record = finishFloor(dive, run);
    showBetween(record);
    if (record.retreat?.held) markRetreatHit();
    currentRun = null;
  }
  showDiveResult(dive);
}

function showBetween(record: ReturnType<typeof finishFloor>): void {
  const key = record.outcome === 'win' ? 'dive.cleared' : 'dive.failed';
  const lines = [t(key, { n: record.floor, hp: pct(record.hpRatio) })];
  if (record.retreat) {
    lines.push(
      t('dive.retreatCheck', {
        condition: formatRetreat(record.retreat.rule.when),
        result: t(record.retreat.held ? 'dive.held' : 'dive.notHeld'),
      }),
    );
  }
  if (record.end) {
    const end = t(`dive.end.${record.end}`);
    lines.push(t('dive.outcome', { outcome: end }));
  }
  renderDiveStatus(lines);
}

function markRetreatHit(): void {
  const row = $('glRetreat').querySelector<HTMLElement>('.rule');
  if (!row) return;
  row.classList.add('hit');
  row.classList.add('flash');
  row.style.animationDuration = `${VIEW_TUNE.ruleFlashSec}s`;
}

function showDiveResult(dive: DiveState): void {
  const result = diveResult(dive);
  const box = $('glDiveResult');
  box.replaceChildren();
  box.append(titleLine(t('dive.resultTitle')));
  box.append(textLine(t('dive.outcome', { outcome: t(`dive.end.${result.end}`) })));
  box.append(textLine(t('dive.depth', { n: result.depth })));
  box.append(textLine(t('dive.reward', { exp: result.exp, money: result.money })));
  if (result.floors.length) {
    box.append(textLine(t('dive.floorsTitle')));
    for (const floor of result.floors) box.append(diveTraceRow(floor));
  }
  box.hidden = false;
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
}

function diveTraceRow(floor: ReturnType<typeof finishFloor>): HTMLElement {
  const row = document.createElement('div');
  row.className = 'dive-trace';
  const label = document.createElement('span');
  label.textContent = t('dive.floorRow', { n: floor.floor, name: t(`encounter.${floor.encounter}`) });
  const bar = document.createElement('div');
  bar.className = 'bar hp';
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
    stepBattle(active);
    field?.update(active);
    renderFightSeats(active);
    const fell = [...wasAlive].some(id => !isAlive(active, id));
    applyEvents(active, true);
    if (active.done) {
      if (currentDive) endDiveFloor(active);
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

// The fight screen's member cards: the six seats, with the name, HP, gauge, MP or spirit, lasting marks, rule number and
// the downed mark each member has now. A member pushed to the other row moves to that row's cards.
function renderFightSeats(run: BattleRun | null = currentRun): void {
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
    const line = document.createElement('div');
    line.className = `seat-row seat-row-${row}`;
    const label = document.createElement('span');
    label.className = 'seat-row-label';
    label.textContent = t(`row.${row}`);
    const grid = document.createElement('div');
    grid.className = 'seat-grid';
    const rowSeats = row === 'front' ? FRONT_SEATS : BACK_SEATS;
    const cells: ({ kind: 'cards'; entries: (typeof entries)[number][] } | { kind: 'empty'; seat: number })[] = [];
    const shown = new Set<number>();
    for (const seat of rowSeats) {
      const here = entries.filter(item => item.seat === seat);
      if (here.length) {
        cells.push({ kind: 'cards', entries: here });
        for (const entry of here) shown.add(entry.index);
      } else {
        cells.push({ kind: 'empty', seat });
      }
    }
    // A card whose seat is outside the six cells still joins its own row after the seats.
    for (const entry of entries) {
      if (shown.has(entry.index) || seatRow(entry.seat) !== row) continue;
      cells.push({ kind: 'cards', entries: [entry] });
    }
    grid.style.gridTemplateColumns = `repeat(${Math.max(3, cells.length)}, minmax(0, 1fr))`;
    for (const cell of cells) {
      if (cell.kind === 'empty') {
        const empty = document.createElement('span');
        empty.className = 'seat seat-empty';
        empty.textContent = `${cell.seat} ${t('guild.formation.empty')}`;
        grid.append(empty);
        continue;
      }
      const cards = cell.entries.map(entry => {
        const card = seatCard(entry.index, entry.seat, entry.ally, run?.tune.gaugeMax ?? BATTLE_TUNE.gaugeMax);
        // A downed member keeps its old seat beside the member pushed into it, as a thin card above the living one.
        if (cell.entries.length > 1 && entry.ally && !entry.ally.alive) card.classList.add('seat-layered');
        return card;
      });
      if (cards.length === 1) {
        grid.append(cards[0]);
        continue;
      }
      const stack = document.createElement('div');
      stack.className = 'seat-stack';
      stack.append(...cards);
      grid.append(stack);
    }
    line.append(label, grid);
    box.append(line);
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

function seatCard(
  index: number,
  seat: number,
  ally: BattleRun['allies'][number] | null,
  gaugeMax: number,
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
  const classKind = ally?.classKind ?? activeParty()[index]?.classKind ?? 'swordsman';
  const number = document.createElement('span');
  number.className = 'seat-number';
  number.textContent = String(seat);

  const emblem = document.createElement('span');
  emblem.className = 'seat-emblem';
  emblem.style.background = `url(${emblemImage(classKind)}) center / 70% 70% no-repeat, radial-gradient(circle at 40% 35%, #3a2a18, #150f09)`;

  const body = document.createElement('div');
  body.className = 'seat-body';
  const head = document.createElement('div');
  head.className = 'seat-head';
  const name = document.createElement('span');
  name.className = 'seat-name';
  name.textContent = memberName(index);
  const cls = document.createElement('span');
  cls.className = 'seat-class';
  cls.textContent = t(`class.${classKind}`);
  head.append(name, cls);
  body.append(head);

  const hp = document.createElement('div');
  hp.className = 'bar hp';
  const hpFill = document.createElement('span');
  hpFill.style.width = ally ? `${Math.max(0, Math.min(1, ally.hp / ally.maxHp)) * 100}%` : '100%';
  hp.append(hpFill);
  body.append(hp);

  if (ally) {
    const resource = ally.maxMp > 0 ? barFrom('mp', ally.mp, ally.maxMp) : null;
    if (resource) body.append(resource);
    else if (ally.maxSpirit > 0) body.append(barFrom('spirit', ally.spirit, ally.maxSpirit));
    const marks: string[] = [];
    if (ally.taunting) marks.push(t('field.taunt'));
    if (ally.guarding) marks.push(t('field.guard'));
    if (ally.covering) marks.push(t('field.cover'));
    if (ally.slowTimer > 0) marks.push(t('field.slow'));
    if (ally.wardTimer > 0) marks.push(t('field.ward'));
    if (marks.length) {
      const status = document.createElement('span');
      status.className = 'seat-mark';
      status.textContent = marks.join(t('list.sep'));
      status.style.color = VIEW_TUNE.statusMarkColor;
      body.append(status);
    }
    if (ally.classKind === 'archer' && ally.interrupts > 0) {
      const interrupts = document.createElement('span');
      interrupts.className = 'seat-mark seat-interrupt';
      interrupts.textContent = t('field.interrupts', { n: ally.interrupts });
      body.append(interrupts);
    }
  }

  const gauge = document.createElement('div');
  gauge.className = 'seat-gauge';
  const gaugeRatio = ally ? Math.max(0, Math.min(1, ally.gauge / gaugeMax)) : 0;
  gauge.style.setProperty('--gl-gauge', `${gaugeRatio * 100}%`);
  if (ally && ally.slowTimer > 0) gauge.classList.add('slowed');

  const rule = document.createElement('span');
  rule.className = 'rule-badge seat-rule';
  rule.hidden = true;
  if (ally) {
    const held = lastRules.get(ally.id);
    if (held !== undefined && held !== null) {
      rule.hidden = false;
      rule.textContent = t('battle.ruleTag', { n: held + 1 }).trim();
    }
  }

  item.append(number, emblem, body, gauge, rule);
  if (ally && !ally.alive) {
    const down = document.createElement('span');
    down.className = 'seat-down';
    down.textContent = t('field.downed');
    item.append(down);
  }
  return item;
}

function barFrom(kind: 'mp' | 'spirit', value: number, max: number): HTMLElement {
  const bar = document.createElement('div');
  bar.className = `bar ${kind}`;
  const fill = document.createElement('span');
  fill.style.width = `${Math.max(0, Math.min(1, value / max)) * 100}%`;
  bar.append(fill);
  return bar;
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
    if (animate) {
      flashRule(event);
      if (allies.has(event.actorId)) flashActedSeat(event.actorId);
    }
  }
  field?.play(run, animate);
  if (run.events.length) log.scrollTop = log.scrollHeight;
}

// One rule held: count it for the acting member. An enemy's event has no rule number.
function tallyHits(events: readonly BattleEvent[]): void {
  if (hitTally) tallyInto(hitTally, events);
}

function tallyInto(tally: BattleTally, events: readonly BattleEvent[]): void {
  for (const event of events) {
    if (event.rule === null) continue;
    const memberIndex = Number(event.actorId.split('-').pop());
    const row = tally.hits[memberIndex];
    if (!row || event.rule >= row.length) continue;
    // A rule that fired with no target is a miss, not a hit.
    if (event.targets.length === 0) tally.misses[memberIndex][event.rule]++;
    else row[event.rule]++;
  }
}

// Freeze the battle's counts into the rows, or clear them. The rows read shownHits, so a party redraw keeps them.
function publishHits(): void {
  shownHits = hitTally ? { hits: hitTally.hits, misses: hitTally.misses, average: false } : null;
  hitTally = null;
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

// The card of a member who just acted glows in the lantern color; the next seat redraw replaces it.
function flashActedSeat(id: string): void {
  const card = $('glFightSeats').querySelector<HTMLElement>(`.seat[data-id="${id}"]`);
  card?.classList.add('act');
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
  box.replaceChildren();
  box.append(titleLine(t('result.title')));
  box.append(textLine(t('result.outcome', { outcome: t(`outcome.${result.outcome}`) })));
  box.append(textLine(t('result.time', { sec: result.sec.toFixed(1) })));
  box.append(textLine(t('result.hp', { ally: pct(result.allyHpRatio), enemy: pct(result.enemyHpRatio) })));
  box.hidden = false;
}

function runBatch(): void {
  if (isArenaMode()) return;
  stopTimer();
  currentRun = null;
  currentDive = null;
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
  const totals = emptyTally();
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
      retreat: data.retreat,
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
  bar.className = 'bar';
  const fill = document.createElement('span');
  fill.style.width = `${most === 0 ? 0 : (count / most) * 100}%`;
  bar.append(fill);
  const number = document.createElement('span');
  number.className = 'dive-count';
  number.textContent = String(count);
  row.append(label, bar, number);
  return row;
}

function titleLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-title';
  line.textContent = text;
  return line;
}

function textLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}
