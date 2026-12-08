import { expect, test } from 'vitest';
import { chooseAction, conditionHolds, type GambitActor } from '../../src/logic/gambit.ts';
import type { GambitRule } from '../../src/data/gambits.ts';
import type { EnemyTrait } from '../../src/data/types.ts';

function actor(hp: number, maxHp: number, traits: readonly EnemyTrait[] = []): GambitActor {
  return { hp, maxHp, alive: hp > 0, row: 'front', traits };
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
