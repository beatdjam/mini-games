// Small helpers to write a plan down: a wall with its openings, a piece of furniture, a place to put something.
import type { Block, Door, Level, Spot, Wall } from './types.ts';

// which way a thing looks: its back is to the wall or the furniture behind it
export const NORTH = 0; // -z
export const WEST = Math.PI / 2; // -x
export const SOUTH = Math.PI; // +z
export const EAST = -Math.PI / 2; // +x

export interface Opening {
  a: number; // along the wall (m)
  b: number;
  door?: string; // people pass; the name of the door
  low?: number; // a window from here...
  high: number; // ...to here (m)
}
export interface Line {
  level: Level;
  along: 'x' | 'z';
  at: number; // the other coordinate
  from: number;
  to: number;
  high: number;
  openings?: Opening[]; // in order
}
export interface Built {
  walls: Wall[];
  doors: Door[];
}

export function buildLine(line: Line, out: Built): void {
  const { level, along, at, high } = line;
  const put = (a: number, b: number, low: number, top: number, window = false): void => {
    if (b - a < 0.001 || top - low < 0.001) return;
    const ends = along === 'x' ? { x0: a, z0: at, x1: b, z1: at } : { x0: at, z0: a, x1: at, z1: b };
    out.walls.push({ ...ends, level, low, high: top, window });
  };
  let done = line.from;
  for (const o of line.openings ?? []) {
    put(done, o.a, 0, high);
    if (o.door !== undefined) {
      const middle = (o.a + o.b) / 2;
      const [x, z] = along === 'x' ? [middle, at] : [at, middle];
      out.doors.push({ id: o.door, x, z, along, wide: o.b - o.a, level });
    } else {
      put(o.a, o.b, 0, o.low ?? 0);
      put(o.a, o.b, o.low ?? 0, o.high, true);
    }
    put(o.a, o.b, o.high, high);
    done = o.b;
  }
  put(done, line.to, 0, high);
}

// furniture by its middle and its size along x and z
export const block = (
  look: string,
  level: Level,
  x: number,
  z: number,
  wide: number,
  deep: number,
  top: number,
  yaw = 0,
): Block => ({ x0: x - wide / 2, z0: z - deep / 2, x1: x + wide / 2, z1: z + deep / 2, level, top, look, yaw });

export const spot = (room: string, level: Level, x: number, z: number, yaw: number): Spot => ({
  x,
  z,
  level,
  yaw,
  room,
});
