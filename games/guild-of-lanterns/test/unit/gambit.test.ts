import { expect, test } from 'vitest';
import { actionReaches, chooseRule, conditionTarget, deadRules, type GambitActor } from '../../src/logic/gambit.ts';
import {
  ACTION_TARGET,
  CONDITION_TARGET,
  GAMBITS,
  LOGIC_IDS,
  pairAllowed,
  type GambitRule,
} from '../../src/data/gambits.ts';
import { BATTLE_TUNE, GAMBIT_TUNE } from '../../src/data/tune.ts';
import type { AttackKind, ClassKind, Element, EnemyTrait, Row } from '../../src/data/types.ts';

function actor(
  hp: number,
  maxHp: number,
  traits: readonly EnemyTrait[] = [],
  row: Row = 'front',
  reach = 1,
  attack: AttackKind = 'melee',
  classKind: ClassKind = 'swordsman',
  element: Element | null = null,
): GambitActor {
  const mage = classKind === 'mage';
  return {
    classKind,
    hp,
    maxHp,
    mp: mage ? 100 : 0,
    maxMp: mage ? 100 : 0,
    spirit: mage ? 0 : 100,
    maxSpirit: mage ? 0 : 100,
    alive: hp > 0,
    row,
    traits,
    element,
    attack,
    reach,
    airborne: false,
    casting: false,
    aimTarget: null,
    aimStep: 0,
    actedStep: 0,
  };
}

const self = actor(100, 100);
const ally = actor(100, 100);

const view = (enemies: readonly GambitActor[]) => ({ self, allies: [self, ally], enemies });

const FLYING = actor(40, 40, ['flying']);
const HEALER = actor(40, 40, ['healer']);
const PLAIN = actor(40, 40);

test('a condition picks the one the action is aimed at', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'healerEnemy' }, then: 'attack' },
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
  ];
  const chosen = chooseRule(rules, view([HEALER, PLAIN]), 3);
  expect(chosen.action).toBe('attack');
  expect(chosen.target).toBe(HEALER);
  expect(chosen.rule).toBe(0);
});

test('a rule whose condition picks no one is passed over', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'healerEnemy' }, then: 'attack' },
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
  ];
  const chosen = chooseRule(rules, view([PLAIN]), 3);
  expect(chosen.rule).toBe(1);
  expect(chosen.target).toBe(PLAIN);
});

test('a rule whose chosen one is out of reach is passed over', () => {
  const front = actor(100, 100, [], 'front', 1, 'melee');
  const healerBack = actor(40, 40, ['healer'], 'back');
  const plainFront = actor(40, 40, [], 'front');
  const rules: readonly GambitRule[] = [
    { when: { kind: 'healerEnemy' }, then: 'attack' },
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
  ];
  const chosen = chooseRule(rules, { self: front, allies: [front], enemies: [plainFront, healerBack] }, 3);
  expect(chosen.rule).toBe(1);
  expect(chosen.target).toBe(plainFront);
});

test('a rule whose cost the character cannot pay is passed over', () => {
  const swordsman = actor(100, 100);
  swordsman.spirit = BATTLE_TUNE.tauntSpiritCost - 1;
  const rules: readonly GambitRule[] = [
    { when: { kind: 'nearestEnemy' }, then: 'taunt' },
    { when: { kind: 'alwaysSelf' }, then: 'guard' },
  ];
  const chosen = chooseRule(rules, { self: swordsman, allies: [swordsman], enemies: [PLAIN] }, 3);
  expect(chosen.action).toBe('guard');
  expect(chosen.rule).toBe(1);
});

test('a rule whose cost the character can pay is used', () => {
  const swordsman = actor(100, 100);
  swordsman.spirit = BATTLE_TUNE.tauntSpiritCost;
  const rules: readonly GambitRule[] = [
    { when: { kind: 'nearestEnemy' }, then: 'taunt' },
    { when: { kind: 'alwaysSelf' }, then: 'guard' },
  ];
  const chosen = chooseRule(rules, { self: swordsman, allies: [swordsman], enemies: [PLAIN] }, 3);
  expect(chosen.action).toBe('taunt');
  expect(chosen.rule).toBe(0);
});

test('the assault and the aimed shot reach past the front row but not a flyer', () => {
  const front = actor(100, 100, [], 'front', 1, 'melee');
  const back = actor(40, 40, [], 'back');
  const flyer = actor(40, 40, ['flying'], 'back');
  flyer.airborne = true;
  expect(actionReaches('assault', front, back)).toBe(true);
  expect(actionReaches('assault', front, flyer)).toBe(false);
  expect(actionReaches('attack', front, back)).toBe(false);
});

test('the nearest enemy is the front row first, then the back row', () => {
  const back = actor(40, 40, [], 'back');
  const front = actor(40, 40, [], 'front');
  expect(conditionTarget({ kind: 'nearestEnemy' }, view([back, front]))).toBe(front);
  expect(conditionTarget({ kind: 'nearestEnemy' }, view([back]))).toBe(back);
});

test('the enemy count selector asks for a number of living enemies and picks the nearest', () => {
  const back = actor(40, 40, [], 'back');
  const front = actor(40, 40, [], 'front');
  const dead = actor(0, 40, [], 'front');
  expect(conditionTarget({ kind: 'enemyCountAtLeast', count: 2 }, view([dead, back, front]))).toBe(front);
  expect(conditionTarget({ kind: 'enemyCountAtLeast', count: 3 }, view([dead, back, front]))).toBe(null);
  expect(conditionTarget({ kind: 'enemyCountAtLeast', count: 4 }, view([dead, back, front]))).toBe(null);
});

test('the lowest HP enemy breaks an HP tie toward the front row', () => {
  const front = actor(20, 40, [], 'front');
  const back = actor(20, 40, [], 'back');
  const higher = actor(35, 40, [], 'front');
  expect(conditionTarget({ kind: 'lowestHpEnemy' }, view([higher, back, front]))).toBe(front);
});

test('the trait selectors pick the living enemy with that trait', () => {
  const dead = actor(0, 40, ['flying']);
  expect(conditionTarget({ kind: 'flyingEnemy' }, view([PLAIN, dead, FLYING]))).toBe(FLYING);
  expect(conditionTarget({ kind: 'healerEnemy' }, view([PLAIN]))).toBe(null);
});

test('the back-row enemy selector picks a living enemy in the back row', () => {
  const back = actor(40, 40, [], 'back');
  const backLater = actor(10, 40, [], 'back');
  const dead = actor(0, 40, [], 'back');
  expect(conditionTarget({ kind: 'backRowEnemy' }, view([PLAIN, dead, back, backLater]))).toBe(back);
  expect(conditionTarget({ kind: 'backRowEnemy' }, view([PLAIN]))).toBe(null);
});

test('the attribute selector picks the weakest enemy the attribute beats', () => {
  const wind = actor(30, 40, [], 'front', 1, 'melee', 'swordsman', 'wind');
  const water = actor(10, 40, [], 'front', 1, 'melee', 'swordsman', 'water');
  const mixed = { self, allies: [self], enemies: [wind, water] };
  expect(conditionTarget({ kind: 'enemyWeakTo', element: 'fire' }, mixed)).toBe(wind);
  expect(conditionTarget({ kind: 'enemyWeakTo', element: 'light' }, mixed)).toBe(null);
});

test('the enemy aim selectors read which ally an enemy is aiming at', () => {
  const marksSelf = actor(40, 40);
  marksSelf.aimTarget = self;
  const marksAlly = actor(40, 40);
  marksAlly.aimTarget = ally;
  expect(conditionTarget({ kind: 'enemyTargetingSelf' }, view([marksAlly, marksSelf]))).toBe(marksSelf);
  expect(conditionTarget({ kind: 'enemyTargetingAlly' }, view([marksSelf, marksAlly]))).toBe(marksAlly);
  expect(conditionTarget({ kind: 'enemyTargetingSelf' }, view([marksAlly]))).toBe(null);
  const acted = { ...self, actedStep: 5 };
  const early = { ...marksSelf, aimTarget: acted, aimStep: 4 };
  const late = { ...marksSelf, aimTarget: acted, aimStep: 5 };
  const later = { self: acted, allies: [acted, ally], enemies: [early, late] };
  expect(conditionTarget({ kind: 'enemyTargetingSelf' }, later)).toBe(late);
  const earlyAlly = { ...marksAlly, aimStep: 4 };
  const lateAlly = { ...marksAlly, aimStep: 5 };
  const laterAlly = { self: acted, allies: [acted, ally], enemies: [earlyAlly, lateAlly] };
  expect(conditionTarget({ kind: 'enemyTargetingAlly' }, laterAlly)).toBe(lateAlly);
  expect(conditionTarget({ kind: 'enemyTargetingAlly' }, { ...laterAlly, enemies: [earlyAlly] })).toBe(null);
});

test('the self and ally selectors pick one character or none', () => {
  const hurt = actor(20, 100);
  const hurtView = { self: hurt, allies: [hurt, ally], enemies: [PLAIN] };
  expect(conditionTarget({ kind: 'selfHpBelow', pct: 30 }, hurtView)).toBe(hurt);
  expect(conditionTarget({ kind: 'selfHpBelow', pct: 10 }, hurtView)).toBe(null);
  expect(conditionTarget({ kind: 'alwaysSelf' }, hurtView)).toBe(hurt);
  expect(conditionTarget({ kind: 'allyHpBelow', pct: 30 }, hurtView)).toBe(hurt);
  expect(conditionTarget({ kind: 'allyHpBelow', pct: 10 }, hurtView)).toBe(null);
  expect(conditionTarget({ kind: 'frontAlly' }, hurtView)).toBe(hurt);
});

test('the front ally selector takes the lowest-HP living front ally', () => {
  const frontStrong = actor(90, 100, [], 'front');
  const frontWeak = actor(40, 100, [], 'front');
  const backWeak = actor(10, 100, [], 'back');
  const party = { self: frontStrong, allies: [frontStrong, frontWeak, backWeak], enemies: [PLAIN] };
  expect(conditionTarget({ kind: 'frontAlly' }, party)).toBe(frontWeak);
});

test('a condition and an action fit only when they name the same kind of character', () => {
  expect(pairAllowed('healerEnemy', 'attack')).toBe(true);
  expect(pairAllowed('allyHpBelow', 'mend')).toBe(true);
  expect(pairAllowed('allyHpBelow', 'heavyBlow')).toBe(false);
  expect(pairAllowed('selfHpBelow', 'guard')).toBe(true);
  expect(pairAllowed('nearestEnemy', 'guard')).toBe(false);
  expect(pairAllowed('enemyTargetingAlly', 'taunt')).toBe(true);
  expect(pairAllowed('alwaysSelf', 'taunt')).toBe(false);
  expect(ACTION_TARGET.mend).toBe('ally');
  expect(ACTION_TARGET.taunt).toBe('enemy');
  expect(CONDITION_TARGET.nearestEnemy).toBe('enemy');
});

test('the area hit pairs with the crowd and nearest-enemy conditions only', () => {
  expect(pairAllowed('enemyCountAtLeast', 'aoe')).toBe(true);
  expect(pairAllowed('nearestEnemy', 'aoe')).toBe(true);
  for (const kind of [
    'lowestHpEnemy',
    'healerEnemy',
    'flyingEnemy',
    'backRowEnemy',
    'toughEnemy',
    'castingEnemy',
    'enemyWeakTo',
    'enemyTargetingSelf',
    'enemyTargetingAlly',
    'allyHpBelow',
    'frontAlly',
    'selfHpBelow',
    'alwaysSelf',
  ] as const) {
    expect(pairAllowed(kind, 'aoe')).toBe(false);
  }
});

test('every comparison set fits the slot count and pairs its condition with a fitting action', () => {
  const classes: readonly ClassKind[] = ['swordsman', 'archer', 'mage', 'cleric'];
  for (const logic of LOGIC_IDS) {
    for (const classKind of classes) {
      const rules = GAMBITS[logic][classKind];
      expect(rules.length).toBeLessThanOrEqual(GAMBIT_TUNE.slots);
      for (const rule of rules) expect(pairAllowed(rule.when.kind, rule.then)).toBe(true);
    }
  }
});

test('rules past the slot count are never read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'selfHpBelow', pct: 0 }, then: 'guard' },
    { when: { kind: 'healerEnemy' }, then: 'attack' },
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
    { when: { kind: 'nearestEnemy' }, then: 'aoe' },
  ];
  // The fourth rule would hold, but only the first three slots are read, so the fallback wins.
  expect(chooseRule(rules, view([PLAIN]), 3).rule).toBe(null);
});

test('a rule under "nearest enemy -> attack" is never read when the attack reaches every enemy', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
  ];
  expect(deadRules(rules, 'archer')).toEqual([null, { kind: 'blockedByAlways', line: 1 }]);
});

test('a melee nearest-enemy row does not stop the rows below it', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
  ];
  expect(deadRules(rules, 'swordsman')).toEqual([null, null]);
});

test('the lowest-HP enemy is picked from the ones the action reaches', () => {
  const melee = actor(100, 100, [], 'front', 1, 'melee');
  const flying = actor(10, 40, ['flying'], 'front');
  flying.airborne = true;
  const low = actor(30, 40, [], 'front');
  const high = actor(50, 40, [], 'front');
  const chosen = chooseRule(
    [{ when: { kind: 'lowestHpEnemy' }, then: 'attack' }],
    { self: melee, allies: [melee], enemies: [flying, low, high] },
    3,
  );
  expect(chosen.rule).toBe(0);
  expect(chosen.target).toBe(low);
});

test('when no rule holds the fixed last row action moves', () => {
  const guard = chooseRule([], view([PLAIN]), 3, 'guard');
  expect(guard.action).toBe('guard');
  expect(guard.rule).toBe(null);
  expect(guard.target).toBe(self);

  const flying = actor(10, 40, ['flying'], 'front');
  flying.airborne = true;
  const plain = actor(50, 40, [], 'front');
  const attack = chooseRule([], { self, allies: [self], enemies: [flying, plain] }, 3, 'attack');
  expect(attack.action).toBe('attack');
  expect(attack.rule).toBe(null);
  expect(attack.target).toBe(plain);
});

test('a rule under a selector that may pick no one can still be read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'allyHpBelow', pct: 50 }, then: 'mend' },
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
  ];
  expect(deadRules(rules, 'mage')).toEqual([null, null]);
});

test('a rule under an MP skill can still be read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'enemyWeakTo', element: 'fire' }, then: 'fireAttack' },
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
  ];
  expect(deadRules(rules, 'mage')).toEqual([null, null]);
});

test('a repeated condition and action is never read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
  ];
  expect(deadRules(rules, 'archer')).toEqual([null, { kind: 'sameAsAbove', line: 1 }]);
});
