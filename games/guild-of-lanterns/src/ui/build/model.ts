// The build screen's choices: the heading, the seats of the party and the opponents, what the picked member's action
// reaches, and the one enemy its rule points at. The draw functions below make the DOM and the canvas from them.
import { t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { CLASSES } from '../../data/classes.ts';
import { ENEMIES } from '../../data/enemies.ts';
import { ACTION_TARGET, type ActionKind, type GambitCondition, type GambitRule } from '../../data/gambits.ts';
import { LEAGUES, leagueMatchIndexes, type League } from '../../data/leagues.ts';
import { FRONT_SEATS, seatRow, type GuildMember } from '../../data/roster.ts';
import { CLASS_TUNE } from '../../data/tune.ts';
import type { DungeonId, Element, EncounterId, EnemyKind, EnemySpawn, PartySlot, Row, Seat } from '../../data/types.ts';
import { memberSeat, type GuildProgress } from '../../logic/arena.ts';
import { elementMatchups } from '../../logic/elements.ts';
import { conditionTarget, type GambitActor } from '../../logic/gambit.ts';
import { elementNames } from '../elementHints.ts';
import { reachMark, type ReachActor, type ReachMark } from '../../logic/reach.ts';

export interface BoardAllyToken {
  index: number; // the member's place in the battle party, or -1 when it cannot go out
  memberId: string | null;
  face: string | null; // the face id the member draws, or null for a seat with no member
  faceColor: string | null; // the hair colour of that face
  seat: number;
  name: string;
  title: string;
  meta: string | null;
  classKind: PartySlot['classKind'];
  elements: readonly Element[];
  weak: boolean;
  note: string | null;
  unavailable: string | null; // the mark a seated member carries when it cannot go out
}

export interface BoardEnemyToken {
  kind: EnemyKind;
  row: Row;
  count: number;
  slot: number; // 1-3, left to right inside its row
  reach: ReachMark | null;
  name: string; // the kind's name, with a number when the same kind stands more than once
  arrow: boolean; // the one enemy the picked rule's condition aims at
  title: string;
}

export interface BoardModel {
  allies: readonly BoardAllyToken[];
  enemies: readonly BoardEnemyToken[];
  allyLabel: string;
  enemyLabel: string;
  reachFromIndex: number | null;
  selectedEnemySeat: number | null;
  emptyTitle: string;
  moveTitle: string;
}

// One member as the build screen reads it: the party slot, the guild member behind it, the seat it stands in, and the
// name and attributes the screen shows. A member who cannot go out keeps its seat with a mark and has no battle index.
export interface BoardAllyInput {
  slot: PartySlot;
  member: GuildMember | null;
  seat: number;
  reachRow: Row;
  name: string;
  elements: readonly Element[];
  battleIndex: number | null;
  unavailable: string | null;
}

// The state the board is built from: the party, the opponents on show, and the member and rule the marks follow.
export interface BoardInput {
  allies: readonly BoardAllyInput[];
  opponents: readonly EnemySpawn[];
  reachMemberIndex: number;
  reachAction: ActionKind;
  reachWhen: GambitCondition | null;
  selectedEnemySeat: number | null;
}

// The seat a member stands in on the build screen. A guild member reads its seat in the arena, or the dive's seat
// while the guild is building one. A trial slot carries no guild id and takes its place in the fixed party.
export interface AllySeatInput {
  arena: GuildProgress;
  dungeon: boolean;
  diveSeats: Readonly<Record<string, Seat>>;
}

export function allySeat(unit: GuildMember | PartySlot, index: number, input: AllySeatInput): number {
  if ('id' in unit) {
    if (input.dungeon) {
      const seat = input.diveSeats[unit.id];
      if (seat !== undefined) return seat;
    }
    return memberSeat(input.arena, unit.id);
  }
  return unit.seat ?? index + 1;
}

export type BuildHeadingMode = 'league' | 'trial' | 'dive' | 'dungeon';

export interface BuildHeadingInput {
  mode: BuildHeadingMode;
  league: League | null;
  matchIndex: number;
  dungeonId: DungeonId;
  encounter: EncounterId;
}

// The heading names the league, the match in it and the match itself; the trial names its encounter or dungeon.
export function buildHeading(input: BuildHeadingInput): string {
  if (input.mode === 'league') {
    const league = input.league ?? LEAGUES[0]!;
    const indexes = leagueMatchIndexes(league);
    const match = ARENA_MATCHES[input.matchIndex];
    const position = Math.max(1, indexes.indexOf(input.matchIndex) + 1);
    return t('arena.matchHeading', {
      league: t(`league.${league.id}`),
      n: position,
      name: match ? t(`arena.match.${match.id}`) : '',
    });
  }
  if (input.mode === 'dungeon') return t('dive.departHeading', { dungeon: t(`dungeon.${input.dungeonId}`) });
  if (input.mode === 'dive') return t('battle.diveHeading', { dungeon: t(`dungeon.${input.dungeonId}`) });
  return t('battle.trialHeading', { encounter: t(`encounter.${input.encounter}`) });
}

// The match's own words on the build screen: the foe's line in its own voice and the one thing that makes the match
// hard. A trial and a dungeon departure have no match and show neither.
export interface ArenaMatchIntro {
  line: string;
  trait: string;
}

export function arenaMatchIntro(matchIndex: number): ArenaMatchIntro | null {
  const match = ARENA_MATCHES[matchIndex];
  if (!match) return null;
  return {
    line: t(`arena.match.${match.id}.line`),
    trait: t(`arena.match.${match.id}.trait`),
  };
}

// What the build screen is for, in the top row: the league and its match, or the dungeon about to be entered.
export function buildPurpose(input: BuildHeadingInput): string {
  if (input.mode === 'league') {
    const league = input.league ?? LEAGUES[0]!;
    const indexes = leagueMatchIndexes(league);
    const position = Math.max(1, indexes.indexOf(input.matchIndex) + 1);
    return t('arena.matchPurpose', { league: t(`league.${league.id}`), n: position });
  }
  return buildHeading(input);
}

// How much of the top row's controls a mode keeps. The trial keeps every picker, its dive only the dungeon, the level
// and the preset, and the two guild ways in keep only their own row.
export type BuildSelects = 'all' | 'dive' | 'none';

// The one build screen's mode-specific parts. A league match and a dungeon departure share the whole screen; only the
// top row and the main button tell them apart.
export interface BuildScreenParts {
  heading: string;
  primary: string;
  back: string;
  floors: boolean;
  picks: boolean;
  selects: BuildSelects;
  retreat: boolean;
  arena: boolean;
  testRun: boolean;
}

export function buildScreenParts(input: BuildHeadingInput): BuildScreenParts {
  const league = input.mode === 'league';
  const dungeon = input.mode === 'dungeon';
  const dive = input.mode === 'dive';
  return {
    heading: buildPurpose(input),
    primary: league ? t('arena.fight') : dungeon || dive ? t('battle.dive') : t('battle.fight'),
    back: league ? t('guild.backToLeague') : t('guild.back'),
    floors: dungeon || dive,
    picks: dungeon,
    selects: input.mode === 'trial' ? 'all' : dive ? 'dive' : 'none',
    retreat: dungeon || dive,
    arena: league,
    testRun: league,
  };
}

// The six slots of a row, centred: one group in the middle, two at the ends, three across.
export function groupSlots(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [2];
  if (count === 2) return [1, 3];
  return [1, 2, 3];
}

// The enemy seat number for a group in a row: front row 1-3 (nearest the party), back row 4-6.
export function enemySeat(row: Row, slot: number): number {
  return row === 'front' ? slot : slot + 3;
}

export interface EnemyPlacement {
  kind: EnemyKind;
  row: Row;
  count: number;
  slot: number;
  name: string;
  spawnIndexes: number[]; // positions in the input, so a condition's pick maps back to its token
}

// One token per enemy when the row has seats for them, so a condition's pick has one token to point at. A row with more
// enemies than seats keeps the old grouping by kind and adds the count.
export function enemyPlacements(spawns: readonly EnemySpawn[]): EnemyPlacement[] {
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

// The enemy reach check's view of one kind and the row it stands in.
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
    aimStep: 0,
    actedStep: 0,
  };
}

// The member's reach check's view: its row and what its normal attack carries.
function memberReachActor(ally: BoardAllyInput): ReachActor {
  return {
    row: ally.reachRow,
    reach: CLASS_TUNE[ally.slot.classKind].reach,
    attack: CLASSES[ally.slot.classKind].attack,
    airborne: false,
  };
}

// The picked member as a condition sees it. A rule that picks an ally or the member itself finds no enemy arrow.
function selectedGambitActor(ally: BoardAllyInput): GambitActor {
  return {
    classKind: ally.slot.classKind,
    hp: 1,
    maxHp: 1,
    mp: 0,
    maxMp: 0,
    spirit: 0,
    maxSpirit: 0,
    alive: true,
    row: ally.reachRow,
    traits: [],
    element: null,
    attack: CLASSES[ally.slot.classKind].attack,
    reach: CLASS_TUNE[ally.slot.classKind].reach,
    airborne: false,
    casting: false,
    aimTarget: null,
    aimStep: 0,
    actedStep: 0,
  };
}

// The token the picked rule aims at: the condition's pick among the enemies, or none for an ally rule.
function reachTargetToken(input: BoardInput, placements: readonly EnemyPlacement[]): EnemyPlacement | null {
  const condition = input.reachWhen;
  if (!condition) return null;
  const ally = input.allies.find(item => item.battleIndex === input.reachMemberIndex);
  if (!ally) return null;
  const self = selectedGambitActor(ally);
  const actors = input.opponents.map(spawn => enemyGambitActor(spawn.kind, spawn.row));
  const target = conditionTarget(condition, { self, allies: [self], enemies: actors }, input.reachAction);
  if (!target) return null;
  const index = actors.indexOf(target);
  if (index < 0) return null;
  return placements.find(placement => placement.spawnIndexes.includes(index)) ?? null;
}

// The chosen action's reach only means something for an enemy; a self or ally action falls back to the normal attack.
export function reachActionFor(action: ActionKind): ActionKind {
  return ACTION_TARGET[action] === 'enemy' ? action : 'attack';
}

// The rule the arrow follows: the picked member's first row. A member with no rule points at the nearest enemy with
// the plain attack.
export interface ReachRuleChoice {
  action: ActionKind;
  when: GambitCondition;
}

export function memberFirstRule(rules: readonly (readonly GambitRule[])[], index: number): ReachRuleChoice {
  const first = rules[index]?.[0];
  return { action: first?.then ?? 'attack', when: first?.when ?? { kind: 'nearestEnemy' } };
}

// The board reads the same state as the rule column: the seats, the opponents and what the picked action reaches.
export function boardModel(input: BoardInput): BoardModel {
  const allies: BoardAllyToken[] = input.allies.map(ally => {
    const row = seatRow(ally.seat);
    const note =
      ally.slot.classKind === 'swordsman' && row === 'back'
        ? t('guild.formation.noReach')
        : ally.slot.classKind === 'archer' && row === 'front'
          ? t('guild.formation.frontPenalty')
          : null;
    return {
      index: ally.battleIndex ?? -1,
      memberId: ally.member?.id ?? null,
      face: ally.member?.face ?? null,
      faceColor: ally.member?.faceColor ?? null,
      seat: ally.seat,
      name: ally.name,
      title: note ? `${ally.name}${t('list.sep')}${note}` : ally.name,
      meta: ally.member
        ? `${t(`class.${ally.member.classKind}`)}${t('builder.memberMetaSep')}${t(`temperament.${ally.member.temperament}`)}`
        : `${t(`class.${ally.slot.classKind}`)}${t('builder.memberMetaSep')}${t(`row.${row}`)}`,
      classKind: ally.slot.classKind,
      elements: ally.elements,
      weak: ally.member ? memberHitsWeakness(ally.elements, input.opponents) : false,
      note,
      unavailable: ally.unavailable,
    };
  });

  const placements = enemyPlacements(input.opponents);
  const target = reachTargetToken(input, placements);
  const picked = input.allies.find(item => item.battleIndex === input.reachMemberIndex);
  const actor = picked ? memberReachActor(picked) : null;
  const action = reachActionFor(input.reachAction);
  const enemies: BoardEnemyToken[] = placements.map(placement => {
    const reach = actor ? reachMark(actor, enemyReachActor(placement.kind, placement.row), action) : null;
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
    reachFromIndex: input.reachMemberIndex,
    selectedEnemySeat: input.selectedEnemySeat,
    emptyTitle: t('guild.formation.empty'),
    moveTitle: t('guild.formation.moveHere'),
  };
}

// Whether the member's attributes beat one of the opponents the builder shows now.
export function memberHitsWeakness(elements: readonly Element[], opponents: readonly EnemySpawn[]): boolean {
  if (elements.length === 0) return false;
  for (const spawn of opponents) {
    const defender = ENEMIES[spawn.kind].element;
    if (!defender) continue;
    const match = elementMatchups(defender);
    if (elements.some(element => match.strong.includes(element))) return true;
  }
  return false;
}

// The token's title carries the detail the board draws small: the attribute, the traits and the weak points.
function boardEnemyTitle(name: string, kind: EnemyKind, count: number): string {
  const def = ENEMIES[kind];
  const parts = [t('builder.enemyCount', { name, n: count })];
  if (def.element) {
    parts.push(t(`element.${def.element}`));
    const match = elementMatchups(def.element);
    if (match.strong.length) {
      parts.push(t('enemy.weakTo', { elements: elementNames(match.strong) }));
    }
    if (match.weak.length) {
      parts.push(t('enemy.resists', { elements: elementNames(match.weak) }));
    }
  }
  for (const trait of def.traits) parts.push(t(`trait.${trait}`));
  return parts.join(t('list.sep'));
}
