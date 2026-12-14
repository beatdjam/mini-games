import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { allLeaguesConqueredGuild, freshGuild, hordeConqueredGuild } from '../fixtures.ts';
import { homeCards, homeDungeon, homeEntries, growLevels } from '../../src/ui/screens/home.ts';

test('a new guild has the next match and the two ways in', () => {
  const arena = freshGuild();
  const cards = homeCards(arena);
  expect(cards.map(card => card.kind)).toEqual(['match']);
  expect(cards[0]!.title).toBe(t('arena.match.yard'));
  expect(cards[0]!.target).toEqual({ kind: 'match', league: 'novice', match: 0 });
  expect(homeEntries(arena)).toEqual([
    { tab: 'leagues', tag: t('home.arena'), name: t('league.novice'), meta: t('arena.match.yard') },
    {
      tab: 'dungeons',
      tag: t('home.dungeon'),
      name: t('dungeon.forest'),
      meta: t('home.dungeonMeta', { floors: 5, n: 5 }),
    },
  ]);
});

test('rescue, grow and the next match come in that order', () => {
  const arena = hordeConqueredGuild();
  arena.stranded = {
    'archer-2': { dungeon: 'forest', floor: 3, left: 2 },
    'cleric-1': { dungeon: 'forest', floor: 3, left: 2 },
  };
  const cards = homeCards(arena);
  expect(cards.map(card => card.kind)).toEqual(['rescue', 'grow', 'match']);
  expect(cards[0]!.title).toBe(t('home.rescueTitle', { dungeon: t('dungeon.forest'), floor: 3, n: 2 }));
  expect(cards[0]!.meta).toBe(t('home.rescueMeta', { n: 2 }));
  expect(cards[0]!.target).toEqual({ kind: 'reception' });
  expect(cards[1]!.target).toEqual({ kind: 'dungeon', dungeon: 'cave' });
  expect(cards[2]!.target).toEqual({ kind: 'match', league: 'crypt', match: 7 });
});

test('the rescue groups come soonest first and the cards stop at three', () => {
  const arena = hordeConqueredGuild();
  arena.stranded = {
    'archer-2': { dungeon: 'cave', floor: 2, left: 1 },
    'cleric-1': { dungeon: 'forest', floor: 4, left: 3 },
    'swordsman-2': { dungeon: 'forest', floor: 4, left: 3 },
  };
  const cards = homeCards(arena);
  expect(cards.map(card => card.kind)).toEqual(['rescue', 'rescue', 'grow']);
  expect(cards[0]!.title).toBe(t('home.rescueTitle', { dungeon: t('dungeon.cave'), floor: 2, n: 1 }));
  expect(cards[1]!.title).toBe(t('home.rescueTitle', { dungeon: t('dungeon.forest'), floor: 4, n: 2 }));
  expect(cards[1]!.meta).toBe(t('home.rescueMeta', { n: 3 }));
});

test('a guild past every league trains in the deepest dungeon it has opened', () => {
  const arena = allLeaguesConqueredGuild();
  const cards = homeCards(arena);
  expect(cards.map(card => card.kind)).toEqual(['grow']);
  expect(cards[0]!.target).toEqual({ kind: 'dungeon', dungeon: 'catacomb' });
  expect(homeDungeon(arena, 30)).toBe('catacomb');
  expect(homeEntries(arena)[0]).toMatchObject({ tab: 'leagues', meta: t('guild.clear.title') });
});

test('a seated member who cannot go out does not count as one to grow', () => {
  const arena = allLeaguesConqueredGuild();
  const before = growLevels(arena).length;
  expect(before).toBeGreaterThan(1);
  arena.downed.push(arena.party[0]!);
  arena.stranded[arena.party[1]!] = { dungeon: 'forest', floor: 3, left: 2 };
  expect(growLevels(arena).length).toBe(before - 2);
});

test('a facility and a scout fill the cards only when there is room and money', () => {
  const arena = allLeaguesConqueredGuild();
  for (const id of arena.roster) arena.memberExp[id] = experienceForLevel(30);
  expect(homeCards(arena)).toEqual([]);
  arena.barracksStage = 1;
  arena.money = 1000;
  arena.materials = 100;
  const cards = homeCards(arena);
  expect(cards.map(card => card.kind)).toEqual(['facility', 'scout']);
  expect(cards[0]!.title).toBe(t('guild.facility.barracks'));
  expect(cards[0]!.target).toEqual({ kind: 'facilities' });
  expect(cards[1]!.target).toEqual({ kind: 'reception' });
});
