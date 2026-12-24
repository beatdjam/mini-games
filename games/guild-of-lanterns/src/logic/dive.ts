// The dive: a chain of battles through a dungeon. HP and MP carry from floor to floor, the party rests only a little
// between floors, and a dive that returns or clears carries home a reward for the cleared depth. It reads the battle
// module and never draws.
import { PARTY } from '../data/classes.ts';
import { DIVE_TUNE } from '../data/dive.ts';
import { DUNGEONS } from '../data/dungeons.ts';
import { GAMBITS, type ActionKind, type GambitRule, type GambitSet, type RetreatRule } from '../data/gambits.ts';
import { floorOmenAt } from './guild/floorOmen.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import type { BossId, ClassKind, DungeonId, EncounterId, PartyDestination, PartySlot, Seat } from '../data/types.ts';
import {
  battleResult,
  createBattle,
  partyBase,
  stepBattle,
  unusedRulesAcross,
  type BattleGambits,
  type BattleOutcome,
  type BattleRun,
  type FallenAlly,
  type LossReason,
  type MemberUnusedRules,
} from './battle.ts';
import { masteryStatMul } from './mastery.ts';
import { retreatRowHolds, type RetreatView } from './retreat.ts';

export type DiveEnd = 'return' | 'clear' | 'wipe';

// The party slot's state at the start of a floor. A downed member stays down for the rest of the dive.
export interface DiveMember {
  classKind: ClassKind;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  spirit: number;
  maxSpirit: number;
  alive: boolean;
}

// The retreat rows and the first one that held after a cleared floor.
export interface RetreatCheck {
  rules: readonly RetreatRule[];
  held: number | null; // 0-based row, or null when no row held
}

// One member of a dive the guild keeps: the seat the member took and the HP, MP, spirit and life it carries. The other
// values come from the member's class and the dungeon's level.
export interface GuildDiveMember {
  id: string;
  seat: Seat;
  hp: number;
  mp: number;
  spirit: number;
  alive: boolean;
}

// A party the guild keeps: where it goes, the members it sends and the seats they take. A dungeon party also carries
// its retreat rows. The guild keeps a list of these for its dungeons and one more for the arena.
export interface DiveParty {
  id: string;
  destination: PartyDestination;
  members: string[]; // in seat order
  seats: Record<string, Seat>;
  retreat: RetreatRule[];
}

// The members a rescue brought home from a wipe: all of them, those who came home ready, and those who came home
// downed and wait for a revive or a rest.
export interface RescueOutcome {
  rescued: string[];
  safe: string[];
  downed: string[];
}

// The league's rescue of a stranded party: how many members it brought home, who came home safe and downed, what it
// charged and what the guild still owes after paying.
export interface LeagueRescue extends RescueOutcome {
  members: number;
  cost: number;
  debt: number;
}

// What a dungeon's wear took off a dive's reward, by money and materials.
export interface WearCut {
  money: number;
  materials: number;
}

// What a full load left behind while the dive ran, by money and materials.
export interface CarryOverflow {
  money: number;
  materials: number;
}

// The depth record a settled dive broke: the deepest floor before and after, and whether the dive cleared.
export interface DiveDepthRecord {
  before: number;
  after: number;
  cleared: boolean;
}

// A dive the guild has in progress. The guild keeps one per group, so it can hold several at once. The records and the
// reward are for the page while the dive runs; the save keeps the dive itself.
export interface GuildDive {
  dungeon: DungeonId;
  floorIndex: number; // 0-based; the floor to fight next
  seed: number;
  // The remembered party the dive set out from, when the guild launched it as one of a batch.
  partyId?: string;
  members: GuildDiveMember[];
  // The rules each member took into the dive, by id. A later change in the guild does not reach a dive already out.
  rules: Record<string, GambitRule[]>;
  // Each member's fixed last-row action as it set out, by id; kept apart from the guild's for the same reason.
  fallbacks: Record<string, ActionKind>;
  retreat: RetreatRule[];
  records: DiveFloor[];
  depth: number;
  end: DiveEnd | null;
  exp: number;
  money: number;
  materials: number;
  // The money and materials the dungeon's wear took off the reward; left out when it took none.
  wearCut?: WearCut;
  // The money and materials a full load kept the dive from carrying; left out when it kept none.
  carryOverflow?: CarryOverflow;
  // The rescue the league sent when the settle left the guild nobody to send. The result reads it; the save does not
  // keep it, since a settled dive leaves the guild's list.
  leagueRescue?: LeagueRescue;
  // The members this dive brought home from a wipe while it ran. The settle leaves their rest alone and the result
  // names them.
  rescued?: RescueOutcome;
  // The experience each member carried home, by id. The settle fills it; a dive the save read back has none yet.
  expShares?: Record<string, number>;
  // The levels the members had before the reward was paid; the result reads them to name a level-up. The save does
  // not keep them, since a settled dive leaves the guild's list.
  levelsBefore?: Record<string, number>;
  // The boss the guild defeated for the first time on this dive's last floor; the result reads it to show the first
  // reward. The save does not keep it, since a settled dive leaves the guild's list.
  firstBoss?: BossId;
  // The dungeon's deepest cleared floor when the dive began; the result compares it with the deepest at the end.
  depthRecordBefore?: number;
  // The depth record this dive broke when it settled; the result reads it to show the record line. The save does not
  // keep it, since a settled dive leaves the guild's list.
  depthRecord?: DiveDepthRecord;
  // The loss reasons of a wiped dive's last floor; the result reads them, and the save does not keep them, since a
  // settled dive leaves the guild's list.
  lossReasons?: LossReason[];
}

// A dive the guild settled while other parties of the batch are still out. The guild keeps its result until every
// party is home, then sums the batch into one result.
export interface SettledDive {
  dungeon: DungeonId;
  end: DiveEnd;
  depth: number;
  exp: number;
  money: number;
  materials: number;
  // The floor a wiped party fell on, or null for a party that came home or cleared.
  stranded: number | null;
  // The money and materials the dungeon's wear took off this party's reward; left out when it took none.
  wearCut?: WearCut;
  // The money and materials a full load left behind on this party's dive; left out when it left none.
  carryOverflow?: CarryOverflow;
  // The league's rescue of the guild when this settle left nobody to send.
  rescue: LeagueRescue | null;
}

// One floor, as the page shows it after the battle.
export interface DiveFloor {
  floor: number; // 1-based
  encounter: EncounterId;
  outcome: BattleOutcome;
  hpRatio: number; // the party's HP over its full HP after the floor and the rest
  allyHp: readonly number[]; // each ally's HP after the floor and the rest
  retreat: RetreatCheck | null; // null on the last floor, a wipe or a battle that hit the time limit
  end: DiveEnd | null; // the end this floor brought, if any
  firstFallen: FallenAlly | null; // the first ally that fell on this floor, if any
  unusedRules: MemberUnusedRules[]; // rows that hit nothing on this floor, by member
}

export interface DiveState {
  dungeon: DungeonId;
  floors: readonly EncounterId[];
  floorIndex: number; // 0-based; the floor to fight next
  members: DiveMember[];
  level: number;
  seed: number;
  retreat: RetreatRule[];
  records: DiveFloor[];
  depth: number; // floors cleared
  end: DiveEnd | null;
  exp: number;
  money: number;
  rules: BattleRules;
  // The party's seats and mastery ranks. The guild dive passes them; the trial and the comparison leave them out.
  party?: readonly PartySlot[];
  masteryRanks?: readonly number[];
  // One of the two sources, as in BattleGambits: the comparison passes class sets, the page passes one list per slot.
  gambits?: GambitSet;
  partyGambits?: readonly (readonly GambitRule[])[];
  fallbacks?: readonly ActionKind[];
}

export type DiveOptions = BattleGambits & {
  dungeon: DungeonId;
  seed: number;
  level?: number; // left out, the dungeon's own level; the comparison tool sweeps levels
  retreat: readonly RetreatRule[];
  rules?: BattleRules; // left out, the game's own tables are used
  party?: readonly PartySlot[]; // left out, the game's own PARTY is used
  masteryRanks?: readonly number[];
  fallbacks?: readonly ActionKind[]; // each party slot's fixed last row action; left out, attack
};

export interface DiveResult {
  end: DiveEnd;
  depth: number;
  exp: number;
  money: number;
  materials: number;
  hpRatio: number;
  floors: readonly DiveFloor[];
  unusedRules: MemberUnusedRules[]; // rows that hit nothing on any floor of the dive, by member
}

// The battle's seed on a floor comes from the dive's seed and the floor number, so one dive stays reproducible.
const FLOOR_SEED_STEP = 0x9e3779b1;

export function floorSeed(seed: number, floorIndex: number): number {
  return (seed + Math.imul(floorIndex, FLOOR_SEED_STEP)) >>> 0;
}

export function createDive(options: DiveOptions): DiveState {
  const rules = options.rules ?? BATTLE_RULES;
  const level = options.level ?? DUNGEONS[options.dungeon].level;
  const party = options.party ?? PARTY;
  const members: DiveMember[] = partyBase(level, rules, party).map((stats, at) => {
    const maxHp = Math.round(stats.maxHp * masteryStatMul(options.masteryRanks?.[at] ?? 1));
    return {
      classKind: stats.classKind,
      hp: maxHp,
      maxHp,
      mp: stats.maxMp,
      maxMp: stats.maxMp,
      spirit: stats.maxSpirit,
      maxSpirit: stats.maxSpirit,
      alive: true,
    };
  });
  const dive: DiveState = {
    dungeon: options.dungeon,
    floors: DUNGEONS[options.dungeon].floors,
    floorIndex: 0,
    members,
    level,
    seed: options.seed >>> 0,
    retreat: [...options.retreat],
    records: [],
    depth: 0,
    end: null,
    exp: 0,
    money: 0,
    rules,
  };
  if (options.party) dive.party = options.party;
  if (options.masteryRanks) dive.masteryRanks = options.masteryRanks;
  if (options.partyGambits) dive.partyGambits = options.partyGambits;
  else dive.gambits = options.gambits;
  if (options.fallbacks) dive.fallbacks = options.fallbacks;
  return dive;
}

// The battle for the floor the dive is on, starting from the party's carried HP and MP.
export function startDiveBattle(dive: DiveState): BattleRun {
  const encounter = dive.floors[dive.floorIndex];
  const start = dive.members.map(member => ({
    hp: member.hp,
    mp: member.mp,
    spirit: member.spirit,
    alive: member.alive,
  }));
  const base = {
    encounter,
    seed: floorSeed(dive.seed, dive.floorIndex),
    level: dive.level,
    start,
    rules: dive.rules,
  };
  const party = dive.party ? { party: dive.party } : {};
  const ranks = dive.masteryRanks ? { masteryRanks: dive.masteryRanks } : {};
  const fallbacks = dive.fallbacks ? { fallbacks: dive.fallbacks } : {};
  return dive.partyGambits
    ? createBattle({ ...base, ...party, ...ranks, ...fallbacks, partyGambits: dive.partyGambits })
    : createBattle({ ...base, ...party, ...ranks, ...fallbacks, gambits: dive.gambits ?? GAMBITS.naive });
}

// Move the dive past the floor just fought: carry the party's wounds, rest a little, and read the retreat row. A wipe
// or a clear ends the dive here; a time-limit draw brings the party home. The page shows the returned record between
// floors and reads dive.end / dive.floorIndex to decide what comes next.
export function finishFloor(dive: DiveState, run: BattleRun): DiveFloor {
  const floor = dive.floorIndex + 1;
  const encounter = dive.floors[dive.floorIndex];
  const result = battleResult(run);
  const anyAlive = run.allies.some(ally => ally.alive);

  for (let i = 0; i < dive.members.length; i++) {
    const member = dive.members[i];
    const ally = run.allies[i];
    member.hp = ally.hp;
    member.mp = ally.mp;
    member.spirit = ally.spirit;
    member.alive = ally.alive;
  }

  let end: DiveEnd | null = null;
  let retreat: RetreatCheck | null = null;
  if (!anyAlive) {
    end = 'wipe';
  } else if (result.outcome !== 'win') {
    // The battle reached its time limit with the party alive: the floor is not cleared, so the party comes home.
    end = 'return';
  } else {
    dive.depth++;
    if (dive.floorIndex + 1 >= dive.floors.length) {
      end = 'clear';
    } else {
      restMembers(dive.members);
      const view = retreatView(dive);
      const held = retreatRowHolds(dive.retreat, view);
      retreat = { rules: dive.retreat, held };
      if (held !== null) end = 'return';
      else dive.floorIndex++;
    }
  }

  const record: DiveFloor = {
    floor,
    encounter,
    outcome: result.outcome,
    hpRatio: partyHpRatio(dive.members),
    allyHp: dive.members.map(member => member.hp),
    retreat,
    end,
    firstFallen: result.firstFallen,
    unusedRules: result.unusedRules,
  };
  dive.records.push(record);
  if (end) {
    dive.end = end;
    if (end === 'wipe') {
      dive.exp = 0;
      dive.money = 0;
    } else {
      dive.exp = dive.depth * DIVE_TUNE.expPerFloor;
      dive.money = dive.depth * DIVE_TUNE.moneyPerFloor;
    }
  }
  return record;
}

export function runDive(options: DiveOptions): DiveResult {
  const dive = createDive(options);
  while (!dive.end) {
    const run = startDiveBattle(dive);
    while (!run.done) stepBattle(run);
    finishFloor(dive, run);
  }
  return diveResult(dive);
}

export function diveResult(dive: DiveState): DiveResult {
  return {
    end: dive.end ?? 'return',
    depth: dive.depth,
    exp: dive.exp,
    money: dive.money,
    materials: 0,
    hpRatio: partyHpRatio(dive.members),
    floors: dive.records,
    unusedRules: unusedRulesAcross(dive.records),
  };
}

function restMembers(members: DiveMember[]): void {
  for (const member of members) {
    if (!member.alive) continue;
    member.hp = Math.min(member.maxHp, member.hp + Math.round(member.maxHp * DIVE_TUNE.restHp));
    member.mp = Math.min(member.maxMp, member.mp + Math.round(member.maxMp * DIVE_TUNE.restMp));
    member.spirit = Math.min(member.maxSpirit, member.spirit + Math.round(member.maxSpirit * DIVE_TUNE.restSpirit));
  }
}

function retreatView(dive: DiveState): RetreatView {
  let allyHp = 0;
  let allyMaxHp = 0;
  let mageMp = 0;
  let mageMaxMp = 0;
  let allyFell = false;
  const members = dive.members.map(member => {
    allyHp += member.hp;
    allyMaxHp += member.maxHp;
    if (!member.alive) allyFell = true;
    if (member.classKind === 'mage') {
      // A fallen mage keeps its leftover MP on the dive, but it counts as none here.
      if (member.alive) mageMp += member.mp;
      mageMaxMp += member.maxMp;
    }
    return { hp: member.hp, maxHp: member.maxHp, alive: member.alive };
  });
  const floorGain = DIVE_TUNE.moneyPerFloor + DIVE_TUNE.materialsPerFloor * DIVE_TUNE.carryMaterialWeight;
  const carry = Math.min(DIVE_TUNE.carryCapacity, dive.depth * floorGain);
  return {
    nextFloor: dive.floorIndex + 2,
    allyHp,
    allyMaxHp,
    allyFell,
    mageMp,
    mageMaxMp,
    members,
    carry,
    carryCapacity: DIVE_TUNE.carryCapacity,
    nextOmen: floorOmenAt(dive.dungeon, dive.floorIndex + 1),
  };
}

function partyHpRatio(members: readonly DiveMember[]): number {
  let hp = 0;
  let max = 0;
  for (const member of members) {
    hp += member.hp;
    max += member.maxHp;
  }
  return max === 0 ? 0 : hp / max;
}
