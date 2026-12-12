import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import type { GambitRule } from '../../src/data/gambits.ts';
import {
  actionGroups,
  conditionChoices,
  conditionKey,
  ruleRowsModel,
  type RuleTextInput,
} from '../../src/ui/screens/rules.ts';

const text: RuleTextInput = {
  opponents: [],
  conditionFresh: () => false,
  actionFresh: () => false,
};

test('the condition picker folds each number into its own choice, keeping a saved value the table lacks', () => {
  const choices = conditionChoices(
    { kind: 'enemyCountAtLeast', count: 5 },
    ['enemyCountAtLeast', 'enemyWeakTo', 'allyHpBelow', 'nearestEnemy'],
    ['fire', 'water'],
  );
  expect(choices.map(conditionKey)).toEqual([
    'enemyCountAtLeast:2',
    'enemyCountAtLeast:3',
    'enemyCountAtLeast:4',
    'enemyCountAtLeast:5',
    'enemyWeakTo:fire',
    'enemyWeakTo:water',
    'allyHpBelow:25',
    'allyHpBelow:30',
    'allyHpBelow:50',
    'allyHpBelow:75',
    'nearestEnemy',
  ]);
});

test('the action picker puts the member skills before the common actions', () => {
  expect(actionGroups(['attack', 'doubleShot', 'guard', 'moveFront'])).toEqual([
    { key: 'builder.skillGroup', kinds: ['doubleShot'] },
    { key: 'builder.commonGroup', kinds: ['attack', 'guard', 'moveFront'] },
  ]);
  expect(actionGroups(['attack', 'guard'])).toEqual([{ key: 'builder.commonGroup', kinds: ['attack', 'guard'] }]);
  expect(actionGroups([])).toEqual([]);
});

test('a rule under one that always holds is never read, and its row shows the line that stops it', () => {
  const rules: GambitRule[] = [
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
    { when: { kind: 'flyingEnemy' }, then: 'attack' },
  ];
  const rows = ruleRowsModel({ rules, classKind: 'swordsman', slotCount: 3, text });
  expect(rows.map(row => row.dead)).toEqual([
    null,
    { kind: 'blockedByAlways', line: 1 },
    { kind: 'blockedByAlways', line: 1 },
  ]);
  expect(rows.map(row => row.fallthrough)).toEqual([false, true, true]);
  expect(rows.map(row => row.upDisabled)).toEqual([true, false, false]);
  expect(rows.map(row => row.downDisabled)).toEqual([false, false, true]);
  expect(rows[0]?.sentence).toBe(`${t('condition.nearestEnemy')} ${t('builder.ruleArrow')} ${t('action.attack')}`);
});

test('a rule that repeats the one above says which line it repeats', () => {
  const guard: GambitRule = { when: { kind: 'selfHpBelow', pct: 50 }, then: 'guard' };
  const rows = ruleRowsModel({
    rules: [guard, { ...guard, when: { ...guard.when } }],
    classKind: 'swordsman',
    slotCount: 2,
    text,
  });
  expect(rows[1]?.dead).toEqual({ kind: 'sameAsAbove', line: 1 });
});
