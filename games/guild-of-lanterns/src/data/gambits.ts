// The gambits: a list of rules a character reads from the top, using the first one that holds. The conditions and
// the actions are tables, so a later part can add one without touching the battle loop.
import { GAMBIT_TUNE } from './tune.ts';
import type { ClassKind, Element } from './types.ts';

export type ConditionKind =
  | 'enemyExists'
  | 'flyingExists'
  | 'healerExists'
  | 'toughExists'
  | 'hordeExists'
  | 'enemyWeakTo'
  | 'allyHpBelow'
  | 'selfHpBelow'
  | 'frontAlliesAtMost'
  | 'selfInFront'
  | 'noReachableEnemy'
  | 'allyTargeted'
  | 'castingExists'
  | 'selfResourceAtLeast';

export type GambitCondition =
  | { kind: 'enemyExists' }
  | { kind: 'flyingExists' }
  | { kind: 'healerExists' }
  | { kind: 'toughExists' }
  | { kind: 'hordeExists' }
  | { kind: 'enemyWeakTo'; element: Element } // a living enemy is weak to this attribute
  | { kind: 'allyHpBelow'; pct: number } // a living ally (the character included) is below this share of its max HP
  | { kind: 'selfHpBelow'; pct: number } // the character itself is below this share of its max HP
  | { kind: 'frontAlliesAtMost'; count: number } // living allies in the front row are this many or fewer
  | { kind: 'selfInFront' } // the character itself is alive in the front row
  | { kind: 'noReachableEnemy' } // no living enemy is inside the character's reach
  | { kind: 'allyTargeted' } // a living ally was aimed at by an enemy since its last action
  | { kind: 'castingExists' } // a living enemy is casting or charging an action
  | { kind: 'selfResourceAtLeast'; pct: number }; // the character's MP or spirit is at or above this share of its max

export type ActionKind =
  | 'attackNearest'
  | 'attackFlying'
  | 'attackHealer'
  | 'attackTough'
  | 'attackLowestHp'
  | 'aoe'
  | 'moveFront'
  | 'moveBack'
  | 'guard'
  | 'coverFront'
  | 'taunt'
  | 'heavyBlow'
  | 'trip'
  | 'assault'
  | 'aimedShot'
  | 'doubleShot'
  | 'interruptShot'
  | 'slowArrow'
  | 'fireAttack'
  | 'waterAttack'
  | 'windAttack'
  | 'earthAttack'
  | 'lightAttack'
  | 'mend';

export interface GambitRule {
  when: GambitCondition;
  then: ActionKind;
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

export function actionAllowed(classKind: ClassKind, action: ActionKind): boolean {
  if (MAGE_SKILLS.includes(action)) return classKind === 'mage';
  if (SWORDSMAN_SKILLS.includes(action)) return classKind === 'swordsman';
  if (ARCHER_SKILLS.includes(action)) return classKind === 'archer';
  return true;
}

// The pool an action spends. When the pool is short, the battle falls back to the nearest enemy instead, so a rule
// with such an action does not always stop the list.
const ACTION_POOL: Partial<Record<ActionKind, 'mp' | 'spirit'>> = {
  aoe: 'mp',
  fireAttack: 'mp',
  waterAttack: 'mp',
  windAttack: 'mp',
  earthAttack: 'mp',
  lightAttack: 'mp',
  mend: 'mp',
  taunt: 'spirit',
  heavyBlow: 'spirit',
  trip: 'spirit',
  assault: 'spirit',
  aimedShot: 'spirit',
  doubleShot: 'spirit',
  interruptShot: 'spirit',
  slowArrow: 'spirit',
};

// Whether the class can run the action every time the rule holds, without a pool or a target making it fall back.
export function actionAlwaysExecutable(classKind: ClassKind, action: ActionKind): boolean {
  return actionAllowed(classKind, action) && ACTION_POOL[action] === undefined;
}

// Whether a condition holds every time the character acts while a battle is running. "An enemy is there" does: the
// battle ends when none is left. The others depend on the party or the enemies, so a rule with them may be passed by.
const ALWAYS_HOLDS: Record<ConditionKind, boolean> = {
  enemyExists: true,
  flyingExists: false,
  healerExists: false,
  toughExists: false,
  hordeExists: false,
  enemyWeakTo: false,
  allyHpBelow: false,
  selfHpBelow: false,
  frontAlliesAtMost: false,
  selfInFront: false,
  noReachableEnemy: false,
  allyTargeted: false,
  castingExists: false,
  selfResourceAtLeast: false,
};

export function conditionAlwaysHolds(condition: GambitCondition): boolean {
  return ALWAYS_HOLDS[condition.kind];
}

export type GambitSet = Record<ClassKind, readonly GambitRule[]>;

export type LogicId = 'naive' | 'flying' | 'healer' | 'tough' | 'horde' | 'guard' | 'jack' | 'focus' | 'elements';

const NEAREST: GambitRule = { when: { kind: 'enemyExists' }, then: 'attackNearest' };
const LOWEST: GambitRule = { when: { kind: 'enemyExists' }, then: 'attackLowestHp' };
const GUARD_SELF: GambitRule = { when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'guard' };
const GUARD_ALLY: GambitRule = { when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'guard' };
const BACK_OFF: GambitRule = { when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'moveBack' };
const HIT_FLYING: GambitRule = { when: { kind: 'flyingExists' }, then: 'attackFlying' };
const HIT_HEALER: GambitRule = { when: { kind: 'healerExists' }, then: 'attackHealer' };
const HIT_TOUGH: GambitRule = { when: { kind: 'toughExists' }, then: 'attackTough' };
const HIT_HORDE: GambitRule = { when: { kind: 'hordeExists' }, then: 'aoe' };
const WEAK_TO_FIRE: GambitRule = { when: { kind: 'enemyWeakTo', element: 'fire' }, then: 'fireAttack' };
const WEAK_TO_LIGHT: GambitRule = { when: { kind: 'enemyWeakTo', element: 'light' }, then: 'lightAttack' };

// The nine sets the comparison runs. Each character carries at most GAMBIT_TUNE.slots rules, so a set has to
// choose which answers to bring: the archer's flying and healer, the mage's tough and horde, the swordsman's guard.
export const GAMBITS: Record<LogicId, GambitSet> = {
  // Everyone hits the nearest enemy: the set with no answer at all.
  naive: {
    swordsman: [NEAREST],
    archer: [NEAREST],
    mage: [NEAREST],
  },
  // The archer brings down a flying enemy; the mage opens a tough one.
  flying: {
    swordsman: [NEAREST],
    archer: [HIT_FLYING, NEAREST],
    mage: [HIT_TOUGH, NEAREST],
  },
  // The archer and the mage take the healer out first.
  healer: {
    swordsman: [GUARD_SELF, NEAREST],
    archer: [HIT_HEALER, HIT_FLYING, NEAREST],
    mage: [HIT_HEALER, HIT_TOUGH, NEAREST],
  },
  // The mage carries the tough answer; the swordsman finishes the weakest reachable enemy.
  tough: {
    swordsman: [LOWEST, GUARD_SELF, NEAREST],
    archer: [HIT_FLYING, NEAREST],
    mage: [HIT_TOUGH, NEAREST],
  },
  // The mage's area hit leads, with the healer and the tough answer behind it.
  horde: {
    swordsman: [NEAREST],
    archer: [HIT_HEALER, NEAREST],
    mage: [HIT_HORDE, HIT_TOUGH, NEAREST],
  },
  // Everyone spends a rule on staying alive: the swordsman and the mage guard, the archer steps back.
  guard: {
    swordsman: [GUARD_SELF, GUARD_ALLY, NEAREST],
    archer: [BACK_OFF, HIT_HEALER, NEAREST],
    mage: [GUARD_ALLY, HIT_TOUGH, NEAREST],
  },
  // A little of everything, spread over the party: no class carries a full answer.
  jack: {
    swordsman: [GUARD_SELF, NEAREST],
    archer: [HIT_FLYING, HIT_HEALER, NEAREST],
    mage: [HIT_HORDE, HIT_TOUGH, NEAREST],
  },
  // Everyone finishes the weakest enemy, so a wounded enemy does not get another turn.
  focus: {
    swordsman: [GUARD_SELF, LOWEST],
    archer: [HIT_HEALER, LOWEST],
    mage: [HIT_TOUGH, LOWEST],
  },
  // The mage matches the attribute; the swordsman and the archer finish the weakest, so the set stays a forest
  // specialist instead of a universal one. The other skills are left to the builder and the unit tests.
  elements: {
    swordsman: [GUARD_SELF, LOWEST],
    archer: [HIT_HEALER, LOWEST],
    mage: [WEAK_TO_FIRE, WEAK_TO_LIGHT, NEAREST],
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

// The party's one retreat row, evaluated between floors. It is a table like the character rules, so a later part can
// add a condition without touching the dive loop.
export type RetreatConditionKind = 'never' | 'reachedFloor' | 'allyFell' | 'allyHpBelow' | 'mageMpBelow';

export type RetreatCondition =
  | { kind: 'never' } // go as far as the party can
  | { kind: 'reachedFloor'; floor: number } // the next floor is this number (1-based)
  | { kind: 'allyFell' } // any ally is down
  | { kind: 'allyHpBelow'; pct: number } // the party's total HP is at or below this share of its max
  | { kind: 'mageMpBelow'; pct: number }; // the mage's MP is at or below this share of its max

export interface RetreatRule {
  when: RetreatCondition;
}

export const RETREAT_KINDS: readonly RetreatConditionKind[] = [
  'never',
  'reachedFloor',
  'allyFell',
  'allyHpBelow',
  'mageMpBelow',
];

export const DEFAULT_RETREAT: RetreatRule = { when: { kind: 'never' } };
