// A dungeon's wear: the floors a dive cleared leave the dungeon trodden, and other dives or matches let it settle.
// The reward multiplier falls from full at no wear to the table's smallest share at the cap. It reads the tables and
// never draws.
import { DUNGEON_WEAR_TUNE } from '../../data/dive.ts';
import { DUNGEON_IDS } from '../../data/dungeons.ts';
import type { DungeonId } from '../../data/types.ts';

export type DungeonWearStage = 'quiet' | 'rough' | 'worn';

// Every dungeon's wear at its quietest.
export function zeroDungeonWear(): Record<DungeonId, number> {
  const wear = {} as Record<DungeonId, number>;
  for (const id of DUNGEON_IDS) wear[id] = 0;
  return wear;
}

// One dungeon's wear, held to the table's range.
export function clampDungeonWear(wear: number): number {
  if (!Number.isFinite(wear)) return 0;
  return Math.max(0, Math.min(DUNGEON_WEAR_TUNE.max, Math.floor(wear)));
}

// The wear a dungeon carries in a guild's record; a missing entry reads as no wear.
export function dungeonWearOf(wear: Readonly<Record<DungeonId, number>>, dungeon: DungeonId): number {
  return clampDungeonWear(wear[dungeon] ?? 0);
}

// The share of its money and materials a dungeon pays at this wear: full at none, minRewardPct at the cap.
export function dungeonWearRewardMul(wear: number): number {
  const share = clampDungeonWear(wear) / DUNGEON_WEAR_TUNE.max;
  return 1 - (1 - DUNGEON_WEAR_TUNE.minRewardPct / 100) * share;
}

// The multiplier as the whole percent the screen shows.
export function dungeonWearRewardPct(wear: number): number {
  return Math.round(dungeonWearRewardMul(wear) * 100);
}

// The three-step word for a dungeon's wear.
export function dungeonWearStage(wear: number): DungeonWearStage {
  const value = clampDungeonWear(wear);
  if (value < DUNGEON_WEAR_TUNE.quietBelow) return 'quiet';
  if (value < DUNGEON_WEAR_TUNE.roughBelow) return 'rough';
  return 'worn';
}

// A dive in one dungeon ended after clearing `depth` floors: that dungeon grows trodden, and every other dungeon
// loses a little wear while the guild was away. A guild with one dungeon open carries its wear too; the reward never
// falls under DUNGEON_WEAR_TUNE.minRewardPct, so it only slows the guild down.
export function recordDiveWear(
  wear: Record<DungeonId, number>,
  open: readonly DungeonId[],
  dungeon: DungeonId,
  depth: number,
): void {
  void open;
  for (const id of DUNGEON_IDS) {
    if (id === dungeon) continue;
    wear[id] = clampDungeonWear((wear[id] ?? 0) - DUNGEON_WEAR_TUNE.fallPerOther);
  }
  const added = Math.max(0, Math.floor(depth)) * DUNGEON_WEAR_TUNE.risePerFloor;
  wear[dungeon] = clampDungeonWear((wear[dungeon] ?? 0) + added);
}

// A match ended, so every dungeon loses wear while the guild fought in the arena.
export function recordMatchEndWear(wear: Record<DungeonId, number>, open: readonly DungeonId[]): void {
  void open;
  for (const id of DUNGEON_IDS) {
    wear[id] = clampDungeonWear((wear[id] ?? 0) - DUNGEON_WEAR_TUNE.fallPerMatch);
  }
}
