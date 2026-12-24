import type { Room } from '@engine/world/index.ts';
import type { Biome } from '../data/types.ts';
import { ENEMY_TUNE, ELITE_TYPES } from '../data/enemies.ts';
import { randi, pick } from '@engine/core/index.ts';
import { progressOf } from '../core/rules.ts';
import { run } from '../actors/player.ts';

// Which enemies stand in a room, and how many

// enemies per room: the smallest of three limits (ENEMY_TUNE.maxPerRoom, room size, pace by progress)
const ROOM_MIN_ENEMIES = 2; // floor of the room-size limit
const DEFAULT_TILES_PER_ENEMY = 3; // room tiles per enemy when the biome has no gen.density
const ROOM_PACE_MIN = 2; // the pace limit is a random number from ROOM_PACE_MIN to ROOM_PACE_MAX ...
const ROOM_PACE_MAX = 4;
const ROOM_PACE_PER_PROGRESS = 0.3; // ... plus this many per progress (progressOf) step, rounded down
// enemies in one room. Calls randi once, so keep its place in the order of random calls
export function roomEnemyCount(r: Room, b: Biome): number {
  return Math.min(
    ENEMY_TUNE.maxPerRoom,
    Math.max(ROOM_MIN_ENEMIES, Math.floor((r.w * r.h) / (b.gen.density || DEFAULT_TILES_PER_ENEMY))),
    randi(ROOM_PACE_MIN, ROOM_PACE_MAX) + Math.floor(progressOf(run.stage) * ROOM_PACE_PER_PROGRESS),
  );
}
// deeper sectors lean toward the biome's tougher enemy types
export function pickEnemyType(b: Biome, tier: number): string {
  if (Math.random() < ENEMY_TUNE.trooperChance) return 'trooper'; // the humanoid soldier turns up in every sector
  const elites = b.enemies.filter(type => ELITE_TYPES.includes(type));
  const chance = Math.min(ENEMY_TUNE.eliteMax, ENEMY_TUNE.elitePerDepth * tier);
  return elites.length && Math.random() < chance ? pick(elites) : pick(b.enemies);
}
