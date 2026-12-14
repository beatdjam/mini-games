import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { SCOUT_TUNE } from '../../src/data/guild.ts';
import { rescueCost } from '../../src/logic/arena.ts';
import { freshGuild } from '../fixtures.ts';
import { receptionModel } from '../../src/ui/screens/reception.ts';

test('the desk offers the guild candidates with their names, prices and hire buttons', () => {
  const arena = freshGuild();
  arena.money = 500;
  const model = receptionModel(arena);
  expect(model.scouts).toHaveLength(SCOUT_TUNE.candidates);
  expect(model.scouts.map(scout => scout.id)).toEqual(arena.scouts.map(candidate => candidate.id));
  for (const scout of model.scouts) {
    const candidate = arena.scouts.find(item => item.id === scout.id)!;
    expect(scout.name).toBe(t(candidate.name));
    expect(scout.classKind).toBe(candidate.classKind);
    expect(scout.level).toBe(candidate.level);
    expect(scout.growthCap).toBe(candidate.growthCap);
    expect(scout.growthKind).toBe(candidate.growthKind);
    expect(scout.price).toBe(candidate.price);
    expect(scout.hireable).toBe(true);
  }
});

test('a guild without the money or with a full roster cannot hire', () => {
  const poor = freshGuild();
  poor.money = 0;
  expect(receptionModel(poor).scouts.every(scout => !scout.hireable)).toBe(true);
  const full = freshGuild();
  full.money = 500;
  full.roster = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  expect(receptionModel(full).scouts.every(scout => !scout.hireable)).toBe(true);
});

test('the desk groups the stranded by dungeon and floor and prices each group', () => {
  const arena = freshGuild();
  arena.money = 1000;
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
  arena.stranded['archer-1'] = { dungeon: 'forest', floor: 2, left: 3 };
  arena.stranded['mage-1'] = { dungeon: 'cave', floor: 4, left: 1 };
  const model = receptionModel(arena);
  expect(model.requests).toHaveLength(2);
  const forest = model.requests.find(request => request.dungeon === 'forest')!;
  expect(forest.floor).toBe(2);
  expect(forest.members).toBe(2);
  expect(forest.cost).toBe(rescueCost('forest', 2, 2));
  expect(forest.payable).toBe(true);
  const cave = model.requests.find(request => request.dungeon === 'cave')!;
  expect(cave).toMatchObject({ floor: 4, members: 1, cost: rescueCost('cave', 4, 1), payable: true });
});

test('a guild without the money cannot pay for a rescue request', () => {
  const arena = freshGuild();
  arena.money = 0;
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
  expect(receptionModel(arena).requests[0]!.payable).toBe(false);
});
