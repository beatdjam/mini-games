import { expect, test } from 'vitest';
import { LANG } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import '../../src/i18n/en.ts';
import type { ActionKind, GambitCondition } from '../../src/data/gambits.ts';
import {
  AOE_TUNE,
  ASSAULT_TUNE,
  BATTLE_TUNE,
  INTERRUPT_TUNE,
  SLOW_TUNE,
  TAUNT_TUNE,
  TRIP_TUNE,
} from '../../src/data/tune.ts';
import { describeAction, describeCondition } from '../../src/ui/describe.ts';
import { aoeShare } from '../../src/logic/battle.ts';
import { ACTION_KINDS, CONDITION_KINDS, makeCondition } from '../../src/ui/save.ts';

test('every condition and action has an explanation in both languages', () => {
  for (const kind of CONDITION_KINDS) {
    expect(LANG.ja.ui[`condition.desc.${kind}`]).toBeTruthy();
    expect(LANG.en.ui[`condition.desc.${kind}`]).toBeTruthy();
  }
  for (const kind of ACTION_KINDS) {
    expect(LANG.ja.ui[`action.desc.${kind}`]).toBeTruthy();
    expect(LANG.en.ui[`action.desc.${kind}`]).toBeTruthy();
  }
});

test('each explanation is filled in for its own condition and action', () => {
  for (const kind of CONDITION_KINDS) {
    const condition = makeCondition(kind, { kind: 'nearestEnemy' });
    const text = describeCondition(condition);
    expect(text).not.toBe(`condition.desc.${kind}`);
    expect(text.length).toBeGreaterThan(0);
  }
  for (const action of ACTION_KINDS) {
    const text = describeAction(action);
    expect(text).not.toBe(`action.desc.${action}`);
    expect(text.length).toBeGreaterThan(0);
  }
});

test('the numbers in the explanations are the tune table values', () => {
  expect(describeCondition({ kind: 'allyHpBelow', pct: 25 })).toContain('25%');
  expect(describeCondition({ kind: 'enemyWeakTo', element: 'fire' })).toContain('火');

  const checks: [ActionKind, number][] = [
    ['aoe', AOE_TUNE.mpCost],
    ['guard', BATTLE_TUNE.guardTakenMul],
    ['taunt', TAUNT_TUNE.sec],
    ['taunt', BATTLE_TUNE.tauntSpiritCost],
    ['heavyBlow', BATTLE_TUNE.heavyBlowSpiritCost],
    ['heavyBlow', BATTLE_TUNE.heavyBlowMul],
    ['trip', TRIP_TUNE.spiritCost],
    ['trip', TRIP_TUNE.castDelaySec],
    ['assault', ASSAULT_TUNE.spiritCost],
    ['aimedShot', BATTLE_TUNE.aimedShotSpiritCost],
    ['aimedShot', BATTLE_TUNE.aimedShotMul],
    ['doubleShot', BATTLE_TUNE.doubleShotSpiritCost],
    ['doubleShot', BATTLE_TUNE.doubleShotMul],
    ['interruptShot', INTERRUPT_TUNE.spiritCost],
    ['slowArrow', SLOW_TUNE.spiritCost],
    ['slowArrow', SLOW_TUNE.sec],
    ['slowArrow', SLOW_TUNE.gaugeMul],
    ['fireAttack', BATTLE_TUNE.elementMpCost],
    ['mend', BATTLE_TUNE.mendMpCost],
  ];
  for (const [action, value] of checks) expect(describeAction(action)).toContain(String(value));
  expect(describeAction('mend')).toContain(String(Math.round(BATTLE_TUNE.mendHealRatio * 100)));
});

test('the area hit explanation shows the share for the current enemy count', () => {
  const six = describeAction('aoe', 6);
  expect(six).toContain('6体');
  expect(six).toContain(String(Number(aoeShare(6).toFixed(2))));
  expect(describeAction('aoe')).not.toContain('今の相手');
});

// A small guard: the type of a condition is enough for a plain one, and the value ones carry their value.
const plain: GambitCondition = { kind: 'nearestEnemy' };
test('a condition without a value has a plain sentence', () => {
  expect(describeCondition(plain)).toContain(tText('condition.desc.nearestEnemy'));
});

function tText(key: string): string {
  const text = LANG.ja.ui[key];
  return typeof text === 'string' ? text : '';
}
