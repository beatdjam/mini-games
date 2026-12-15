import { expect, test } from 'vitest';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { BOSSES } from '../../src/data/bosses.ts';
import { BATTLE_TUNE, GAMBIT_TUNE } from '../../src/data/tune.ts';
import { GAMBITS, type GambitRule } from '../../src/data/gambits.ts';
import { createBattle, runBattle, stepBattle } from '../../src/logic/battle.ts';

const NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };
const HOLD: GambitRule = { when: { kind: 'alwaysSelf' }, then: 'guard' };
const TAUNT_CAST: GambitRule = { when: { kind: 'castingEnemy' }, then: 'taunt' };
const HEAVY_NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'heavyBlow' };
const AIMED_TOUGH: GambitRule = { when: { kind: 'toughEnemy' }, then: 'aimedShot' };
const MEND_LOW: GambitRule = { when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'mend' };
const TRIP_CAST: GambitRule = { when: { kind: 'castingEnemy' }, then: 'trip' };
const INTERRUPT_CAST: GambitRule = { when: { kind: 'castingEnemy' }, then: 'interruptShot' };

test('the forest lord calls two wolves once when its HP falls below half, into the open seats', () => {
  const run = createBattle({
    encounter: 'lord',
    seed: 1,
    level: 1,
    partyGambits: [[HOLD], [HOLD], [HOLD], [HOLD]],
  });
  const boss = run.enemies.find(enemy => enemy.enemyKind === 'forestLord')!;
  expect(run.enemies).toHaveLength(2);
  // At exactly half or above, no wolves come.
  boss.hp = Math.ceil(boss.maxHp / 2);
  for (const ally of run.allies) ally.gauge = 0;
  run.allies[0]!.gauge = run.tune.gaugeMax;
  for (const enemy of run.enemies) enemy.gauge = 0;
  stepBattle(run);
  expect(run.enemies).toHaveLength(2);

  // Below half, two wolves join the two open front seats.
  boss.hp = Math.floor(boss.maxHp / 2);
  run.allies[0]!.gauge = run.tune.gaugeMax;
  stepBattle(run);
  const wolves = run.enemies.filter(enemy => enemy.enemyKind === 'wolf');
  expect(wolves).toHaveLength(BATTLE_TUNE.forestLordSummonWolves);
  expect(wolves.every(wolf => wolf.row === 'front' && wolf.alive)).toBe(true);
  expect(run.enemies).toHaveLength(4);

  // A second crossing does not call more.
  boss.hp = Math.floor(boss.maxHp / 4);
  run.allies[0]!.gauge = run.tune.gaugeMax;
  stepBattle(run);
  expect(run.enemies.filter(enemy => enemy.enemyKind === 'wolf')).toHaveLength(2);
});

test('the forest lord charges its heavier blow on its cycle and strikes plainly between charges', () => {
  const run = createBattle({
    encounter: 'lord',
    seed: 1,
    level: 1,
    partyGambits: [[HOLD], [HOLD], [HOLD], [HOLD]],
  });
  const boss = run.enemies.find(enemy => enemy.enemyKind === 'forestLord')!;
  let actions = 0;
  let charges = 0;
  let plainHits = 0;
  for (const ally of run.allies) ally.gauge = 0;
  while (!run.done && actions < 6) {
    boss.gauge = run.tune.gaugeMax;
    for (const ally of run.allies) ally.gauge = 0;
    stepBattle(run);
    if (run.events.some(event => event.actorId === boss.id && event.action === 'casting')) {
      actions++;
      if (boss.castAction === 'heavyAttack') charges++;
    } else if (run.events.some(event => event.actorId === boss.id && event.action === 'enemyAttack')) {
      actions++;
      plainHits++;
    }
    // Let the charge land before the next action.
    while (boss.casting && !run.done) {
      for (const ally of run.allies) ally.gauge = 0;
      boss.gauge = 0;
      stepBattle(run);
    }
  }
  expect(actions).toBe(6);
  expect(charges).toBe(2);
  expect(plainHits).toBe(4);
  expect(BATTLE_TUNE.forestLordHeavyMul).toBeGreaterThan(BATTLE_TUNE.bruteHeavyMul);
});

function bossWins(gambits: typeof GAMBITS.naive | readonly (readonly GambitRule[])[]): number {
  const encounter = DUNGEONS.forest.floors[DUNGEONS.forest.floors.length - 1]!;
  const enemyLevel = DUNGEONS.forest.floorLevels[DUNGEONS.forest.floorLevels.length - 1]!;
  let wins = 0;
  for (let seed = 0; seed < 50; seed++) {
    const result = Array.isArray(gambits)
      ? runBattle({ encounter, seed, level: 10, enemyLevel, partyGambits: gambits })
      : runBattle({ encounter, seed, level: 10, enemyLevel, gambits: gambits as typeof GAMBITS.naive });
    if (result.outcome === 'win') wins++;
  }
  return wins;
}

test('the forest lord can be beaten by taunting or by stopping its charges, while the default plan struggles', () => {
  const TAUNT_STRATEGY: GambitRule[][] = [
    [TAUNT_CAST, HEAVY_NEAREST, NEAREST],
    [TAUNT_CAST, HEAVY_NEAREST, NEAREST],
    [AIMED_TOUGH, NEAREST],
    [MEND_LOW, NEAREST],
  ];
  const STOP_STRATEGY: GambitRule[][] = [
    [TRIP_CAST, NEAREST],
    [TRIP_CAST, NEAREST],
    [INTERRUPT_CAST, AIMED_TOUGH, NEAREST],
    [MEND_LOW, NEAREST],
  ];
  const naive = bossWins(GAMBITS.naive);
  const taunt = bossWins(TAUNT_STRATEGY);
  const stop = bossWins(STOP_STRATEGY);
  expect(naive).toBeGreaterThanOrEqual(10);
  expect(naive).toBeLessThanOrEqual(25);
  expect(taunt).toBeGreaterThanOrEqual(30);
  expect(stop).toBeGreaterThanOrEqual(30);
  expect(naive).toBe(15);
  expect(taunt).toBe(40);
  expect(stop).toBe(50);
});

test('the forest lord boss table points at the forest last floor', () => {
  expect(BOSSES.forestLord.encounter).toBe(DUNGEONS.forest.floors[DUNGEONS.forest.floors.length - 1]);
  expect(BOSSES.forestLord.first.money).toBeGreaterThan(BOSSES.forestLord.repeat.money);
  expect(BOSSES.forestLord.first.materials).toBeGreaterThan(BOSSES.forestLord.repeat.materials);
});
