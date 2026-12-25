// The gambits: a list of rules a character reads from the top, using the first one that holds. A condition picks the
// one the character aims at (an enemy, an ally or itself); an action says what to do to that one. The two tables are
// separate, so a later part can add a selector or an action without touching the battle loop.
import {
  AOE_TUNE,
  ASSAULT_TUNE,
  BATTLE_TUNE,
  CLERIC_TUNE,
  GAMBIT_TUNE,
  INTERRUPT_TUNE,
  SLOW_TUNE,
  TRIP_TUNE,
} from './tune.ts';
import type { ClassKind, Element } from './types.ts';

// The three kinds of character an action may be aimed at.
export type TargetKind = 'enemy' | 'ally' | 'self';

// A condition picks whom the character aims at. The field-only checks of the older form are gone: a condition here
// always returns one character or none.
export type ConditionKind =
  | 'nearestEnemy'
  | 'enemyCountAtLeast'
  | 'lowestHpEnemy'
  | 'healerEnemy'
  | 'flyingEnemy'
  | 'backRowEnemy'
  | 'toughEnemy'
  | 'castingEnemy'
  | 'enemyWeakTo'
  | 'enemyTargetingSelf'
  | 'enemyTargetingAlly'
  | 'allyHpBelow'
  | 'frontAlly'
  | 'selfHpBelow'
  | 'alwaysSelf';

export type GambitCondition =
  | { kind: 'nearestEnemy' }
  | { kind: 'enemyCountAtLeast'; count: number } // the nearest living enemy while this many or more are alive
  | { kind: 'lowestHpEnemy' }
  | { kind: 'healerEnemy' }
  | { kind: 'flyingEnemy' }
  | { kind: 'backRowEnemy' } // a living enemy in the back row
  | { kind: 'toughEnemy' }
  | { kind: 'castingEnemy' }
  | { kind: 'enemyWeakTo'; element: Element } // the lowest-HP living enemy that this attribute beats
  | { kind: 'enemyTargetingSelf' } // an enemy that aimed at the character since its last action
  | { kind: 'enemyTargetingAlly' } // an enemy that aimed at another living ally
  | { kind: 'allyHpBelow'; pct: number } // the living ally (the character included) with the lowest HP below this share
  | { kind: 'frontAlly' } // the living ally in the front row with the lowest HP
  | { kind: 'selfHpBelow'; pct: number } // the character itself, when below this share of its max HP
  | { kind: 'alwaysSelf' }; // the character itself, always

export const CONDITION_TARGET: Record<ConditionKind, TargetKind> = {
  nearestEnemy: 'enemy',
  enemyCountAtLeast: 'enemy',
  lowestHpEnemy: 'enemy',
  healerEnemy: 'enemy',
  flyingEnemy: 'enemy',
  backRowEnemy: 'enemy',
  toughEnemy: 'enemy',
  castingEnemy: 'enemy',
  enemyWeakTo: 'enemy',
  enemyTargetingSelf: 'enemy',
  enemyTargetingAlly: 'enemy',
  allyHpBelow: 'ally',
  frontAlly: 'ally',
  selfHpBelow: 'self',
  alwaysSelf: 'self',
};

// An action only says what to do; the character it is done to comes from the condition.
export type ActionKind =
  | 'attack'
  | 'heavyBlow'
  | 'trip'
  | 'assault'
  | 'taunt'
  | 'aimedShot'
  | 'doubleShot'
  | 'interruptShot'
  | 'slowArrow'
  | 'fireAttack'
  | 'waterAttack'
  | 'windAttack'
  | 'earthAttack'
  | 'lightAttack'
  | 'aoe'
  | 'mend'
  | 'heal'
  | 'prayer'
  | 'purify'
  | 'guard'
  | 'coverFront'
  | 'moveFront'
  | 'moveBack';

export const ACTION_TARGET: Record<ActionKind, TargetKind> = {
  attack: 'enemy',
  heavyBlow: 'enemy',
  trip: 'enemy',
  assault: 'enemy',
  taunt: 'enemy',
  aimedShot: 'enemy',
  doubleShot: 'enemy',
  interruptShot: 'enemy',
  slowArrow: 'enemy',
  fireAttack: 'enemy',
  waterAttack: 'enemy',
  windAttack: 'enemy',
  earthAttack: 'enemy',
  lightAttack: 'enemy',
  aoe: 'enemy',
  mend: 'ally',
  heal: 'ally',
  prayer: 'ally',
  purify: 'enemy',
  guard: 'self',
  coverFront: 'ally',
  moveFront: 'self',
  moveBack: 'self',
};

export interface GambitRule {
  when: GambitCondition;
  then: ActionKind;
}

// The conditions an action may be paired with when the target kind alone would allow more. Provisional (仮).
const ACTION_CONDITIONS: Partial<Record<ActionKind, readonly ConditionKind[]>> = {
  // The area hit hurts every enemy, so a condition that only picks the one to fire at (a healer, a flyer) says
  // nothing about when to use it.
  aoe: ['enemyCountAtLeast', 'nearestEnemy'],
};

// Whether a condition and an action can be put in the same row: the condition must pick the kind of character the
// action is done to, and the action may narrow the conditions further.
export function pairAllowed(condition: ConditionKind, action: ActionKind): boolean {
  const conditions = ACTION_CONDITIONS[action];
  if (conditions) return conditions.includes(condition);
  return CONDITION_TARGET[condition] === ACTION_TARGET[action];
}

// The skills only one class carries. Every other action is open to all three classes.
const MAGE_SKILLS: readonly ActionKind[] = [
  'aoe',
  'mend',
  'fireAttack',
  'waterAttack',
  'windAttack',
  'earthAttack',
  'lightAttack',
];
const SWORDSMAN_SKILLS: readonly ActionKind[] = ['coverFront', 'taunt', 'heavyBlow', 'trip', 'assault'];
const ARCHER_SKILLS: readonly ActionKind[] = ['aimedShot', 'doubleShot', 'interruptShot', 'slowArrow'];
const CLERIC_SKILLS: readonly ActionKind[] = ['heal', 'prayer', 'purify'];

export function actionAllowed(classKind: ClassKind, action: ActionKind): boolean {
  if (MAGE_SKILLS.includes(action)) return classKind === 'mage';
  if (SWORDSMAN_SKILLS.includes(action)) return classKind === 'swordsman';
  if (ARCHER_SKILLS.includes(action)) return classKind === 'archer';
  if (CLERIC_SKILLS.includes(action)) return classKind === 'cleric';
  return true;
}

// The actions every class carries. The rest are the class skills above, which a member learns through mastery.
// Provisional (仮).
export const COMMON_ACTIONS: readonly ActionKind[] = ['attack', 'guard', 'moveFront', 'moveBack'];

// The pool an action spends and the amount, gathered in one table. The battle spends it and the rule reader skips a
// row it cannot pay for. Everything here is provisional (仮).
export interface ActionCost {
  pool: 'mp' | 'spirit';
  amount: number;
}

export const ACTION_COST: Partial<Record<ActionKind, ActionCost>> = {
  aoe: { pool: 'mp', amount: AOE_TUNE.mpCost },
  fireAttack: { pool: 'mp', amount: BATTLE_TUNE.elementMpCost },
  waterAttack: { pool: 'mp', amount: BATTLE_TUNE.elementMpCost },
  windAttack: { pool: 'mp', amount: BATTLE_TUNE.elementMpCost },
  earthAttack: { pool: 'mp', amount: BATTLE_TUNE.elementMpCost },
  lightAttack: { pool: 'mp', amount: BATTLE_TUNE.elementMpCost },
  mend: { pool: 'mp', amount: BATTLE_TUNE.mendMpCost },
  heal: { pool: 'mp', amount: CLERIC_TUNE.healMpCost },
  prayer: { pool: 'mp', amount: CLERIC_TUNE.wardMpCost },
  purify: { pool: 'mp', amount: CLERIC_TUNE.purifyMpCost },
  taunt: { pool: 'spirit', amount: BATTLE_TUNE.tauntSpiritCost },
  heavyBlow: { pool: 'spirit', amount: BATTLE_TUNE.heavyBlowSpiritCost },
  trip: { pool: 'spirit', amount: TRIP_TUNE.spiritCost },
  assault: { pool: 'spirit', amount: ASSAULT_TUNE.spiritCost },
  aimedShot: { pool: 'spirit', amount: BATTLE_TUNE.aimedShotSpiritCost },
  doubleShot: { pool: 'spirit', amount: BATTLE_TUNE.doubleShotSpiritCost },
  interruptShot: { pool: 'spirit', amount: INTERRUPT_TUNE.spiritCost },
  slowArrow: { pool: 'spirit', amount: SLOW_TUNE.spiritCost },
};

// Whether the character can pay the action's cost now.
export function actionAffordable(action: ActionKind, actor: { mp: number; spirit: number }): boolean {
  const cost = ACTION_COST[action];
  return cost === undefined || actor[cost.pool] >= cost.amount;
}

// Whether the class can run the action every time the rule holds, without a pool or a target making it fall back.
export function actionAlwaysExecutable(classKind: ClassKind, action: ActionKind): boolean {
  return actionAllowed(classKind, action) && ACTION_COST[action] === undefined;
}

// Whether the condition picks a character every time the character acts while a battle is running. "Always itself"
// does. A nearest-enemy condition depends on an enemy the action reaches, so the dead-row check reads it with the
// action's reach instead of here.
const ALWAYS_HOLDS: Record<ConditionKind, boolean> = {
  nearestEnemy: false,
  enemyCountAtLeast: false,
  lowestHpEnemy: false,
  healerEnemy: false,
  flyingEnemy: false,
  backRowEnemy: false,
  toughEnemy: false,
  castingEnemy: false,
  enemyWeakTo: false,
  enemyTargetingSelf: false,
  enemyTargetingAlly: false,
  allyHpBelow: false,
  frontAlly: false,
  selfHpBelow: false,
  alwaysSelf: true,
};

export function conditionAlwaysHolds(condition: GambitCondition): boolean {
  return ALWAYS_HOLDS[condition.kind];
}

export type GambitSet = Record<ClassKind, readonly GambitRule[]>;

export type LogicId = 'naive' | 'flying' | 'healer' | 'tough' | 'horde' | 'guard' | 'jack' | 'focus' | 'elements';

const NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };
const LOWEST: GambitRule = { when: { kind: 'lowestHpEnemy' }, then: 'attack' };
const GUARD_SELF: GambitRule = { when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'guard' };
const BACK_OFF: GambitRule = { when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'moveBack' };
const HIT_FLYING: GambitRule = { when: { kind: 'flyingEnemy' }, then: 'attack' };
const HIT_HEALER: GambitRule = { when: { kind: 'healerEnemy' }, then: 'attack' };
const HIT_TOUGH: GambitRule = { when: { kind: 'toughEnemy' }, then: 'attack' };
const AOE_CROWD: GambitRule = {
  when: { kind: 'enemyCountAtLeast', count: GAMBIT_TUNE.enemyCountDefault },
  then: 'aoe',
};
const AOE_NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'aoe' };
const MEND_LOW: GambitRule = { when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'mend' };
const WEAK_TO_FIRE: GambitRule = { when: { kind: 'enemyWeakTo', element: 'fire' }, then: 'fireAttack' };
const WEAK_TO_LIGHT: GambitRule = { when: { kind: 'enemyWeakTo', element: 'light' }, then: 'lightAttack' };
const HEAL_LOW: GambitRule = { when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'heal' };
const PURIFY_DARK: GambitRule = { when: { kind: 'enemyWeakTo', element: 'light' }, then: 'purify' };

// The nine sets the comparison runs. Each character carries at most GAMBIT_TUNE.slots rules, so a set has to
// choose which answers to bring: the archer's flying and healer, the mage's tough and horde, the swordsman's guard,
// the cleric's heal and light.
export const GAMBITS: Record<LogicId, GambitSet> = {
  // Everyone hits the nearest enemy: the set with no answer at all.
  naive: {
    swordsman: [NEAREST],
    archer: [NEAREST],
    mage: [NEAREST],
    cleric: [NEAREST],
  },
  // The archer brings down a flying enemy; the mage opens a tough one.
  flying: {
    swordsman: [NEAREST],
    archer: [HIT_FLYING, NEAREST],
    mage: [HIT_TOUGH, NEAREST],
    cleric: [NEAREST],
  },
  // The archer and the mage take the healer out first; the cleric keeps the party standing.
  healer: {
    swordsman: [GUARD_SELF, NEAREST],
    archer: [HIT_HEALER, HIT_FLYING, NEAREST],
    mage: [HIT_HEALER, HIT_TOUGH, NEAREST],
    cleric: [HEAL_LOW, NEAREST],
  },
  // The mage carries the tough answer; the swordsman finishes the weakest reachable enemy.
  tough: {
    swordsman: [LOWEST, GUARD_SELF, NEAREST],
    archer: [HIT_FLYING, NEAREST],
    mage: [HIT_TOUGH, NEAREST],
    cleric: [PURIFY_DARK, NEAREST],
  },
  // The mage's area hit leads, with the healer and the tough answer behind it.
  horde: {
    swordsman: [NEAREST],
    archer: [HIT_HEALER, NEAREST],
    mage: [AOE_CROWD, HIT_TOUGH, NEAREST],
    cleric: [NEAREST],
  },
  // Everyone spends a rule on staying alive: the swordsman guards, the archer steps back, the mage mends, the cleric
  // heals.
  guard: {
    swordsman: [
      GUARD_SELF,
      { when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'coverFront' },
      NEAREST,
    ],
    archer: [BACK_OFF, HIT_HEALER, NEAREST],
    mage: [MEND_LOW, HIT_TOUGH, NEAREST],
    cleric: [HEAL_LOW, NEAREST],
  },
  // A little of everything, spread over the party: no class carries a full answer.
  jack: {
    swordsman: [GUARD_SELF, NEAREST],
    archer: [HIT_FLYING, HIT_HEALER, NEAREST],
    mage: [AOE_NEAREST, HIT_TOUGH, NEAREST],
    cleric: [HEAL_LOW, PURIFY_DARK, NEAREST],
  },
  // Everyone finishes the weakest enemy, so a wounded enemy does not get another turn.
  focus: {
    swordsman: [GUARD_SELF, LOWEST],
    archer: [HIT_HEALER, LOWEST],
    mage: [HIT_TOUGH, LOWEST],
    cleric: [HEAL_LOW, LOWEST],
  },
  // The mage matches the attribute; the swordsman and the archer finish the weakest, so the set stays a forest
  // specialist instead of a universal one. The other skills are left to the builder and the unit tests.
  elements: {
    swordsman: [GUARD_SELF, LOWEST],
    archer: [HIT_HEALER, LOWEST],
    mage: [WEAK_TO_FIRE, WEAK_TO_LIGHT, NEAREST],
    cleric: [PURIFY_DARK, NEAREST],
  },
};

export const LOGIC_IDS: readonly LogicId[] = [
  'naive',
  'flying',
  'healer',
  'tough',
  'horde',
  'guard',
  'jack',
  'focus',
  'elements',
];

import type { OmenKind } from './types.ts';

// The party's one retreat row, evaluated between floors. It is a table like the character rules, so a later part can
// add a condition without touching the dive loop.
export type RetreatConditionKind =
  | 'never'
  | 'reachedFloor'
  | 'allyFell'
  | 'allyHpBelow'
  | 'anyAllyHpBelow'
  | 'mageMpBelow'
  | 'carryAtLeast'
  | 'nextFloorOmen';

export type RetreatCondition =
  | { kind: 'never' } // go as far as the party can
  | { kind: 'reachedFloor'; floor: number } // the floor just cleared is this number (1-based)
  | { kind: 'allyFell' } // any ally is down
  | { kind: 'allyHpBelow'; pct: number } // the party's total HP is at or below this share of its max
  | { kind: 'anyAllyHpBelow'; pct: number } // one living ally's HP is at or below this share of its max
  | { kind: 'mageMpBelow'; pct: number } // the mage's MP is at or below this share of its max
  | { kind: 'carryAtLeast'; pct: number } // the dive's load is at or above this share of its capacity; full once a gain stayed behind
  | { kind: 'nextFloorOmen'; omen: OmenKind }; // the floor about to be entered reads as this omen

export interface RetreatRule {
  when: RetreatCondition;
}

export const RETREAT_KINDS: readonly RetreatConditionKind[] = [
  'never',
  'reachedFloor',
  'allyFell',
  'allyHpBelow',
  'anyAllyHpBelow',
  'mageMpBelow',
  'carryAtLeast',
  'nextFloorOmen',
];

export const DEFAULT_RETREAT: RetreatRule = { when: { kind: 'never' } };

// The row a new dive starts with: the party comes home once an ally is down. A player may change or remove it.
// Everything here is provisional (仮).
export const INITIAL_RETREAT: RetreatRule = { when: { kind: 'allyFell' } };
