import { expect, test } from 'vitest';
import { LANG, t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import '../../src/i18n/en.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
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
import type { EnemyKind } from '../../src/data/types.ts';
import { describeAction, describeCondition, describeEnemy } from '../../src/ui/describe.ts';
import { aoeShare } from '../../src/logic/battle.ts';
import { elementMatchups } from '../../src/logic/elements.ts';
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

test('every enemy names its traits, its own move and the attributes that beat it', () => {
  for (const kind of Object.keys(ENEMIES) as EnemyKind[]) {
    const lines = describeEnemy(kind);
    const def = ENEMIES[kind];
    expect(lines.length, kind).toBeGreaterThan(0);
    if (def.traits.length || kind === 'brute' || kind === 'forestLord' || kind === 'storm') {
      expect(lines, kind).not.toContain(t('enemy.noTraits'));
    } else {
      expect(lines, kind).toContain(t('enemy.noTraits'));
    }
    const match = elementMatchups(def.element);
    if (match.strong.length) {
      const names = match.strong.map(element => t(`element.${element}`)).join(t('list.sep'));
      expect(lines, kind).toContain(t('enemy.weakTo', { elements: names }));
    }
  }
});

test('the enemy explanations are filled from the battle tune', () => {
  const harpy = describeEnemy('harpy').join(' ');
  expect(harpy).toContain(String(BATTLE_TUNE.flyingAirSec));
  expect(harpy).toContain(String(BATTLE_TUNE.flyingLandSec));
  expect(harpy).toContain(String(BATTLE_TUNE.archerFlyingMul));

  const shaman = describeEnemy('shaman').join(' ');
  expect(shaman).toContain(String(Math.round(BATTLE_TUNE.healerHpRatio * 100)));
  expect(shaman).toContain(String(BATTLE_TUNE.castSec));

  const golem = describeEnemy('golem').join(' ');
  expect(golem).toContain(String(BATTLE_TUNE.toughPhysicalMul));
  expect(golem).toContain(String(BATTLE_TUNE.toughMagicMul));
  expect(golem).toContain(String(BATTLE_TUNE.aimedShotToughMul));

  const brute = describeEnemy('brute').join(' ');
  expect(brute).toContain(String(BATTLE_TUNE.chargeSec));
  expect(brute).toContain(String(BATTLE_TUNE.bruteHeavyMul));

  const storm = describeEnemy('storm').join(' ');
  expect(storm).toContain(String(BATTLE_TUNE.castSec));
  expect(storm).toContain(String(BATTLE_TUNE.stormAreaMul));

  const forestLord = describeEnemy('forestLord').join(' ');
  expect(forestLord).toContain(String(BATTLE_TUNE.chargeSec));
  expect(forestLord).toContain(String(BATTLE_TUNE.forestLordHeavyMul));
  expect(forestLord).toContain(String(BATTLE_TUNE.forestLordChargeEvery));
  expect(forestLord).toContain(String(Math.round(BATTLE_TUNE.forestLordSummonHpRatio * 100)));
  expect(forestLord).toContain(String(BATTLE_TUNE.forestLordSummonWolves));
});

function tText(key: string): string {
  const text = LANG.ja.ui[key];
  return typeof text === 'string' ? text : '';
}
