// Questions about the plan that several parts of the picture ask.
import { LEVEL_HEIGHT, type Level, type Rect, type Room, type School, type Spot } from '../../data/school/types.ts';

export const HALF_WALL = 0.08; // m from the middle of a wall to its face
export const floorOf = (level: Level): number => level * LEVEL_HEIGHT;
export const holds = (r: Rect, x: number, z: number, slack = 0): boolean =>
  x >= r.x0 - slack && x <= r.x1 + slack && z >= r.z0 - slack && z <= r.z1 + slack;

// The room at a place. Outside the upper floor there is the yard below; -1 is beyond the grounds.
export function roomAt(school: School, level: Level, x: number, z: number): number {
  const here = school.rooms.findIndex(r => r.level === level && holds(r, x, z));
  return here >= 0 || level === 0 ? here : school.rooms.findIndex(r => r.kind === 'yard' && holds(r, x, z));
}
// where a person or a camera is, by its height as well
export const roomOf = (school: School, x: number, y: number, z: number): number =>
  roomAt(school, y > LEVEL_HEIGHT - 0.35 ? 1 : 0, x, z);

// Which walls the edges of a room have (west, north, east, south), for the dark corners: the parts of a yard and the
// open sides of the covered walk have none.
export function walledSides(school: School, room: Room): [number, number, number, number] {
  const covered = (alongX: boolean, at: number, from: number, to: number): number => {
    const width = school.walls
      .filter(
        w =>
          w.level === room.level &&
          w.high > 2 &&
          Math.abs((alongX ? w.z0 : w.x0) - at) < 0.01 &&
          (alongX ? w.z0 === w.z1 : w.x0 === w.x1),
      )
      .map(w => (alongX ? [w.x0, w.x1] : [w.z0, w.z1]))
      .reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
    return width > (to - from) * 0.4 ? 1 : 0;
  };
  return [
    covered(false, room.x0, room.z0, room.z1),
    covered(true, room.z0, room.x0, room.x1),
    covered(false, room.x1, room.z0, room.z1),
    covered(true, room.z1, room.x0, room.x1),
  ];
}

export interface Backing {
  kind: 'wall' | 'block' | 'none';
  distance: number; // from the spot to it (m)
  top: number; // of the furniture, over the floor (m)
  deep: number; // how far the furniture goes back (m)
}
// what a spot has its back to
export function backing(school: School, spot: Spot, within = 1.1): Backing {
  const [dx, dz] = [Math.sin(spot.yaw), Math.cos(spot.yaw)]; // backwards
  const STEP = 0.02;
  for (let d = 0; d <= within; d += STEP) {
    const [x, z] = [spot.x + dx * d, spot.z + dz * d];
    const hit = school.blocks.find(b => b.level === spot.level && holds(b, x, z));
    if (hit) {
      let deep = STEP;
      while (deep < 3 && holds(hit, x + dx * deep, z + dz * deep)) deep += STEP;
      return { kind: 'block', distance: d, top: hit.top, deep };
    }
    if (school.walls.some(w => w.level === spot.level && w.high > 1.2 && holds(w, x, z, HALF_WALL)))
      return { kind: 'wall', distance: d, top: 0, deep: 0 };
  }
  return { kind: 'none', distance: within, top: 0, deep: 0 };
}

// How warm the lamps of a room burn: 0 the green white of a tube .. 1 an old bulb
const WARMTH: Partial<Record<Room['kind'], number>> = { library: 0.85, music: 0.7, broadcast: 0.55, art: 0.25 };
export const warmth = (room: Room): number => WARMTH[room.kind] ?? 0;

export interface Fixture {
  x: number;
  y: number;
  z: number;
  dead: boolean; // its tube has gone long ago
}
// the ceiling lamps of a room: tubes along x, in even rows
export function lampGrid(room: Room): { across: number; deep: number } {
  if (room.kind === 'gym') return { across: 4, deep: 2 };
  const [w, d] = [room.x1 - room.x0, room.z1 - room.z0];
  if (room.kind === 'corridor') return { across: Math.max(1, Math.round(w / 8)), deep: Math.max(1, Math.round(d / 8)) };
  return { across: Math.max(1, Math.round(w / 4)), deep: d > 6.5 ? 2 : 1 };
}
export function fixtures(room: Room): Fixture[] {
  if (!room.high || room.kind === 'stairs') return [];
  const { across, deep } = lampGrid(room);
  const y = floorOf(room.level) + room.high - (room.kind === 'gym' ? 1.2 : room.kind === 'corridor' ? 0.07 : 0.42);
  const out: Fixture[] = [];
  // (about one in three is dead, never all of them)
  const dead = (i: number): boolean => (i * 7 + Math.round(room.x0 + room.z0)) % 3 === 0 && across * deep > 1;
  for (let k = 0; k < deep; k++)
    for (let i = 0; i < across; i++)
      out.push({
        x: room.x0 + ((i + 0.5) / across) * (room.x1 - room.x0),
        y,
        z: room.z0 + ((k + 0.5) / deep) * (room.z1 - room.z0),
        dead: dead(k * across + i),
      });
  return out;
}
