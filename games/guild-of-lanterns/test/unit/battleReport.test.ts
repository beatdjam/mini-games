import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import { GAMBITS, type GambitRule } from '../../src/data/gambits.ts';
import { lossFact, runBattle } from '../../src/logic/battle.ts';
import { runGuildDive } from '../../src/logic/guildDive.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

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
  expect(lossFact(flying)).toBe('飛ぶ敵に近接だけで当たれなかった');

  expect(
    lossFact({
      outcome: 'lose',
      firstFallen: { id: 'archer-1', row: 'back', at: 2 },
      unusedRules: [{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
      flyingBlocked: false,
    }),
  ).toBe('弓使いの1行目が一度も動かなかった');

  expect(
    lossFact({
      outcome: 'lose',
      firstFallen: { id: 'mage-2', row: 'back', at: 3 },
      unusedRules: [],
      flyingBlocked: false,
    }),
  ).toBe('後列の魔法使いが最初に倒れた');

  expect(
    lossFact({
      outcome: 'win',
      firstFallen: null,
      unusedRules: [{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
      flyingBlocked: true,
    }),
  ).toBeNull();
});

test('a guild dive keeps each floor’s first fallen member and sums the rows unused on every floor', () => {
  const progress = allLeaguesConqueredGuild();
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
  // Swordsman-1 was down on the fourth floor, so its first row is unused there; it hit on earlier floors.
  expect(fourth.unusedRules.find(member => member.id === 'swordsman-1')?.rules.map(rule => rule.row)).toContain(1);
  expect(result!.unusedRules.find(member => member.id === 'swordsman-1')?.rules.map(rule => rule.row)).toEqual([
    2, 3, 4, 5, 6,
  ]);
});
