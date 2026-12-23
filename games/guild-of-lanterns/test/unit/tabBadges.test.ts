import { expect, test } from 'vitest';
import { equipmentItem, itemUsableBy } from '../../src/data/equipment.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { refreshScoutCandidates, shopStock } from '../../src/logic/arena.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { guildFrameModel, guildTabBadges } from '../../src/ui/screens/guild.ts';
import { freshGuild } from '../fixtures.ts';

const EMPTY = {
  leagues: 0,
  dungeons: 0,
  roster: 0,
  archive: 0,
  reception: 0,
  facilities: 0,
  shop: 0,
};

test('a new guild starts with no badge on any destination or tab', () => {
  const arena = freshGuild();
  expect(guildTabBadges(arena)).toEqual(EMPTY);
  const model = guildFrameModel(arena, 'guild', 'shop');
  expect(model.parents.map(parent => [parent.id, parent.badge])).toEqual([
    ['home', 0],
    ['leagues', 0],
    ['dungeons', 0],
    ['roster', 0],
    ['guild', 0],
  ]);
  expect(model.tabs.map(tab => [tab.id, tab.badge])).toEqual([
    ['reception', 0],
    ['shop', 0],
    ['facilities', 0],
  ]);
  expect(guildFrameModel(arena, 'roster', 'roster').tabs.map(tab => [tab.id, tab.badge])).toEqual([
    ['roster', 0],
    ['archive', 0],
  ]);
});

test('the companion badge counts the people who can retire or have an item they can equip, once each', () => {
  const arena = freshGuild();
  arena.warehouse = ['leatherArmor'];
  expect(guildTabBadges(arena).roster).toBe(arena.roster.length);

  arena.warehouse = ['ironSword'];
  const sword = equipmentItem('ironSword')!;
  const swordsmen = arena.roster.filter(id => {
    const member = arena.members[id];
    return member !== undefined && itemUsableBy(sword, member.classKind);
  });
  expect(swordsmen.length).toBeGreaterThan(0);
  expect(guildTabBadges(arena).roster).toBe(swordsmen.length);

  const target = swordsmen[0]!;
  arena.warehouse = [];
  arena.conquered = ['novice', 'horde', 'crypt', 'deep'];
  arena.cleared = 15;
  arena.memberExp[target] = experienceForLevel(GROWTH_TUNE.maxLevel);
  expect(guildTabBadges(arena).roster).toBe(1);

  // The same member counted for retirement and for a usable item is still one person.
  arena.warehouse = ['ironSword'];
  expect(guildTabBadges(arena).roster).toBe(swordsmen.length);
});

test('the shop badge counts the stock items the guild has not seen yet', () => {
  const arena = freshGuild();
  arena.cleared = 7;
  arena.conquered = ['novice', 'horde'];
  const unseen = shopStock(arena).filter(item => !arena.seenShop.includes(item.id));
  expect(unseen.length).toBeGreaterThan(0);
  expect(guildTabBadges(arena).shop).toBe(unseen.length);

  arena.seenShop = shopStock(arena).map(item => item.id);
  expect(guildTabBadges(arena).shop).toBe(0);
});

test('the reception badge counts the candidates replaced since the desk was last opened', () => {
  const arena = freshGuild();
  expect(guildTabBadges(arena).reception).toBe(0);

  refreshScoutCandidates(arena);
  expect(guildTabBadges(arena).reception).toBe(arena.scouts.length);

  arena.seenScouts = arena.scouts.map(candidate => candidate.id);
  expect(guildTabBadges(arena).reception).toBe(0);
});

test('the facility badge counts the facilities the guild can build or extend now', () => {
  const arena = freshGuild();
  expect(guildTabBadges(arena).facilities).toBe(0);

  arena.materials = 10;
  expect(guildTabBadges(arena).facilities).toBe(2);

  arena.conquered = ['novice', 'horde', 'crypt', 'deep'];
  arena.cleared = 15;
  arena.memberExp[arena.roster[0]!] = experienceForLevel(GROWTH_TUNE.maxLevel);
  expect(guildTabBadges(arena).facilities).toBe(3);

  arena.money = 0;
  expect(guildTabBadges(arena).facilities).toBe(0);
});

test('a tab carries the sum of the badges of the destinations behind it', () => {
  const arena = freshGuild();
  arena.warehouse = ['woodenCharm'];
  const model = guildFrameModel(arena, 'home', 'leagues');
  expect(model.parents.find(parent => parent.id === 'roster')?.badge).toBe(arena.roster.length);
  expect(model.parents.find(parent => parent.id === 'guild')?.badge).toBe(0);
  expect(model.parents.find(parent => parent.id === 'leagues')?.badge).toBe(0);
  const roster = guildFrameModel(arena, 'roster', 'roster');
  expect(roster.tabs.find(tab => tab.id === 'roster')?.badge).toBe(arena.roster.length);
  expect(roster.tabs.find(tab => tab.id === 'archive')?.badge).toBe(0);

  arena.money = 1000;
  arena.materials = 10;
  const badges = guildTabBadges(arena);
  expect(badges.facilities).toBeGreaterThan(0);
  const guild = guildFrameModel(arena, 'guild', 'shop');
  expect(guild.parents.find(parent => parent.id === 'guild')?.badge).toBe(
    badges.reception + badges.shop + badges.facilities,
  );
  expect(guild.tabs.find(tab => tab.id === 'shop')?.badge).toBe(0);
});
