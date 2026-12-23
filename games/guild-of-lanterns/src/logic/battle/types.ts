// The shapes one battle passes around: a character, its run, the events of a step and the result. Nothing here runs.
import type { Rng } from '@engine/core/index.ts';
import type { ActionKind, GambitRule, GambitSet } from '../../data/gambits.ts';
import type { EquipmentBonus, EquipmentEffects } from '../../data/equipment.ts';
import type { GrowthKind, MemberAptitude } from '../../data/growth.ts';
import type { GambitActor } from '../gambit.ts';
import type { BattleRules } from '../../data/rules.ts';
import type { BattleTune, CritTune } from '../../data/tune.ts';
import type { MemberStats } from '../memberStats.ts';
import type {
  AttackKind,
  ClassKind,
  EncounterId,
  EnemyKind,
  EnemySpawn,
  EnemyTrait,
  PartySlot,
  Row,
  Seat,
  Side,
} from '../../data/types.ts';

export type BattleOutcome = 'win' | 'lose' | 'draw';

export interface Combatant extends GambitActor {
  id: string;
  side: Side;
  seat: Seat | null; // an ally's seat in the line; enemies have none
  enemyKind: EnemyKind | null; // enemies only
  attack: AttackKind;
  traits: readonly EnemyTrait[];
  atk: number;
  def: number;
  speed: number;
  reach: number; // how far its normal attack reaches, counted by ROW_REACH
  frontPenalty: number; // share of a physical hit it keeps while it stands in the front row
  gambitRules: readonly GambitRule[]; // the rules this character reads, in order
  fallbackAction: ActionKind; // the fixed last row's action when no rule holds
  gauge: number;
  guarding: boolean;
  covering: boolean; // takes hits aimed at the ally its cover names until its next action
  coverTargetId: string | null; // the ally a cover protects
  taunting: boolean; // draws the chosen enemy's aim to itself while its taunt lasts
  tauntTimer: number; // s left on a taunt
  tauntTargetId: string | null; // the enemy whose aim the taunt pulls
  airborne: boolean; // a flying enemy is out of a melee's reach while it is up
  airTimer: number; // s left until it changes between airborne and landed
  casting: boolean; // an enemy is casting or charging
  aimTarget: GambitActor | null; // the character this enemy is aiming at now
  castKind: 'cast' | 'charge' | null;
  castAction: 'heal' | 'heavyAttack' | 'area' | null;
  castRemain: number; // s left before the cast or charge lands
  castTotal: number; // s the cast or charge takes in all
  castTargetId: string | null; // the ally a heal or a charge is aimed at
  actions: number; // how many actions the character has taken
  summoned: boolean; // whether a boss has already called its minions
  slowTimer: number; // s left before the character's gauge fills at its usual rate
  wardTimer: number; // s left before the cleric's ward stops keeping the damage down
  interrupts: number; // how many casts an archer has interrupted
  effects: EquipmentEffects; // tactic effect multipliers from the character's equipped items; none for enemies
}

// One source of gambit rules. The comparison and the tests pass the class sets; the page passes one list per party
// slot, so the two swordsmen can carry different rules.
export type BattleGambits =
  { gambits: GambitSet; partyGambits?: never } | { partyGambits: readonly (readonly GambitRule[])[]; gambits?: never };

// The enemies come either from an encounter in the game's table or from a list of spawns (the arena writes its own
// line-ups).
export type BattleEnemies =
  { encounter: EncounterId; enemies?: never } | { enemies: readonly EnemySpawn[]; encounter?: never };

export type BattleOptions = BattleGambits &
  BattleEnemies & {
    seed: number;
    level?: number; // the level every party slot uses when `levels` leaves it out
    levels?: readonly number[]; // each party slot's own level; left out, every slot uses `level`
    growth?: readonly GrowthKind[]; // each party slot's growth pace; left out, every slot grows normally
    enemyLevel?: number; // the level the enemies fight at; left out, the enemy table's own level
    rules?: BattleRules; // left out, the game's own tables are used; the comparison passes the values it is trying
    start?: readonly AllyStart[]; // the party's HP and MP carried in from an earlier battle (the dive)
    party?: readonly PartySlot[]; // left out, the game's own PARTY is used
    slotLimit?: number; // rules a character may read; left out, GAMBIT_TUNE.slots
    fallbacks?: readonly ActionKind[]; // each party slot's last-row action; left out, every slot attacks
    masteryRanks?: readonly number[]; // each party slot's mastery rank; left out, every slot is rank 1
    equipment?: readonly (Partial<EquipmentBonus> | undefined)[]; // each party slot's equipment bonus; left out, none
    aptitude?: readonly (Partial<MemberAptitude> | undefined)[]; // each party slot's aptitude lean; left out, none
    inheritance?: readonly (Partial<MemberAptitude> | undefined)[]; // each party slot's inherited ability lean; left out, none
    effects?: readonly (EquipmentEffects | undefined)[]; // each party slot's tactic effects; left out, none
  };

// One party slot's state at the start of a battle: the dive passes the HP, MP and life from the last floor.
export interface AllyStart {
  hp: number;
  mp: number;
  spirit: number;
  alive: boolean;
}

// A party member's values before a battle. The dive keeps the HP and MP; makeAllies builds the combatants from these.
export interface PartyBase extends MemberStats {
  classKind: ClassKind;
  row: Row;
  attack: AttackKind;
}

// The first ally to fall in a battle: who it was, the row it stood in, and the time it fell (seconds from the start).
export interface FallenAlly {
  id: string;
  row: Row;
  at: number;
}

// One numbered gambit row that never hit anything in the battle. The row number is 1-based, as the builder shows it.
export interface UnusedRule {
  row: number;
  text: string;
}

// The rows one ally never hit with. Only members with at least one unused row are listed.
export interface MemberUnusedRules {
  id: string;
  rules: UnusedRule[];
}

// The enemies still alive at the end, grouped by kind in line-up order. The traits are the kind's own.
export interface RemainingEnemy {
  kind: EnemyKind;
  count: number;
  traits: readonly EnemyTrait[];
}

export interface BattleResult {
  outcome: BattleOutcome;
  sec: number;
  steps: number;
  allyHpRatio: number; // the party's remaining HP over its full HP (0-1)
  enemyHpRatio: number;
  firstFallen: FallenAlly | null; // the first ally that fell during this battle, if any
  unusedRules: MemberUnusedRules[]; // rows that hit nothing this battle, by member
  remainingEnemies: RemainingEnemy[]; // enemies still alive at the end, grouped by kind
  flyingBlocked: boolean; // an ally's enemy action could not reach a flying enemy at least once
  history?: BattleHistory; // the recorded events and skipped rows the loss reasons read; older callers may leave it out
}

// The kind of enemy blow a damage event was: a plain attack, a charged heavy blow, or the storm's area hit.
export type EnemyMove = 'attack' | 'heavyAttack' | 'area';

// One event kept with the time it happened, the actor's side and kind, and the optional markers the view does not show.
export interface BattleHistoryEvent {
  at: number;
  actorId: string;
  actorSide: Side;
  actorClass: ClassKind | null;
  actorEnemy: EnemyKind | null;
  action: BattleEventAction;
  rule: number | null;
  move?: EnemyMove;
  targets: readonly BattleEventTarget[];
  overHeal?: number;
  healTargetId?: string;
}

// A row an ally passed over on a turn, with why. A cost skip records the pool, the cost and what the ally held then.
export interface BattleRuleSkip {
  at: number;
  allyId: string;
  allyIndex: number;
  rule: number;
  action: ActionKind;
  reason: 'cost' | 'noTarget' | 'unreachable';
  pool?: 'mp' | 'spirit';
  need?: number;
  have?: number;
}

// The battle's compact record for the loss reasons: the events by time, the rows skipped on each turn, and the first
// turn each ally acted. Recording it never draws a random value or changes a battle outcome.
export interface BattleHistory {
  events: BattleHistoryEvent[];
  skips: BattleRuleSkip[];
  firstActionAt: Record<string, number>;
}

// How well a hit worked, from the multipliers its damage passed through. A blocked hit never reached its target.
export type HitEffect = 'strong' | 'weak' | 'normal' | 'blocked';

export interface BattleEventTarget {
  id: string;
  damage: number;
  heal: number;
  effect: HitEffect;
  crit: boolean; // the hit landed a critical; the view marks it apart from a strong hit
}

// What one character did in a step. A rule index is 0-based and null when no rule held (the fallback) or an enemy
// acted.
export type BattleEventAction =
  ActionKind | 'enemyAttack' | 'enemyArea' | 'heal' | 'casting' | 'pushFront' | 'moveBlocked';

export interface BattleEvent {
  actorId: string;
  action: BattleEventAction;
  rule: number | null;
  targets: readonly BattleEventTarget[];
  noMp?: boolean; // the mage wanted the area hit but its MP was short, so it fell back to the nearest enemy
  fallback?: boolean; // the fixed last row moved, not one of the numbered rules
  interrupted?: boolean; // the archer's shot ended the target's cast or charge
  interruptedCast?: 'heal' | 'heavyAttack' | 'area'; // what the stopped cast would have done
  delayed?: boolean; // a trip pushed the target's next action later
  aimMoved?: boolean; // a taunt turned a charged hit from its first aim
  move?: EnemyMove; // enemy damage only: a charged heavy blow or the area hit; left out on a plain attack
  overHeal?: number; // heal or mend: the part of the heal that restored no HP because the target was close to full
  healTargetId?: string; // heal or mend: the ally it aimed at, kept even when the target was full and targets stays empty
  fromSeat?: Seat; // pushFront only: the ally's seat before it moved; left out on an enemy
  toSeat?: Seat; // pushFront only: the ally's seat after it moved; left out on an enemy
}

// A battle advanced by hand, one fixed step at a time: the page reads the characters and the events of each step.
export interface BattleRun {
  allies: Combatant[];
  enemies: Combatant[];
  steps: number;
  done: boolean;
  events: BattleEvent[]; // the events of the last step, cleared when the next step starts
  tune: BattleTune;
  crit: CritTune;
  slotLimit: number; // rules a character may read
  rng: Rng;
  enemyLevel: number; // the level the enemies were made at, for minions called during the battle
  rules: BattleRules; // the tables the battle was built with
  ruleHits: number[][]; // per ally and rule row, how many actions hit a target (the fight chip count)
  firstFallen: FallenAlly | null; // the first ally to fall during the run
  flyingBlocked: boolean; // an ally's enemy action could not reach a flying enemy at least once
  history: BattleHistory; // the event log and skipped rows kept for the final loss reasons
}
