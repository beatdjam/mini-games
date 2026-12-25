// The school as something to stand in: floors, walls for a body, and lines for rounds and sight. Asked dozens of times
// a step, so the walls and the furniture are sorted into squares once per school.
import { LEVEL_HEIGHT } from '../data/school/types.ts';
import type { Rect, Room, School, Spot, Stair } from '../data/school/types.ts';
import type { RoomId } from '../data/ids.ts';
import { BODY } from '../data/tune.ts';
import type { Vec } from './types.ts';

const CELL = 1; // m: a square of the index
const WALL_HALF = 0.08; // m: half a wall's thickness
const SEAM = 0.45; // m: a room's floor reaches this far past its edge, so that doorways between two rooms have one
const CLEAR = 0.4; // m above the feet: what is lower does not stop a body

interface Box extends Rect {
  y0: number;
  y1: number;
  window: boolean;
}
interface Index {
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  boxes: Box[][];
  rooms: Room[][]; // with their seams
  ceilings: number[]; // the heights at which some room ends
}
const indexes = new WeakMap<School, Index>();
const NO_BOXES: Box[] = [];
const NO_ROOMS: Room[] = [];

export const inRect = (r: Rect, x: number, z: number, grow = 0): boolean =>
  x >= r.x0 - grow && x <= r.x1 + grow && z >= r.z0 - grow && z <= r.z1 + grow;
export const levelBase = (level: number): number => level * LEVEL_HEIGHT;
export const ceilingOf = (r: Room): number => levelBase(r.level) + r.high;

function buildIndex(school: School): Index {
  const x0 = Math.floor(Math.min(...school.rooms.map(r => r.x0))) - 1;
  const z0 = Math.floor(Math.min(...school.rooms.map(r => r.z0))) - 1;
  const nx = Math.ceil((Math.max(...school.rooms.map(r => r.x1)) + 1 - x0) / CELL);
  const nz = Math.ceil((Math.max(...school.rooms.map(r => r.z1)) + 1 - z0) / CELL);
  const boxes: Box[][] = Array.from({ length: nx * nz }, () => []);
  const rooms: Room[][] = Array.from({ length: nx * nz }, () => []);
  const put = <T>(into: T[][], what: T, r: Rect, grow: number): void => {
    const ax = Math.max(0, Math.floor((r.x0 - grow - x0) / CELL));
    const bx = Math.min(nx - 1, Math.floor((r.x1 + grow - x0) / CELL));
    const az = Math.max(0, Math.floor((r.z0 - grow - z0) / CELL));
    const bz = Math.min(nz - 1, Math.floor((r.z1 + grow - z0) / CELL));
    for (let cz = az; cz <= bz; cz++) for (let cx = ax; cx <= bx; cx++) into[cz * nx + cx].push(what);
  };
  for (const w of school.walls) {
    const base = levelBase(w.level);
    const box: Box = {
      x0: Math.min(w.x0, w.x1) - WALL_HALF,
      x1: Math.max(w.x0, w.x1) + WALL_HALF,
      z0: Math.min(w.z0, w.z1) - WALL_HALF,
      z1: Math.max(w.z0, w.z1) + WALL_HALF,
      y0: base + w.low,
      y1: base + w.high,
      window: w.window,
    };
    put(boxes, box, box, 0.001);
  }
  for (const b of school.blocks) {
    const base = levelBase(b.level);
    const box: Box = { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: base, y1: base + b.top, window: false };
    put(boxes, box, box, 0.001);
  }
  for (const r of school.rooms) put(rooms, r, r, SEAM);
  const ceilings = [...new Set(school.rooms.filter(r => r.high > 0).map(ceilingOf))];
  return { x0, z0, nx, nz, boxes, rooms, ceilings };
}
export function indexOf(school: School): Index {
  let i = indexes.get(school);
  if (!i) {
    i = buildIndex(school);
    indexes.set(school, i);
  }
  return i;
}
const cellOf = (i: Index, x: number, z: number): number => {
  const cx = Math.floor((x - i.x0) / CELL);
  const cz = Math.floor((z - i.z0) / CELL);
  return cx < 0 || cz < 0 || cx >= i.nx || cz >= i.nz ? -1 : cz * i.nx + cx;
};
const roomsNear = (i: Index, x: number, z: number): Room[] => {
  const c = cellOf(i, x, z);
  return c < 0 ? NO_ROOMS : i.rooms[c];
};

// 0 at the foot of the stair .. 1 at its head
function climb(s: Stair, x: number, z: number): number {
  const t = s.axis === 'x' ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0);
  return Math.max(0, Math.min(1, s.up > 0 ? t : 1 - t));
}
const rampAt = (s: Stair, x: number, z: number): number => s.y0 + (s.y1 - s.y0) * climb(s, x, z);

// The floor heights at a point: the ramp of a stair, or else the ground and the upper floor. None outside the school.
export function floorsAt(school: School, x: number, z: number): number[] {
  const ramps = school.stairs.filter(s => inRect(s, x, z)).map(s => rampAt(s, x, z));
  if (ramps.length) return ramps;
  const levels = new Set<number>();
  for (const r of roomsNear(indexOf(school), x, z)) if (inRect(r, x, z, SEAM)) levels.add(levelBase(r.level));
  return [...levels];
}
// the floor under feet at height y: the highest one that can be stepped onto, or the lowest there is
export function floorAt(school: School, x: number, z: number, y: number): number {
  let best = -Infinity;
  let low = Infinity;
  for (const f of floorsAt(school, x, z)) {
    if (f <= y + BODY.stepUp && f > best) best = f;
    if (f < low) low = f;
  }
  if (best > -Infinity) return best;
  return low < Infinity ? low : 0;
}

// where a spot is, on the floor that is really there (a landing or a stage may be higher than its level)
export const spotVec = (school: School, s: Spot): Vec => ({
  x: s.x,
  y: floorAt(school, s.x, s.z, levelBase(s.level)),
  z: s.z,
});

export function roomOf(school: School, x: number, z: number, y: number): Room | null {
  const level = y > LEVEL_HEIGHT - 0.9 ? 1 : 0;
  let best: Room | null = null;
  let bestArea = Infinity;
  for (const r of roomsNear(indexOf(school), x, z)) {
    if (!inRect(r, x, z)) continue;
    // a stairwell may be told only on the ground floor: it still counts for someone near its head
    const area = (r.x1 - r.x0) * (r.z1 - r.z0) + (r.level === level ? 0 : 1e6);
    if (area < bestArea) {
      best = r;
      bestArea = area;
    }
  }
  return best;
}
export const roomAt = (school: School, x: number, z: number, y: number): RoomId | null =>
  roomOf(school, x, z, y)?.id ?? null;

// Whether a body with its feet at `y` has room for a circle of radius r here
export function isClear(school: School, x: number, z: number, y: number, r: number): boolean {
  const i = indexOf(school);
  for (let cz = Math.floor((z - r - i.z0) / CELL); cz <= Math.floor((z + r - i.z0) / CELL); cz++)
    for (let cx = Math.floor((x - r - i.x0) / CELL); cx <= Math.floor((x + r - i.x0) / CELL); cx++) {
      if (cx < 0 || cz < 0 || cx >= i.nx || cz >= i.nz) continue;
      for (const b of i.boxes[cz * i.nx + cx]) {
        if (b.y1 <= y + CLEAR || b.y0 >= y + BODY.tall) continue;
        const dx = x - Math.max(b.x0, Math.min(b.x1, x));
        const dz = z - Math.max(b.z0, Math.min(b.z1, z));
        if (dx * dx + dz * dz < r * r) return false;
      }
    }
  return true;
}
function pushOut(i: Index, p: Vec, r: number): void {
  for (let cz = Math.floor((p.z - r - i.z0) / CELL); cz <= Math.floor((p.z + r - i.z0) / CELL); cz++)
    for (let cx = Math.floor((p.x - r - i.x0) / CELL); cx <= Math.floor((p.x + r - i.x0) / CELL); cx++) {
      if (cx < 0 || cz < 0 || cx >= i.nx || cz >= i.nz) continue;
      for (const b of i.boxes[cz * i.nx + cx]) {
        if (b.y1 <= p.y + CLEAR || b.y0 >= p.y + BODY.tall) continue;
        const dx = p.x - Math.max(b.x0, Math.min(b.x1, p.x));
        const dz = p.z - Math.max(b.z0, Math.min(b.z1, p.z));
        const dd = dx * dx + dz * dz;
        if (dd >= r * r) continue;
        if (dd > 1e-9) {
          const d = Math.sqrt(dd);
          p.x += (dx / d) * (r - d);
          p.z += (dz / d) * (r - d);
          continue;
        }
        // the middle is inside: out by the nearest side
        const outs = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z];
        const side = outs.indexOf(Math.min(...outs));
        if (side === 0) p.x = b.x0 - r;
        else if (side === 1) p.x = b.x1 + r;
        else if (side === 2) p.z = b.z0 - r;
        else p.z = b.z1 + r;
      }
    }
}
// takes the move if there is a floor to stand on that is neither a wall nor a drop
function tryMove(school: School, i: Index, p: Vec, dx: number, dz: number, r: number): boolean {
  const to = { x: p.x + dx, y: p.y, z: p.z + dz };
  pushOut(i, to, r);
  pushOut(i, to, r);
  if (!floorsAt(school, to.x, to.z).length) return false;
  const y = floorAt(school, to.x, to.z, p.y);
  if (Math.abs(y - p.y) > BODY.stepUp || !isClear(school, to.x, to.z, y, r - 0.02)) return false;
  p.x = to.x;
  p.y = y;
  p.z = to.z;
  return true;
}
// Moves a body by (dx, dz), sliding along what is in the way
export function moveBody(school: School, p: Vec, dx: number, dz: number, r: number): void {
  const i = indexOf(school);
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.6)));
  for (let k = 0; k < n; k++) {
    if (tryMove(school, i, p, dx / n, dz / n, r)) continue;
    if (!tryMove(school, i, p, dx / n, 0, r)) tryMove(school, i, p, 0, dz / n, r);
  }
}

export interface Hit extends Vec {
  d: number;
  what: 'none' | 'wall' | 'floor';
}
// how far along the line the box begins, or Infinity
function enter(b: Box, o: Vec, d: Vec): number {
  let t0 = 0;
  let t1 = Infinity;
  if (Math.abs(d.x) < 1e-9) {
    if (o.x < b.x0 || o.x > b.x1) return Infinity;
  } else {
    const a = (b.x0 - o.x) / d.x;
    const c = (b.x1 - o.x) / d.x;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  if (Math.abs(d.z) < 1e-9) {
    if (o.z < b.z0 || o.z > b.z1) return Infinity;
  } else {
    const a = (b.z0 - o.z) / d.z;
    const c = (b.z1 - o.z) / d.z;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  if (Math.abs(d.y) < 1e-9) {
    if (o.y < b.y0 || o.y > b.y1) return Infinity;
  } else {
    const a = (b.y0 - o.y) / d.y;
    const c = (b.y1 - o.y) / d.y;
    t0 = Math.max(t0, Math.min(a, c));
    t1 = Math.min(t1, Math.max(a, c));
  }
  return t0 <= t1 ? t0 : Infinity;
}
function boxesAlong(i: Index, o: Vec, d: Vec, max: number, sight: boolean): number {
  let cx = Math.floor((o.x - i.x0) / CELL);
  let cz = Math.floor((o.z - i.z0) / CELL);
  const sx = d.x > 0 ? 1 : -1;
  const sz = d.z > 0 ? 1 : -1;
  const ex = Math.abs(d.x) < 1e-9 ? Infinity : CELL / Math.abs(d.x);
  const ez = Math.abs(d.z) < 1e-9 ? Infinity : CELL / Math.abs(d.z);
  let tx = ex === Infinity ? Infinity : (i.x0 + (cx + (sx > 0 ? 1 : 0)) * CELL - o.x) / d.x;
  let tz = ez === Infinity ? Infinity : (i.z0 + (cz + (sz > 0 ? 1 : 0)) * CELL - o.z) / d.z;
  let best = max;
  for (let t = 0; t <= best;) {
    const boxes = cx < 0 || cz < 0 || cx >= i.nx || cz >= i.nz ? NO_BOXES : i.boxes[cz * i.nx + cx];
    for (const b of boxes) if (!(sight && b.window)) best = Math.min(best, enter(b, o, d));
    if (tx === Infinity && tz === Infinity) break;
    if (tx < tz) {
      t = tx;
      tx += ex;
      cx += sx;
    } else {
      t = tz;
      tz += ez;
      cz += sz;
    }
  }
  return best;
}
// floors, ceilings and the slopes of the stairs
function slabsAlong(school: School, i: Index, o: Vec, d: Vec, max: number): number {
  if (Math.abs(d.y) < 1e-9) return max;
  let best = max;
  const cross = (y: number, there: (x: number, z: number) => boolean): void => {
    const t = (y - o.y) / d.y;
    if (t > 1e-4 && t < best && there(o.x + d.x * t, o.z + d.z * t)) best = t;
  };
  const onStair = (x: number, z: number): boolean => school.stairs.some(s => inRect(s, x, z));
  if (d.y < 0) cross(0, () => true);
  cross(LEVEL_HEIGHT, (x, z) => !onStair(x, z) && roomsNear(i, x, z).some(r => r.level === 1 && inRect(r, x, z)));
  if (d.y > 0)
    for (const y of i.ceilings)
      cross(
        y,
        (x, z) => !onStair(x, z) && roomsNear(i, x, z).some(r => r.high > 0 && ceilingOf(r) === y && inRect(r, x, z)),
      );
  for (const s of school.stairs) {
    // the ramp is the plane y = a + k * u, u along its axis
    const k = ((s.y1 - s.y0) / (s.axis === 'x' ? s.x1 - s.x0 : s.z1 - s.z0)) * s.up;
    const u0 = s.axis === 'x' ? s.x0 : s.z0;
    const a = (s.up > 0 ? s.y0 : s.y1) - k * u0;
    const [ou, du] = s.axis === 'x' ? [o.x, d.x] : [o.z, d.z];
    const down = d.y - k * du;
    if (Math.abs(down) < 1e-9) continue;
    const t = (a + k * ou - o.y) / down;
    if (t > 1e-4 && t < best && inRect(s, o.x + d.x * t, o.z + d.z * t)) best = t;
  }
  return best;
}
// The first thing a round meets. `dir` has length 1. With `sight`, windows let it through.
export function ray(school: School, from: Vec, dir: Vec, max: number, sight = false): Hit {
  const i = indexOf(school);
  const wall = boxesAlong(i, from, dir, max, sight);
  const d = slabsAlong(school, i, from, dir, wall);
  const what = d < wall ? 'floor' : wall < max ? 'wall' : 'none';
  return { d, what, x: from.x + dir.x * d, y: from.y + dir.y * d, z: from.z + dir.z * d };
}
// whether nothing stands between two points
export function sees(school: School, a: Vec, b: Vec): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-6) return true;
  return ray(school, a, { x: dx / d, y: dy / d, z: dz / d }, d - 0.01, true).what === 'none';
}
