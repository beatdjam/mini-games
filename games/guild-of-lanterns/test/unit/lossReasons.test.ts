import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { GAMBITS, type ActionKind, type ConditionKind, type GambitRule } from '../../src/data/gambits.ts';
import type { ClassKind } from '../../src/data/types.ts';
import {
  battleResult,
  createBattle,
  lossReasons,
  runBattle,
  stepBattle,
  type BattleHistory,
  type BattleHistoryEvent,
  type BattleResult,
  type BattleRun,
  type LossReasonMember,
} from '../../src/logic/battle.ts';
import { freshGuild } from '../fixtures.ts';
import { finishArenaMatch, startArenaBattle } from '../../src/logic/arena.ts';

const NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };

function runOut(run: BattleRun): BattleResult {
  while (!run.done) stepBattle(run);
  return battleResult(run);
}

function member(
  id: string,
  classKind: ClassKind,
  conditions: readonly ConditionKind[],
  actions: readonly ActionKind[],
): LossReasonMember {
  return { id, classKind, nameKey: `class.${classKind}`, conditions, actions };
}

function emptyHistory(): BattleHistory {
  return { events: [], skips: [], firstActionAt: {} };
}

function syntheticLoss(history: BattleHistory = emptyHistory(), extra: Partial<BattleResult> = {}): BattleResult {
  return {
    outcome: 'lose',
    sec: 10,
    steps: 100,
    allyHpRatio: 0,
    enemyHpRatio: 0.5,
    firstFallen: null,
    unusedRules: [],
    remainingEnemies: [],
    flyingBlocked: false,
    history,
    ...extra,
  };
}

function damageEvent(
  at: number,
  actorId: string,
  enemy: NonNullable<BattleHistoryEvent['actorEnemy']>,
  targetId: string,
  damage: number,
  move?: BattleHistoryEvent['move'],
): BattleHistoryEvent {
  return {
    at,
    actorId,
    actorSide: 'enemy',
    actorClass: null,
    actorEnemy: enemy,
    action: move === 'area' ? 'enemyArea' : 'enemyAttack',
    rule: null,
    ...(move ? { move } : {}),
    targets: [{ id: targetId, damage, heal: 0, effect: 'normal', crit: false }],
  };
}

function reasonText(key: string, params: Record<string, string | number>): string {
  return t(key, params);
}

test('the same seed gives the same battle result and the pinned summary stays unchanged', () => {
  const options = { encounter: 'field', seed: 0, level: 1, gambits: GAMBITS.naive } as const;
  const first = runBattle(options);
  const second = runBattle(options);
  expect(second).toEqual(first);
  expect(first.outcome).toBe('lose');
  expect(first.sec).toBe(24);
  expect(first.steps).toBe(240);
  expect(first.firstFallen?.id).toBe('swordsman-0');
  expect(first.firstFallen?.row).toBe('front');
  expect(first.firstFallen?.at).toBeCloseTo(6.8);
});

test('a big enemy blow is selected when it took a large share of the damage, and not otherwise', () => {
  const brute = runOut(
    createBattle({
      enemies: [{ kind: 'brute', row: 'front' }],
      seed: 1,
      level: 1,
      party: [{ classKind: 'swordsman', row: 'front' }],
      partyGambits: [[NEAREST]],
    }),
  );
  expect(brute.outcome).toBe('lose');
  const reasons = lossReasons(brute);
  const big = reasons.find(reason => reason.kind === 'bigHit');
  expect(big).toBeDefined();
  expect(big!.title.key).toBe('lossReason.bigHit.title');
  expect(big!.body.key).toBe('lossReason.bigHit.body');
  expect(reasonText(big!.body.key, big!.body.params)).toMatch(/\d/);
  expect(big!.atSec).toBeGreaterThan(0);

  const small = syntheticLoss({
    events: [damageEvent(1, 'grunt-0', 'grunt', 'swordsman-0', 5)],
    skips: [],
    firstActionAt: {},
  });
  expect(lossReasons(small).some(reason => reason.kind === 'bigHit')).toBe(false);

  const split = syntheticLoss({
    events: [
      damageEvent(1, 'brute-0', 'brute', 'swordsman-0', 20, 'heavyAttack'),
      damageEvent(2, 'grunt-0', 'grunt', 'swordsman-0', 20),
      damageEvent(3, 'wolf-0', 'wolf', 'swordsman-0', 20),
      damageEvent(4, 'harpy-0', 'harpy', 'swordsman-0', 20),
      damageEvent(5, 'shaman-0', 'shaman', 'swordsman-0', 20),
    ],
    skips: [],
    firstActionAt: {},
  });
  expect(lossReasons(split).some(reason => reason.kind === 'bigHit')).toBe(false);
});

test('the first fallen ally and its cause are selected, and a loss without a fallen ally does not show it', () => {
  const field = runBattle({ encounter: 'field', seed: 0, level: 1, gambits: GAMBITS.naive });
  const reasons = lossReasons(field);
  const fallen = reasons.find(reason => reason.kind === 'firstFallen');
  expect(fallen).toBeDefined();
  expect(fallen!.title.key).toBe('lossReason.firstFallen.title');
  expect(fallen!.body.key).toBe('lossReason.firstFallen.body');
  expect(fallen!.body.params.member).toBe(t('class.swordsman'));
  expect(fallen!.body.params.enemy).toBeTruthy();
  expect(fallen!.body.params.move).toBeTruthy();
  expect(fallen!.atSec).toBeCloseTo(6.8);

  expect(lossReasons(syntheticLoss()).some(reason => reason.kind === 'firstFallen')).toBe(false);
});

test('flying enemies still standing are selected, and a loss without them does not show it', () => {
  const progress = freshGuild();
  const yard = startArenaBattle(progress, 0, 0);
  runOut(yard);
  finishArenaMatch(progress, 0, yard);
  const sky = runOut(startArenaBattle(progress, 1, 1));
  expect(sky.outcome).toBe('lose');
  const reasons = lossReasons(sky);
  const flying = reasons.find(reason => reason.kind === 'flying');
  expect(flying).toBeDefined();
  expect(flying!.body.params.n).toBe(2);
  expect(flying!.body.key).toBe('lossReason.flying.body');

  const field = runBattle({ encounter: 'field', seed: 0, level: 1, gambits: GAMBITS.naive });
  expect(lossReasons(field).some(reason => reason.kind === 'flying')).toBe(false);
});

test('a row that never moved is selected with its row number and time, and it is absent when every row moved', () => {
  const run = createBattle({
    encounter: 'field',
    seed: 0,
    level: 1,
    partyGambits: [[NEAREST], [NEAREST], [{ when: { kind: 'flyingEnemy' }, then: 'attack' }, NEAREST], [NEAREST]],
  });
  const result = runOut(run);
  expect(result.outcome).toBe('lose');
  expect(result.unusedRules.find(entry => entry.id === 'archer-2')?.rules[0]?.row).toBe(1);
  const unused = lossReasons(result).find(reason => reason.kind === 'unusedRule');
  expect(unused).toBeDefined();
  expect(unused!.body.params.row).toBe(1);
  expect(unused!.body.params.member).toBe(t('class.archer'));
  expect(unused!.atSec).toBeGreaterThan(0);

  const noUnused = syntheticLoss(emptyHistory(), { sec: 5, firstFallen: { id: 'swordsman-0', row: 'front', at: 5 } });
  expect(lossReasons(noUnused).some(reason => reason.kind === 'unusedRule')).toBe(false);
});

test('a row passed over for lack of spirit is selected, and a loss without a shortage does not show it', () => {
  const run = createBattle({
    enemies: [{ kind: 'golem', row: 'front' }],
    seed: 1,
    level: 1,
    party: [{ classKind: 'swordsman', row: 'front' }],
    partyGambits: [[{ when: { kind: 'nearestEnemy' }, then: 'heavyBlow' }]],
  });
  run.allies[0]!.spirit = 0;
  const result = runOut(run);
  expect(result.outcome).toBe('lose');
  const shortage = lossReasons(result).find(reason => reason.kind === 'shortage');
  expect(shortage).toBeDefined();
  expect(shortage!.body.params.pool).toBe(t('lossReason.pool.spirit'));
  expect(shortage!.body.params.action).toBe(t('action.heavyBlow'));
  expect(shortage!.body.params.need).toBeGreaterThan(0);
  expect(shortage!.body.params.count).toBeGreaterThan(0);

  expect(lossReasons(syntheticLoss()).some(reason => reason.kind === 'shortage')).toBe(false);
});

test('a heal that mostly went to waste is selected, and an efficient heal is not', () => {
  const run = createBattle({
    enemies: [{ kind: 'brute', row: 'front' }],
    seed: 1,
    level: 1,
    enemyLevel: 4,
    party: [
      { classKind: 'swordsman', row: 'front' },
      { classKind: 'cleric', row: 'back' },
    ],
    partyGambits: [[NEAREST], [{ when: { kind: 'allyHpBelow', pct: 100 }, then: 'heal' }]],
  });
  run.allies[0]!.hp = run.allies[0]!.maxHp - 1;
  run.allies[0]!.gauge = 0;
  run.allies[1]!.gauge = run.tune.gaugeMax;
  run.allies[1]!.mp = 1000;
  for (const enemy of run.enemies) enemy.gauge = 0;
  const result = runOut(run);
  expect(result.outcome).toBe('lose');
  expect(result.history?.events.some(event => (event.overHeal ?? 0) > 0)).toBe(true);
  const overHeal = lossReasons(result).find(reason => reason.kind === 'overHeal');
  expect(overHeal).toBeDefined();
  expect(overHeal!.body.params.over).toBeGreaterThanOrEqual(5);
  expect(overHeal!.body.params.count).toBeGreaterThan(0);
  const cleric = [member('cleric-1', 'cleric', ['allyHpBelow'], ['attack', 'heal'])];
  const fixed = lossReasons(result, cleric).find(reason => reason.kind === 'overHeal');
  expect(fixed?.fix?.key).toBe('lossReason.fix.overHeal');
  expect(fixed?.fix?.params.action).toBe(t('action.heal'));

  const efficient = syntheticLoss({
    events: [
      {
        at: 1,
        actorId: 'cleric-0',
        actorSide: 'ally',
        actorClass: 'cleric',
        actorEnemy: null,
        action: 'heal',
        rule: 0,
        targets: [{ id: 'swordsman-0', damage: 0, heal: 30, effect: 'normal', crit: false }],
      },
    ],
    skips: [],
    firstActionAt: {},
  });
  expect(lossReasons(efficient).some(reason => reason.kind === 'overHeal')).toBe(false);
});

test('advice names only conditions and actions the member can currently use', () => {
  const history: BattleHistory = {
    events: [damageEvent(1, 'brute-0', 'brute', 'swordsman-0', 60, 'heavyAttack')],
    skips: [],
    firstActionAt: {},
  };
  const heavy = syntheticLoss(history);

  const noTools = [member('swordsman-0', 'swordsman', ['nearestEnemy'], ['attack'])];
  const withoutFix = lossReasons(heavy, noTools).find(reason => reason.kind === 'bigHit');
  expect(withoutFix?.fix).toBeNull();

  const archer = [member('archer-1', 'archer', ['castingEnemy'], ['attack', 'interruptShot'])];
  const withFix = lossReasons(heavy, archer).find(reason => reason.kind === 'bigHit');
  expect(withFix?.fix?.key).toBe('lossReason.fix.interrupt');
  expect(withFix?.fix?.params.action).toBe(t('action.interruptShot'));
  expect(withFix?.fix?.params.condition).toBe(t('lossReason.condition.castingEnemy'));

  const wrongClass = [member('swordsman-0', 'swordsman', ['castingEnemy'], ['attack', 'interruptShot'])];
  const noIllegal = lossReasons(heavy, wrongClass).find(reason => reason.kind === 'bigHit');
  expect(noIllegal?.fix).toBeNull();
});

test('a win returns no loss reasons, and the list is capped at three heaviest reasons', () => {
  const won = syntheticLoss(emptyHistory(), { outcome: 'win' });
  expect(lossReasons(won)).toEqual([]);

  const many = syntheticLoss(
    {
      events: [
        damageEvent(1, 'brute-0', 'brute', 'swordsman-0', 80, 'heavyAttack'),
        damageEvent(2, 'storm-0', 'storm', 'archer-1', 40, 'area'),
        {
          at: 3,
          actorId: 'cleric-0',
          actorSide: 'ally',
          actorClass: 'cleric',
          actorEnemy: null,
          action: 'heal',
          rule: 0,
          targets: [{ id: 'swordsman-0', damage: 0, heal: 1, effect: 'normal', crit: false }],
          overHeal: 30,
          healTargetId: 'swordsman-0',
        },
      ],
      skips: [
        {
          at: 2,
          allyId: 'mage-0',
          allyIndex: 3,
          rule: 0,
          action: 'aoe',
          reason: 'cost',
          pool: 'mp',
          need: 15,
          have: 0,
        },
      ],
      firstActionAt: {},
    },
    {
      firstFallen: { id: 'swordsman-0', row: 'front', at: 2 },
      remainingEnemies: [{ kind: 'harpy', count: 1, traits: ['flying'] }],
      unusedRules: [{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
      flyingBlocked: true,
    },
  );
  const reasons = lossReasons(many);
  expect(reasons).toHaveLength(3);
  for (let i = 1; i < reasons.length; i++) {
    expect(reasons[i - 1]!.severity).toBeGreaterThanOrEqual(reasons[i]!.severity);
  }
});
