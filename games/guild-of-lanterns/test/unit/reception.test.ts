import { ORIGINAL_FACE_COLOR } from '../../src/data/roster.ts';
import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { SCOUT_TUNE } from '../../src/data/guild.ts';
import { guildParts, memberActions, rescueCost } from '../../src/logic/arena.ts';
import { scoutMember } from '../../src/logic/guild/scout.ts';
import { memberStats } from '../../src/logic/memberStats.ts';
import { masteryRankCap } from '../../src/logic/mastery.ts';
import { allLeaguesConqueredGuild, freshGuild } from '../fixtures.ts';
import { skillActions } from '../../src/ui/parts/chips.ts';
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
  expect(receptionModel(poor).scouts[0]!.hireReason).toBe(t('reason.moneyShort', { n: poor.scouts[0]!.price }));
  const full = freshGuild();
  full.money = 500;
  full.roster = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  expect(receptionModel(full).scouts.every(scout => !scout.hireable)).toBe(true);
  expect(receptionModel(full).scouts[0]!.hireReason).toBe(t('reason.rosterFull', { have: 8, cap: 8 }));
  const both = freshGuild();
  both.money = 0;
  both.roster = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  expect(receptionModel(both).scouts[0]!.hireReason).toBe(
    [t('reason.moneyShort', { n: both.scouts[0]!.price }), t('reason.rosterFull', { have: 8, cap: 8 })].join(
      t('list.sep'),
    ),
  );
});

test('a scout card carries its HP, attack, defence and speed at its level, marking values above its class', () => {
  const arena = freshGuild();
  arena.money = 500;
  arena.scouts = [
    {
      id: 'scout-test',
      name: 'member.swordsman-1',
      face: 'swordsman-1',
      faceColor: 'original',
      classKind: 'swordsman',
      temperament: 'cautious',
      level: 5,
      growthKind: 'normal',
      growthCap: 10,
      condition: 'nearestEnemy',
      price: 100,
    },
  ];
  // One swordsman of the same class stands at level 1, below the scout's values.
  arena.roster = ['swordsman-1'];
  arena.memberExp['swordsman-1'] = 0;
  const card = receptionModel(arena).scouts[0]!;
  const stats = memberStats('swordsman', 5, masteryRankCap(0), undefined, 'normal');
  const held = memberStats('swordsman', 1, 1, undefined, arena.members['swordsman-1']!.growthKind);
  expect(card.stats.map(stat => stat.key)).toEqual(['hp', 'atk', 'def', 'speed']);
  expect(card.stats.map(stat => stat.label)).toEqual(['hp', 'atk', 'def', 'speed'].map(key => t(`guild.stat.${key}`)));
  expect(card.stats.map(stat => stat.value)).toEqual([
    Math.round(stats.maxHp),
    Math.round(stats.atk),
    Math.round(stats.def),
    Math.round(stats.speed),
  ]);
  expect(card.stats.map(stat => stat.better)).toEqual([
    Math.round(stats.maxHp) > Math.round(held.maxHp),
    Math.round(stats.atk) > Math.round(held.atk),
    Math.round(stats.def) > Math.round(held.def),
    Math.round(stats.speed) > Math.round(held.speed),
  ]);
  expect(card.stats.some(stat => stat.better)).toBe(true);
});

test('a scout card carries its aptitude marks and flags a growth cap below the guild cap', () => {
  const arena = allLeaguesConqueredGuild();
  const candidate = arena.scouts[0]!;
  arena.scouts = [
    {
      ...candidate,
      level: 10,
      growthCap: 18,
      aptitude: { hp: 5, atk: 0, def: 0, speed: -10 },
    },
  ];
  const card = receptionModel(arena).scouts[0]!;
  expect(card.aptitude).toEqual([
    { stat: 'hp', text: `${t('guild.stat.hp')} ▲`, hint: '+5%', direction: 'up' },
    { stat: 'speed', text: `${t('guild.stat.speed')} ▼`, hint: '-10%', direction: 'down' },
  ]);
  expect(card.growthCapBelowGuild).toBe(true);
  expect(receptionModel(freshGuild()).scouts.every(scout => !scout.growthCapBelowGuild)).toBe(true);
});

test('a scout card carries the names of the skills it holds at the guild’s current rank', () => {
  const arena = freshGuild();
  arena.scouts = [
    {
      id: 'scout-test',
      name: 'member.swordsman-1',
      face: 'swordsman-1',
      faceColor: ORIGINAL_FACE_COLOR,
      classKind: 'swordsman',
      temperament: 'brave',
      level: 5,
      growthKind: 'normal',
      growthCap: 10,
      condition: 'nearestEnemy',
      price: 100,
    },
  ];
  const card = receptionModel(arena).scouts[0]!;
  const member = scoutMember(arena.scouts[0]!);
  const actions = skillActions(memberActions(guildParts(arena), member, masteryRankCap(0)));
  expect(actions).toContain('heavyBlow');
  expect(card.skills.map(skill => skill.action)).toEqual(actions);
  expect(card.skills.map(skill => skill.name)).toEqual(actions.map(action => t(`action.${action}`)));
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
  expect(forest.canGoSelf).toBe(true);
  expect(forest.selfReason).toBeNull();
  const cave = model.requests.find(request => request.dungeon === 'cave')!;
  expect(cave).toMatchObject({ floor: 4, members: 1, cost: rescueCost('cave', 4, 1), payable: true });
});

test('a guild without the money cannot pay for a rescue request', () => {
  const arena = freshGuild();
  arena.money = 0;
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
  const request = receptionModel(arena).requests[0]!;
  expect(request.payable).toBe(false);
  expect(request.reason).toBe(t('reason.moneyShort', { n: request.cost }));
});

test('a rescue request cannot go by itself when nobody is left to send, and says why', () => {
  const arena = freshGuild();
  arena.arenaParty.members = [...arena.roster];
  for (const id of arena.roster) arena.stranded[id] = { dungeon: 'forest', floor: 2, left: 3 };
  const request = receptionModel(arena).requests[0]!;
  expect(request.canGoSelf).toBe(false);
  expect(request.selfReason).toBe(t('reason.noRescueMembers'));
});
