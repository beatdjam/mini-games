import { expect, test } from 'vitest';
import { chooseAction, conditionHolds, deadRules, type GambitActor } from '../../src/logic/gambit.ts';
import { GAMBITS, LOGIC_IDS, type GambitRule } from '../../src/data/gambits.ts';
import { GAMBIT_TUNE } from '../../src/data/tune.ts';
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
    targeted: false,
    casting: false,
  };
}

const self = actor(100, 100);
const ally = actor(100, 100);

const view = (enemies: readonly GambitActor[]) => ({ self, allies: [self, ally], enemies });

const FLYING = actor(40, 40, ['flying']);
const HEALER = actor(40, 40, ['healer']);
const PLAIN = actor(40, 40);

test('the first rule that holds is the one used', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'flyingExists' }, then: 'attackFlying' },
    { when: { kind: 'enemyExists' }, then: 'attackNearest' },
  ];
  expect(chooseAction(rules, view([FLYING]), 3)).toBe('attackFlying');
  expect(chooseAction(rules, view([PLAIN]), 3)).toBe('attackNearest');
});

test('a later rule does not win over an earlier one that holds', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'healerExists' }, then: 'attackHealer' },
    { when: { kind: 'enemyExists' }, then: 'attackNearest' },
  ];
  expect(chooseAction(rules, view([HEALER, PLAIN]), 3)).toBe('attackHealer');
});

test('the horde condition looks at the living count', () => {
  const rules: readonly GambitRule[] = [{ when: { kind: 'hordeExists' }, then: 'aoe' }];
  expect(chooseAction(rules, view([PLAIN, PLAIN, PLAIN]), 3)).toBe('aoe');
  expect(chooseAction(rules, view([PLAIN, PLAIN]), 3)).toBe('attackNearest');
});

test('the HP conditions compare against the named share', () => {
  const hurt = actor(20, 100);
  const rules: readonly GambitRule[] = [
    { when: { kind: 'selfHpBelow', pct: 30 }, then: 'guard' },
    { when: { kind: 'enemyExists' }, then: 'attackNearest' },
  ];
  const hurtView = { self: hurt, allies: [hurt, ally], enemies: [PLAIN] };
  expect(chooseAction(rules, hurtView, 3)).toBe('guard');
  expect(conditionHolds({ kind: 'allyHpBelow', pct: 30 }, hurtView, 3)).toBe(true);
  expect(conditionHolds({ kind: 'selfHpBelow', pct: 10 }, hurtView, 3)).toBe(false);
});

test('a dead enemy is not counted', () => {
  const dead = actor(0, 40, ['flying']);
  const rules: readonly GambitRule[] = [
    { when: { kind: 'flyingExists' }, then: 'attackFlying' },
    { when: { kind: 'enemyExists' }, then: 'attackNearest' },
  ];
  expect(chooseAction(rules, view([dead]), 3)).toBe('attackNearest');
});

test('rules past the slot count are never read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'selfHpBelow', pct: 0 }, then: 'guard' },
    { when: { kind: 'healerExists' }, then: 'attackHealer' },
    { when: { kind: 'flyingExists' }, then: 'moveBack' },
    { when: { kind: 'enemyExists' }, then: 'aoe' },
  ];
  // The fourth rule would hold, but only the first three slots are read, so the fallback wins.
  expect(chooseAction(rules, view([PLAIN]), 3)).toBe('attackNearest');
});

test('every comparison set fits the slot count', () => {
  const classes: readonly ClassKind[] = ['swordsman', 'archer', 'mage'];
  for (const logic of LOGIC_IDS) {
    for (const classKind of classes) {
      expect(GAMBITS[logic][classKind].length).toBeLessThanOrEqual(GAMBIT_TUNE.slots);
    }
  }
});

test('the front-row conditions count the living front allies', () => {
  const front = actor(100, 100);
  const back = actor(100, 100, [], 'back');
  const enemy = actor(40, 40);
  const both = { self: front, allies: [front, back], enemies: [enemy] };
  expect(conditionHolds({ kind: 'selfInFront' }, both, 3)).toBe(true);
  expect(conditionHolds({ kind: 'frontAlliesAtMost', count: 1 }, both, 3)).toBe(true);
  expect(conditionHolds({ kind: 'frontAlliesAtMost', count: 0 }, both, 3)).toBe(false);
  const backView = { self: back, allies: [front, back], enemies: [enemy] };
  expect(conditionHolds({ kind: 'selfInFront' }, backView, 3)).toBe(false);
});

test('the element weakness condition looks at the enemy attribute', () => {
  const wind = actor(40, 40, [], 'front', 1, 'melee', 'swordsman', 'wind');
  const water = actor(40, 40, [], 'front', 1, 'melee', 'swordsman', 'water');
  const mixed = { self, allies: [self], enemies: [wind, water] };
  expect(conditionHolds({ kind: 'enemyWeakTo', element: 'fire' }, mixed, 3)).toBe(true);
  expect(conditionHolds({ kind: 'enemyWeakTo', element: 'water' }, { self, allies: [self], enemies: [wind] }, 3)).toBe(
    false,
  );
});

test('the resource condition looks at spirit for a swordsman and MP for a mage', () => {
  const sword = actor(100, 100);
  sword.spirit = 20;
  sword.maxSpirit = 100;
  expect(
    conditionHolds({ kind: 'selfResourceAtLeast', pct: 30 }, { self: sword, allies: [sword], enemies: [] }, 3),
  ).toBe(false);
  const mage = actor(100, 100, [], 'back', 3, 'magic', 'mage');
  mage.mp = 30;
  mage.maxMp = 100;
  expect(conditionHolds({ kind: 'selfResourceAtLeast', pct: 30 }, { self: mage, allies: [mage], enemies: [] }, 3)).toBe(
    true,
  );
});

test('the targeted condition reads the aim mark', () => {
  const hitAlly = actor(100, 100);
  hitAlly.targeted = true;
  expect(conditionHolds({ kind: 'allyTargeted' }, { self, allies: [self, hitAlly], enemies: [] }, 3)).toBe(true);
  expect(conditionHolds({ kind: 'allyTargeted' }, { self, allies: [self], enemies: [] }, 3)).toBe(false);
});

test('the reach condition sees the rows and the reach', () => {
  const front = actor(100, 100);
  const back = actor(100, 100, [], 'back');
  const enemyFront = actor(40, 40);
  const enemyBack = actor(40, 40, [], 'back');
  expect(
    conditionHolds({ kind: 'noReachableEnemy' }, { self: front, allies: [front], enemies: [enemyFront, enemyBack] }, 3),
  ).toBe(false);
  // A swordsman in the back row reaches neither the front nor the back of the other side.
  expect(
    conditionHolds({ kind: 'noReachableEnemy' }, { self: back, allies: [back], enemies: [enemyFront, enemyBack] }, 3),
  ).toBe(true);
  // An archer reaches the back row from the back row.
  const archer = actor(100, 100, [], 'back', 3, 'ranged');
  expect(
    conditionHolds({ kind: 'noReachableEnemy' }, { self: archer, allies: [archer], enemies: [enemyBack] }, 3),
  ).toBe(false);
});

test('a rule under "an enemy is there -> nearest" is never read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'enemyExists' }, then: 'attackNearest' },
    { when: { kind: 'flyingExists' }, then: 'attackFlying' },
  ];
  expect(deadRules(rules, 'swordsman')).toEqual([null, { kind: 'blockedByAlways', line: 1 }]);
});

test('a rule under a HP condition can still be read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'selfHpBelow', pct: 50 }, then: 'guard' },
    { when: { kind: 'enemyExists' }, then: 'attackNearest' },
  ];
  expect(deadRules(rules, 'swordsman')).toEqual([null, null]);
});

test('a rule under an MP skill can still be read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'enemyExists' }, then: 'fireAttack' },
    { when: { kind: 'enemyExists' }, then: 'attackNearest' },
  ];
  expect(deadRules(rules, 'mage')).toEqual([null, null]);
});

test('a repeated condition and action is never read', () => {
  const rules: readonly GambitRule[] = [
    { when: { kind: 'flyingExists' }, then: 'attackFlying' },
    { when: { kind: 'flyingExists' }, then: 'attackFlying' },
  ];
  expect(deadRules(rules, 'archer')).toEqual([null, { kind: 'sameAsAbove', line: 1 }]);
});
