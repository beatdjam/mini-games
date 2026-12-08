// The gambits: a list of rules a character reads from the top, using the first one that holds. The conditions and
// the actions are tables, so a later part can add one without touching the battle loop.
import { GAMBIT_TUNE } from './tune.ts';
import type { ClassKind } from './types.ts';

export type ConditionKind =
  'enemyExists' | 'flyingExists' | 'healerExists' | 'toughExists' | 'hordeExists' | 'allyHpBelow' | 'selfHpBelow';

export type GambitCondition =
  | { kind: 'enemyExists' }
  | { kind: 'flyingExists' }
  | { kind: 'healerExists' }
  | { kind: 'toughExists' }
  | { kind: 'hordeExists' }
  | { kind: 'allyHpBelow'; pct: number } // a living ally (the character included) is below this share of its max HP
  | { kind: 'selfHpBelow'; pct: number }; // the character itself is below this share of its max HP

export type ActionKind =
  'attackNearest' | 'attackFlying' | 'attackHealer' | 'attackLowestHp' | 'aoe' | 'moveFront' | 'moveBack' | 'guard';

export interface GambitRule {
  when: GambitCondition;
  then: ActionKind;
}

export type GambitSet = Record<ClassKind, readonly GambitRule[]>;

export type LogicId = 'naive' | 'flying' | 'smart';

const NAIVE_RULES: readonly GambitRule[] = [{ when: { kind: 'enemyExists' }, then: 'attackNearest' }];

// The three sets the comparison runs. `naive` hits the nearest enemy with everyone; `flying` only adds the
// archer's answer to a flying enemy; `smart` also sends the archer after the healer, the mage into a horde and
// the swordsmen away from a tough body's guard.
export const GAMBITS: Record<LogicId, GambitSet> = {
  naive: {
    swordsman: NAIVE_RULES,
    archer: NAIVE_RULES,
    mage: NAIVE_RULES,
  },
  flying: {
    swordsman: NAIVE_RULES,
    archer: [
      { when: { kind: 'flyingExists' }, then: 'attackFlying' },
      { when: { kind: 'enemyExists' }, then: 'attackNearest' },
    ],
    mage: NAIVE_RULES,
  },
  smart: {
    swordsman: [
      { when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'guard' },
      { when: { kind: 'toughExists' }, then: 'attackLowestHp' },
      { when: { kind: 'enemyExists' }, then: 'attackNearest' },
    ],
    archer: [
      { when: { kind: 'flyingExists' }, then: 'attackFlying' },
      { when: { kind: 'healerExists' }, then: 'attackHealer' },
      { when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'moveBack' },
      { when: { kind: 'enemyExists' }, then: 'attackNearest' },
    ],
    mage: [
      { when: { kind: 'hordeExists' }, then: 'aoe' },
      { when: { kind: 'healerExists' }, then: 'attackHealer' },
      { when: { kind: 'toughExists' }, then: 'attackNearest' },
      { when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'guard' },
      { when: { kind: 'enemyExists' }, then: 'attackNearest' },
    ],
  },
};

export const LOGIC_IDS: readonly LogicId[] = ['naive', 'flying', 'smart'];
