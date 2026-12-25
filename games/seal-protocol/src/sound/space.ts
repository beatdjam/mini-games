// Where a sound is for the player's ears: direction, distance, the walls between, and the room that answers.
// Plain numbers, no Web Audio.
import type { Player, Vec } from '../logic/types.ts';
import type { Level, Room, School, Wall } from '../data/school/types.ts';
import { LEVEL_HEIGHT } from '../data/school/types.ts';

const EAR = 1.45; // m above the feet: walls that do not reach this height hide nothing
const NEAR = 1.5; // m: inside this a sound is at its full level
const FLOOR_WALLS = 2; // a floor between muffles like this many walls
const WINDOW_WALLS = 0.4;
const MAX_WALLS = 4; // past this, more walls change nothing: the rest comes round through the doors
const WALL_GAIN = 0.68; // level left after each wall
const OPEN_HZ = 18000;
const WALL_HZ = 1700; // the lowpass after one wall
const LOWEST_HZ = 320;
const AIR = 45; // m over which the air takes the top off a sound
const BEHIND = 0.55; // the lowpass is this much lower for a sound right behind the head

export const levelOf = (y: number): Level => (y > LEVEL_HEIGHT / 2 ? 1 : 0);

export type Floor = 'board' | 'resin' | 'gym' | 'soil';
export type Echo = 'corridor' | 'class' | 'tile' | 'stairs' | 'gym' | 'none';
export const ECHOES = ['corridor', 'class', 'tile', 'stairs', 'gym'] as const;

// the smallest room that holds the point: a small one may lie inside the yard's rectangle
export function roomAt(school: School, at: Vec): Room | null {
  const level = levelOf(at.y);
  let best: Room | null = null;
  let bestArea = Infinity;
  for (const room of school.rooms) {
    if (room.level !== level && room.kind !== 'stairs') continue;
    if (at.x < room.x0 || at.x > room.x1 || at.z < room.z0 || at.z > room.z1) continue;
    const area = (room.x1 - room.x0) * (room.z1 - room.z0);
    if (area >= bestArea) continue;
    best = room;
    bestArea = area;
  }
  return best;
}

export function floorOf(room: Room | null): Floor {
  switch (room?.kind) {
    case undefined:
    case 'yard':
      return 'soil';
    case 'gym':
      return 'gym';
    case 'corridor':
    case 'stairs':
    case 'entrance':
    case 'toilet':
    case 'infirmary':
    case 'science':
      return 'resin';
    default:
      return 'board';
  }
}

export function echoOf(room: Room | null): Echo {
  switch (room?.kind) {
    case undefined:
    case 'yard':
      return 'none';
    case 'gym':
      return 'gym';
    case 'corridor':
    case 'entrance':
      return 'corridor';
    case 'stairs':
      return 'stairs';
    case 'toilet':
    case 'science':
      return 'tile';
    default:
      return 'class';
  }
}
// how loud the room answers, 0.6 (small) .. 1.25 (large), from its volume
export function echoLevel(room: Room | null): number {
  if (!room || room.high === 0) return 0;
  const volume = (room.x1 - room.x0) * (room.z1 - room.z0) * room.high;
  return Math.max(0.6, Math.min(1.25, 0.35 + 0.28 * Math.log10(Math.max(1, volume))));
}

function crosses(w: Wall, a: Vec, b: Vec): boolean {
  if (w.z0 === w.z1) {
    if (a.z > w.z0 === b.z > w.z0) return false;
    const x = a.x + ((b.x - a.x) * (w.z0 - a.z)) / (b.z - a.z);
    return x >= Math.min(w.x0, w.x1) && x <= Math.max(w.x0, w.x1);
  }
  if (a.x > w.x0 === b.x > w.x0) return false;
  const z = a.z + ((b.z - a.z) * (w.x0 - a.x)) / (b.x - a.x);
  return z >= Math.min(w.z0, w.z1) && z <= Math.max(w.z0, w.z1);
}
// how many walls stand between two points (a window counts for less, a floor for more)
export function wallsBetween(school: School, a: Vec, b: Vec): number {
  const level = levelOf(a.y);
  let walls = levelOf(b.y) === level ? 0 : FLOOR_WALLS;
  for (const w of school.walls) {
    if (w.level !== level || w.low > EAR || w.high < EAR) continue;
    if (!crosses(w, a, b)) continue;
    walls += w.window ? WINDOW_WALLS : 1;
    if (walls >= MAX_WALLS) return MAX_WALLS;
  }
  return walls;
}

export interface Heard {
  x: number; // the direction for a panner whose listener looks to -z: + right
  y: number;
  z: number; // - ahead
  far: number; // m
  gain: number;
  lowpass: number; // Hz
  wet: number; // how much more of the room is heard than of the sound itself, 1 up close
}
// reach: the distance past the first metres at which the level is halved
export function heard(school: School, p: Player, at: Vec, reach: number): Heard {
  const dx = at.x - p.x;
  const dy = at.y - p.y;
  const dz = at.z - p.z;
  const far = Math.hypot(dx, dy, dz);
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  const right = dx * cos - dz * sin;
  const ahead = -dx * sin - dz * cos;
  const walls = far < 0.5 ? 0 : wallsBetween(school, p, at);
  const flat = Math.hypot(right, ahead);
  const behind = flat > 0.3 ? Math.max(0, -ahead / flat) : 0;
  const open = OPEN_HZ * Math.exp(-far / AIR) * (1 - (1 - BEHIND) * behind);
  const shut = walls > 0 ? WALL_HZ / walls ** 0.9 + (OPEN_HZ - WALL_HZ) * Math.max(0, 1 - walls) ** 2 : OPEN_HZ;
  return {
    x: right,
    y: dy,
    // never right inside the head, where the direction would jump
    z: -ahead - (flat < 0.5 ? 0.5 : 0),
    far,
    gain: WALL_GAIN ** walls / (1 + Math.max(0, far - NEAR) / reach),
    lowpass: Math.max(LOWEST_HZ, Math.min(open, shut)),
    wet: 1 + Math.min(1.5, far / 12) + walls * 0.25,
  };
}
