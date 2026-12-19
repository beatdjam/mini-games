import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import { GAMBITS, type GambitRule } from '../../src/data/gambits.ts';
import { battleResult, createBattle, lossFact, runBattle, stepBattle } from '../../src/logic/battle.ts';
import { finishArenaMatch, startArenaBattle } from '../../src/logic/arena.ts';
import { runGuildDive } from '../../src/logic/guildDive.ts';
import { guildSaveShape, readGuildSave } from '../../src/logic/save/guild.ts';
import { allLeaguesConqueredGuild, freshGuild, noviceConqueredGuild } from '../fixtures.ts';

const NEAREST: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };

test('a fixed-seed loss records the first ally that fell, its row and the time', () => {
  const result = runBattle({ encounter: 'field', seed: 0, level: 1, gambits: GAMBITS.naive });
  expect(result.outcome).toBe('lose');
  expect(result.firstFallen).not.toBeNull();
  expect(result.firstFallen!.id).toBe('swordsman-0');
  expect(result.firstFallen!.row).toBe('front');
  expect(result.firstFallen!.at).toBeCloseTo(6.8);
});

test('a rule that never hit a target is counted per member with its row number and sentence', () => {
  const result = runBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 0,
    level: 1,
    party: [
      { classKind: 'swordsman', row: 'front' },
      { classKind: 'archer', row: 'back' },
    ],
    partyGambits: [[NEAREST], [{ when: { kind: 'flyingEnemy' }, then: 'attack' }, NEAREST]],
  });
  expect(result.outcome).toBe('win');
  // No flying enemy was there, so the archer's first row never moved; every swordsman row and the archer's second row did.
  expect(result.unusedRules).toEqual([{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }]);
});

test('a repeated row of the same condition and action is left out, while a row that differs from the one above counts', () => {
  const repeated = runBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 0,
    level: 1,
    party: [{ classKind: 'archer', row: 'back' }],
    partyGambits: [
      [
        { when: { kind: 'flyingEnemy' }, then: 'attack' },
        { when: { kind: 'flyingEnemy' }, then: 'attack' },
      ],
    ],
  });
  expect(repeated.unusedRules).toEqual([{ id: 'archer-0', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }]);

  const different = runBattle({
    enemies: [{ kind: 'grunt', row: 'front' }],
    seed: 0,
    level: 1,
    party: [{ classKind: 'archer', row: 'back' }],
    partyGambits: [
      [
        { when: { kind: 'flyingEnemy' }, then: 'attack' },
        { when: { kind: 'healerEnemy' }, then: 'attack' },
      ],
    ],
  });
  expect(different.unusedRules).toEqual([
    {
      id: 'archer-0',
      rules: [
        { row: 1, text: '飛んでいる敵 → 攻撃' },
        { row: 2, text: '回復役の敵 → 攻撃' },
      ],
    },
  ]);
});

test('the opening plan leaves no unused rows on a sky loss, and the loss fact counts the flying enemies left', () => {
  const progress = freshGuild();
  const yard = startArenaBattle(progress, 0, 0);
  while (!yard.done) stepBattle(yard);
  finishArenaMatch(progress, 0, yard);
  const sky = startArenaBattle(progress, 1, 1);
  while (!sky.done) stepBattle(sky);
  const result = battleResult(sky);
  expect(result.outcome).toBe('lose');
  expect(result.unusedRules).toEqual([]);
  expect(result.remainingEnemies).toEqual([{ kind: 'harpy', count: 2, traits: ['flying'] }]);
  expect(lossFact(result)).toBe('飛ぶ敵が2体残った');
});

test('lossFact states one short fact about a loss, not advice or a fact about a win', () => {
  const flying = runBattle({
    enemies: [{ kind: 'harpy', row: 'front' }],
    seed: 7,
    level: 1,
    party: [{ classKind: 'swordsman', row: 'front' }],
    partyGambits: [[NEAREST]],
  });
  expect(flying.outcome).toBe('lose');
  expect(flying.flyingBlocked).toBe(true);
  expect(flying.remainingEnemies).toEqual([{ kind: 'harpy', count: 1, traits: ['flying'] }]);
  expect(lossFact(flying)).toBe('飛ぶ敵が1体残った');

  expect(
    lossFact({
      outcome: 'lose',
      firstFallen: { id: 'archer-1', row: 'back', at: 2 },
      unusedRules: [{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
      remainingEnemies: [],
    }),
  ).toBe('弓使いの1行目が一度も動かなかった');

  expect(
    lossFact({
      outcome: 'lose',
      firstFallen: { id: 'archer-1', row: 'back', at: 2 },
      unusedRules: [{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
      remainingEnemies: [{ kind: 'harpy', count: 2, traits: ['flying'] }],
    }),
  ).toBe('飛ぶ敵が2体残った');

  expect(
    lossFact({
      outcome: 'lose',
      firstFallen: { id: 'mage-2', row: 'back', at: 3 },
      unusedRules: [],
      remainingEnemies: [],
    }),
  ).toBe('後列の魔法使いが最初に倒れた');

  expect(
    lossFact({
      outcome: 'win',
      firstFallen: null,
      unusedRules: [{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
      remainingEnemies: [],
    }),
  ).toBeNull();
});

test('a guild dive keeps each floor’s first fallen member and sums the rows unused on every floor', () => {
  const progress = allLeaguesConqueredGuild();
  progress.rules['mage-1'] = [
    NEAREST,
    { when: { kind: 'enemyCountAtLeast', count: 99 }, then: 'attack' },
    { when: { kind: 'selfHpBelow', pct: 0 }, then: 'guard' },
  ];
  const result = runGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'],
    retreat: [{ when: { kind: 'never' } }],
  });
  expect(result).not.toBeNull();
  expect(result!.end).toBe('wipe');
  expect(result!.floors).toHaveLength(4);
  const third = result!.floors[2]!;
  expect(third.firstFallen?.id).toBe('swordsman-1');
  expect(third.firstFallen?.row).toBe('front');
  expect(third.firstFallen?.at).toBeCloseTo(7.6);
  const fourth = result!.floors[3]!;
  expect(fourth.firstFallen?.id).toBe('archer-1');
  expect(fourth.firstFallen?.row).toBe('front');
  expect(fourth.firstFallen?.at).toBeCloseTo(3.8);
  // Swordsman-1 was down on the fourth floor, so its first row is unused there; the rows below repeat it.
  expect(fourth.unusedRules.find(member => member.id === 'swordsman-1')?.rules.map(rule => rule.row)).toEqual([1]);
  // It hit with that first row on earlier floors, so none of its rows is unused across every floor.
  expect(result!.unusedRules.find(member => member.id === 'swordsman-1')).toBeUndefined();
  // The mage's rows 2 and 3 differ from the row above and never hold, so they stay unused on every floor.
  expect(result!.unusedRules.find(member => member.id === 'mage-1')?.rules.map(rule => rule.row)).toEqual([2, 3]);
});

test('a lost match keeps its loss fact for home, a win or a dive end clears it, and the save carries it', () => {
  const progress = freshGuild();
  const lost = startArenaBattle(progress, 1, 1);
  while (!lost.done) stepBattle(lost);
  const result = battleResult(lost);
  expect(result.outcome).toBe('lose');
  const fact = lossFact(result);
  expect(fact).not.toBeNull();
  finishArenaMatch(progress, 1, lost);
  expect(progress.homeLossFact).toBe(fact);

  const shape = guildSaveShape(progress);
  expect(readGuildSave(shape, shape).homeLossFact).toBe(fact);

  const won = startArenaBattle(progress, 0, 0);
  while (!won.done) stepBattle(won);
  expect(battleResult(won).outcome).toBe('win');
  finishArenaMatch(progress, 0, won);
  expect(progress.homeLossFact).toBeNull();

  const diving = noviceConqueredGuild();
  diving.homeLossFact = '前の負けの一言';
  const diveResult = runGuildDive(diving, {
    dungeon: 'forest',
    seed: 0,
    members: diving.arenaParty.members.slice(0, 3),
    retreat: [{ when: { kind: 'never' } }],
  });
  expect(diveResult).not.toBeNull();
  expect(diving.homeLossFact).toBeNull();
});

test('a draw after a lost match leaves the loss fact until a win or a dive end', () => {
  const progress = freshGuild();
  progress.homeLossFact = '前の負けの一言';
  const run = createBattle({ encounter: 'field', seed: 0, level: 1, partyGambits: [[NEAREST]] });
  for (const ally of run.allies) {
    ally.hp = 0;
    ally.alive = false;
  }
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  const drawn = battleResult(run);
  expect(drawn.outcome).toBe('draw');
  const settled = finishArenaMatch(progress, 0, run);
  expect(settled.won).toBe(false);
  expect(progress.homeLossFact).toBe('前の負けの一言');
});
