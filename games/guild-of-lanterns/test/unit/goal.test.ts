import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import { allLeaguesConqueredGuild, freshGuild, noviceConqueredBeforeBossGuild } from '../fixtures.ts';
import { nextGoal } from '../../src/logic/guild/goal.ts';

test('a new guild sees the matches left to conquer the novice league', () => {
  expect(nextGoal(freshGuild())).toBe('見習いリーグの制覇まであと3戦');
});

test('a guild partway through the novice league sees the matches still left', () => {
  const arena = freshGuild();
  arena.cleared = 1;
  expect(nextGoal(arena)).toBe('見習いリーグの制覇まであと2戦');
});

test('a guild held by the forest lord sees the boss gate of the next league', () => {
  expect(nextGoal(noviceConqueredBeforeBossGuild())).toBe('森の主を討伐すると群れと強風が開く');
});

test('a guild past every league sees the deepest record of its dungeons', () => {
  const arena = allLeaguesConqueredGuild();
  expect(nextGoal(arena)).toBe('記録: 地下墓地 最深 0階');
  arena.dungeonRecords.forest = { deepest: 5, clears: 1 };
  expect(nextGoal(arena)).toBe('記録: 森 最深 5階');
  arena.dungeonRecords.catacomb = { deepest: 6, clears: 0 };
  expect(nextGoal(arena)).toBe('記録: 地下墓地 最深 6階');
});
