import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { rescueCost } from '../../src/logic/arena.ts';
import { freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { deepestStrandedFloor, dungeonCardsModel, strandedGroups } from '../../src/ui/screens/dungeons.ts';

test('a fresh guild sees the forest card behind the novice league', () => {
  const card = dungeonCardsModel(freshGuild())[0]!;
  expect(card.id).toBe('forest');
  expect(card.open).toBe(false);
  expect(card.mark).toBe(t('guild.locked'));
  expect(card.lockedLine).toBe(t('guild.dungeonLocked', { league: t('league.novice') }));
  expect(card.rescueFloor).toBeNull();
  expect(card.rescueCost).toBeNull();
  expect(card.foes.length).toBeGreaterThan(0);
});

test('a conquered league opens the forest card and names its floors and record', () => {
  const card = dungeonCardsModel(noviceConqueredGuild())[0]!;
  expect(card.open).toBe(true);
  expect(card.mark).toBe(t('guild.open'));
  expect(card.lockedLine).toBeNull();
  expect(card.floorText).toBe(t('guild.dungeonFloors', { n: 5 }));
  expect(card.recordLabel).toBe(t('dungeon.recordLine', { floor: 0, clears: 0 }));
});

test('the rescue way names the deepest floor a stranded member waits on', () => {
  const arena = noviceConqueredGuild();
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 2 };
  arena.stranded['cleric-1'] = { dungeon: 'forest', floor: 4, left: 1 };
  expect(deepestStrandedFloor(arena, 'forest')).toBe(4);
  expect(dungeonCardsModel(arena)[0]!.rescueFloor).toBe(4);
  expect(dungeonCardsModel(arena)[0]!.rescueCost).toBe(rescueCost('forest', 4, 1));
  expect(strandedGroups(arena)).toEqual([
    ['forest:2', ['swordsman-2']],
    ['forest:4', ['cleric-1']],
  ]);
});

test('a dungeon with no stranded member carries no rescue way', () => {
  expect(deepestStrandedFloor(noviceConqueredGuild(), 'forest')).toBeNull();
  expect(dungeonCardsModel(noviceConqueredGuild())[0]!.rescueCost).toBeNull();
});
