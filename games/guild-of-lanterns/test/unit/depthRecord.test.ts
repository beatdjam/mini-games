import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import type { GuildProgress } from '../../src/logic/arena.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  settleGuildDive,
  startGuildDiveBattle,
} from '../../src/logic/guildDive.ts';
import { ARENA_SAVE_VERSION, guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import { dungeonCardsModel } from '../../src/ui/screens/dungeons.ts';
import { guildDiveResultModel } from '../../src/ui/result/diveModel.ts';
import { allLeaguesConqueredGuild, noviceConqueredBeforeBossGuild, noviceConqueredGuild } from '../fixtures.ts';

const MEMBERS = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;

// Settle a dive at a chosen end and depth without fighting, for the record tests.
function settledDive(
  progress: GuildProgress,
  dungeon: 'forest' | 'cave' | 'catacomb',
  end: 'return' | 'clear',
  depth: number,
): NonNullable<ReturnType<typeof createGuildDive>> {
  const dive = createGuildDive(progress, { dungeon, seed: 0, members: MEMBERS, retreat: [] });
  expect(dive).not.toBeNull();
  dive!.end = end;
  dive!.depth = depth;
  dive!.money = 0;
  dive!.materials = 0;
  settleGuildDive(progress, dive!);
  return dive!;
}

// Clear the floor without fighting, so the dive keeps going or turns back by its retreat rows.
function clearFloor(progress: GuildProgress, dive: NonNullable<ReturnType<typeof createGuildDive>>) {
  const run = startGuildDiveBattle(progress, dive);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  return finishGuildDiveFloor(progress, dive, run);
}

test('a dive raises the deepest record and counts a clear, and a shallow dive leaves the record alone', () => {
  const progress = noviceConqueredGuild();
  const first = settledDive(progress, 'forest', 'return', 3);
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 3, clears: 0 });
  expect(first.depthRecord).toEqual({ before: 0, after: 3, cleared: false });
  expect(guildDiveResultModel(progress, first).record).toBe(
    t('dive.recordUpdate', { dungeon: t('dungeon.forest'), before: 0, after: 3 }),
  );

  const shallow = settledDive(progress, 'forest', 'return', 2);
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 3, clears: 0 });
  expect(shallow.depthRecord).toBeUndefined();
  expect(guildDiveResultModel(progress, shallow).record).toBeNull();

  const clear = settledDive(progress, 'forest', 'clear', 5);
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 5, clears: 1 });
  expect(clear.depthRecord).toEqual({ before: 3, after: 5, cleared: true });
  expect(guildDiveResultModel(progress, clear).record).toBe(
    t('dive.recordUpdateClear', { dungeon: t('dungeon.forest'), before: 3, after: 5 }),
  );

  const again = settledDive(progress, 'forest', 'clear', 5);
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 5, clears: 2 });
  expect(again.depthRecord).toBeUndefined();
  expect(guildDiveResultModel(progress, again).record).toBeNull();
});

test('each dungeon keeps its own record, the cards name it and the save keeps it', () => {
  const progress = allLeaguesConqueredGuild();
  settledDive(progress, 'forest', 'return', 2);
  settledDive(progress, 'catacomb', 'return', 4);
  expect(progress.dungeonRecords).toEqual({
    forest: { deepest: 2, clears: 0 },
    cave: { deepest: 0, clears: 0 },
    catacomb: { deepest: 4, clears: 0 },
  });
  const cards = dungeonCardsModel(progress);
  expect(cards.find(card => card.id === 'forest')?.recordLabel).toBe(t('dungeon.recordLine', { floor: 2, clears: 0 }));
  expect(cards.find(card => card.id === 'catacomb')?.recordLabel).toBe(
    t('dungeon.recordLine', { floor: 4, clears: 0 }),
  );

  const saved = JSON.parse(JSON.stringify(guildSaveShape(progress))) as RawGuildSave;
  expect(saved.v).toBe(ARENA_SAVE_VERSION);
  const loaded = readGuildSave(saved, saved);
  expect(loaded.dungeonRecords).toEqual(progress.dungeonRecords);
});

test('each cleared floor raises the record, and the result line compares the deepest at the start and end', () => {
  const progress = noviceConqueredBeforeBossGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: MEMBERS,
    retreat: [{ when: { kind: 'reachedFloor', floor: 2 } }],
  });
  expect(dive).not.toBeNull();
  const first = clearFloor(progress, dive!);
  expect(first.end).toBeNull();
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 1, clears: 0 });
  const second = clearFloor(progress, dive!);
  expect(second.end).toBe('return');
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 2, clears: 0 });
  expect(dive!.depthRecord).toEqual({ before: 0, after: 2, cleared: false });
  expect(guildDiveResultModel(progress, dive!).record).toBe(
    t('dive.recordUpdate', { dungeon: t('dungeon.forest'), before: 0, after: 2 }),
  );
});

test('a record-raising dive after every league conquered moves the next goal record line', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = settledDive(progress, 'catacomb', 'return', 4);
  expect(guildDiveResultModel(progress, dive).progress.goal).toBe(
    t('result.goalRecordMove', { dungeon: t('dungeon.catacomb'), before: 0, after: 4 }),
  );
});
