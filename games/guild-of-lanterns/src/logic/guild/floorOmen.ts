// The floor omens and the floors the departure shows: a floor past the visible range reads as one omen word, and a
// floor the guild has cleared before stays visible. It reads the tables and never draws.
import { bossOnEncounter } from '../../data/bosses.ts';
import { DIVE_TUNE } from '../../data/dive.ts';
import { DUNGEON_IDS, DUNGEONS } from '../../data/dungeons.ts';
import { ENEMIES } from '../../data/enemies.ts';
import { ENCOUNTERS } from '../../data/encounters.ts';
import type { OmenKind } from '../../data/omen.ts';
import type { DungeonId, EncounterId } from '../../data/types.ts';
import type { GuildProgress } from './progress.ts';

// The one word a floor's enemies read as: the lord's hall first, then a flying enemy, then a tough one, and an
// ordinary group is the horde.
export function floorOmen(encounter: EncounterId): OmenKind {
  if (bossOnEncounter(encounter)) return 'lord';
  const traits = ENCOUNTERS[encounter].enemies.flatMap(spawn => ENEMIES[spawn.kind].traits);
  if (traits.includes('flying')) return 'flying';
  if (traits.includes('tough')) return 'tough';
  return 'horde';
}

// The omen of the floor at this 0-based index; null when the dungeon has no such floor.
export function floorOmenAt(dungeon: DungeonId, floorIndex: number): OmenKind | null {
  const encounter = DUNGEONS[dungeon].floors[floorIndex];
  return encounter ? floorOmen(encounter) : null;
}

export function zeroDungeonCleared(): Record<DungeonId, number> {
  const cleared = {} as Record<DungeonId, number>;
  for (const id of DUNGEON_IDS) cleared[id] = 0;
  return cleared;
}

// Keep the deepest floor the guild has cleared in a dungeon: a dive that clears a floor records it as it passes, so
// the departure shows the floors it has already seen.
export function recordClearedFloor(progress: GuildProgress, dungeon: DungeonId, floor: number): void {
  const limit = DUNGEONS[dungeon].floors.length;
  const next = Math.max(0, Math.min(limit, Math.floor(floor)));
  progress.dungeonCleared[dungeon] = Math.max(progress.dungeonCleared[dungeon] ?? 0, next);
}

// The deepest floor the guild has cleared in a dungeon. A defeated boss means the dungeon was cleared through its
// last floor, even when the save predates the record.
export function deepestClearedFloor(progress: GuildProgress, dungeon: DungeonId): number {
  const floors = DUNGEONS[dungeon].floors;
  const last = floors[floors.length - 1];
  const boss = last ? bossOnEncounter(last) : null;
  const defeated = boss && progress.bosses.includes(boss) ? floors.length : 0;
  return Math.max(progress.dungeonCleared[dungeon] ?? 0, defeated);
}

export function partyHasArcher(progress: GuildProgress, memberIds: readonly string[]): boolean {
  return memberIds.some(id => progress.members[id]?.classKind === 'archer');
}

// How many floors from the entrance the departure shows in full: the entrance and two floors ahead, plus one more
// when the party has an archer.
export function visibleFloorCount(hasArcher: boolean): number {
  return 1 + DIVE_TUNE.omenFloorsAhead + (hasArcher ? DIVE_TUNE.omenArcherBonus : 0);
}

// Whether the floor at this 0-based index is shown in full rather than as its omen word.
export function floorRevealed(
  progress: GuildProgress,
  dungeon: DungeonId,
  floorIndex: number,
  hasArcher: boolean,
): boolean {
  return floorIndex < visibleFloorCount(hasArcher) || floorIndex < deepestClearedFloor(progress, dungeon);
}
