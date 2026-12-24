import type { Biome } from '../data/types.ts';
import type { Room } from './levelGen.ts';
import type { Portal } from './portals.ts';
import * as THREE from 'three';
import { BIOMES } from '../data/biomes.ts';

// The level being played, on its own so that what stands in it (enemies, gates, hazards, maps) can read it without
// the code that builds it (world/level.ts)

// the level being played: built as a whole by buildLevel, replaced (never patched field by field) on the next one
interface Level {
  biome: Biome; // sector of this level
  arena: boolean; // a boss arena
  rooms: Room[];
  roomOf: Int8Array; // per tile: index of the room it is in (-1 = none)
  seen: Uint8Array; // per tile: shown on the map (filled in as the player explores)
  hazardTiles: Uint8Array; // per tile: hazard floor
  roomCount: number[]; // enemies left per room (a room is cleared at 0)
  portals: Portal[];
  startIdx: number; // room index of the start
  exitIdx: number; // room index of the exit
  group: THREE.Group | null; // the three.js group holding the level's meshes
  seed: number; // what generateLevel was given; the same seed rebuilds the same level
  floor: number; // a floor of the building (0 = top), or -1 for a level on its own (boss practice, tests)
  hall: { room: number; door: number } | null; // the boss room of a building floor and its door's tile
}
function emptyLevel(): Level {
  return {
    biome: BIOMES[0],
    arena: false,
    rooms: [],
    roomOf: new Int8Array(0),
    seen: new Uint8Array(0),
    hazardTiles: new Uint8Array(0),
    roomCount: [],
    portals: [],
    startIdx: 0,
    exitIdx: 0,
    group: null,
    seed: 0,
    floor: -1,
    hall: null,
  };
}
// replaced only by buildLevel, buildFixedLevel and enterFloor, through setLevel (and emptied piecewise by clearLevel)
export let level: Level = emptyLevel();
export function setLevel(l: Level) {
  level = l;
}
