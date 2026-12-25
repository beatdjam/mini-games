// The plan as somebody walks it: a person with a radius of 0.35 m starts at the gate and tries every step.
import { describe, expect, it } from 'vitest';
import { KUZE } from '../../src/data/school/kuze.ts';
import { LEVEL_HEIGHT, type Rect, type Room, type Spot, type Wall } from '../../src/data/school/types.ts';
import { PLACES } from '../../src/data/ids.ts';

const RADIUS = 0.35;
const HALF_WALL = 0.08; // the view draws the walls this thick on each side
const TALL = 1.7;
const STEP_UP = 0.3; // what a foot climbs
const CELL = 0.125;
const ALLOWED_DEAD_ENDS = ['broadcast', 'wc1', 'wc2'];

const inside = (r: Rect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
const distance = (r: Rect, x: number, z: number): number =>
  Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
const floorOf = (level: number): number => level * LEVEL_HEIGHT;

// where the feet stand at a point, coming from the height `y`
function ground(x: number, z: number, y: number): number | null {
  let best: number | null = null;
  const consider = (height: number): void => {
    if (Math.abs(height - y) <= STEP_UP && (best === null || Math.abs(height - y) < Math.abs(best - y))) best = height;
  };
  const ramps = KUZE.stairs.filter(s => inside(s, x, z));
  for (const s of ramps) {
    const [from, to] = s.axis === 'x' ? [s.x0, s.x1] : [s.z0, s.z1];
    const part = ((s.axis === 'x' ? x : z) - from) / (to - from);
    consider(s.y0 + (s.y1 - s.y0) * (s.up === 1 ? part : 1 - part));
  }
  if (!ramps.length) for (const r of KUZE.rooms) if (inside(r, x, z)) consider(floorOf(r.level));
  return best;
}
const solids = [
  ...KUZE.walls.map(w => ({
    rect: w as Rect,
    y0: floorOf(w.level) + w.low,
    y1: floorOf(w.level) + w.high,
    pad: HALF_WALL,
  })),
  ...KUZE.blocks.map(b => ({ rect: b as Rect, y0: floorOf(b.level), y1: floorOf(b.level) + b.top, pad: 0 })),
];
const free = (x: number, z: number, y: number): boolean =>
  solids.every(s => s.y1 <= y + STEP_UP || s.y0 >= y + TALL || distance(s.rect, x, z) >= RADIUS + s.pad);

function walk(): Set<string> {
  const seen = new Set<string>();
  const key = (i: number, k: number, y: number): string => `${i},${k},${y > LEVEL_HEIGHT - STEP_UP ? 1 : 0}`;
  const todo: [number, number, number][] = [[Math.round(KUZE.start.x / CELL), Math.round(KUZE.start.z / CELL), 0]];
  seen.add(key(...todo[0]));
  for (let at = todo.pop(); at; at = todo.pop()) {
    for (const [di, dk] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const [i, k] = [at[0] + di, at[1] + dk];
      const y = ground(i * CELL, k * CELL, at[2]);
      if (y === null || seen.has(key(i, k, y)) || !free(i * CELL, k * CELL, y)) continue;
      seen.add(key(i, k, y));
      todo.push([i, k, y]);
    }
  }
  return seen;
}
const reached = walk();
const near = (s: Spot, within = CELL): boolean => {
  const reach = Math.ceil(within / CELL);
  const [i, k] = [Math.round(s.x / CELL), Math.round(s.z / CELL)];
  for (let di = -reach; di <= reach; di++)
    for (let dk = -reach; dk <= reach; dk++) if (reached.has(`${i + di},${k + dk},${s.level}`)) return true;
  return false;
};
const everySpot = (): [string, Spot][] => [
  ...Object.entries(KUZE.spots).flatMap(([kind, list]) => list.map((s, i): [string, Spot] => [`${kind} ${i}`, s])),
  ...PLACES.map((id): [string, Spot] => [`place ${id}`, KUZE.places[id]]),
  ['gate', KUZE.exits.gate],
  ['back', KUZE.exits.back],
];

describe('the old building of Kuze', () => {
  it('every spot, place and exit can be walked to from the gate', () => {
    expect(
      everySpot()
        .filter(([, s]) => !near(s))
        .map(([name, s]) => `${name} ${s.room} ${s.x},${s.z}`),
    ).toEqual([]);
  });
  it('every spot lies in the room it names, clear of walls and furniture', () => {
    const wrong = everySpot().filter(([, s]) => {
      const room = KUZE.rooms.find(r => r.id === s.room);
      const blocked = KUZE.blocks.some(b => b.level === s.level && distance(b, s.x, s.z) < 0.05);
      return !room || room.level !== s.level || !inside(room, s.x, s.z) || blocked;
    });
    expect(wrong.map(([name]) => name)).toEqual([]);
  });
  it('every room can be entered', () => {
    const entered = (r: Room): boolean =>
      [...reached].some(cell => {
        const [i, k, level] = cell.split(',').map(Number);
        return level === r.level && inside(r, i * CELL, k * CELL);
      });
    expect(KUZE.rooms.filter(r => !entered(r)).map(r => r.id)).toEqual([]);
  });
  it('every room has two ways out, except the broadcasting room and the toilets', () => {
    const onEdge = (r: Room, x: number, z: number): boolean => distance(r, x, z) < 0.01;
    for (const r of KUZE.rooms) {
      const ways = KUZE.doors.filter(d => d.level === r.level && onEdge(r, d.x, d.z)).length;
      const flights = r.kind === 'stairs' ? 1 : 0; // the other floor
      const beside = r.kind === 'yard' ? 1 : 0; // the yards lie open to each other
      const least = ALLOWED_DEAD_ENDS.includes(r.id) ? 1 : 2;
      expect(ways + flights + beside, r.id).toBeGreaterThanOrEqual(least);
    }
  });
  it('the edge of every room is a wall, a door, or another part of the same yard', () => {
    const holes: string[] = [];
    const covers = (w: Wall, level: number, x: number, z: number): boolean =>
      w.level === level && w.low <= 0.8 && w.high >= 0.8 && distance(w, x, z) < 0.01;
    for (const r of KUZE.rooms) {
      const test = (x: number, z: number): void => {
        const wall = KUZE.walls.some(w => covers(w, r.level, x, z));
        const door = KUZE.doors.some(
          d =>
            d.level === r.level &&
            Math.abs(d.along === 'x' ? d.z - z : d.x - x) < 0.01 &&
            Math.abs(d.along === 'x' ? d.x - x : d.z - z) <= d.wide / 2 + 0.01,
        );
        const yards =
          r.kind === 'yard' && KUZE.rooms.filter(o => o.kind === 'yard' && distance(o, x, z) < 0.01).length > 1;
        if (!wall && !door && !yards) holes.push(`${r.id} ${x.toFixed(2)},${z.toFixed(2)}`);
      };
      for (let x = r.x0 + 0.05; x < r.x1; x += 0.1) [r.z0, r.z1].forEach(z => test(x, z));
      for (let z = r.z0 + 0.05; z < r.z1; z += 0.1) [r.x0, r.x1].forEach(x => test(x, z));
    }
    expect(holes).toEqual([]);
  });
  it('the furniture stands inside its room, off the walls and out of the doorways', () => {
    for (const b of KUZE.blocks) {
      const middle = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2] as const;
      const room = KUZE.rooms.find(r => r.level === b.level && inside(r, ...middle));
      expect(room, `${b.look} ${middle}`).toBeDefined();
      if (!room) continue;
      const margin = Math.min(b.x0 - room.x0, room.x1 - b.x1, b.z0 - room.z0, room.z1 - b.z1);
      expect(margin, `${b.look} in ${room.id}`).toBeGreaterThanOrEqual(room.id === 'gym' ? 0.05 : 0.045);
      for (const d of KUZE.doors)
        if (d.level === b.level) expect(distance(b, d.x, d.z), `${b.look} at ${d.id}`).toBeGreaterThan(0.55);
    }
  });
  it('both staircases lead from one floor to the other', () => {
    for (const [x, up] of [
      [-23.5, -26.5],
      [23.5, 26.5],
    ]) {
      expect(reached.has(`${x / CELL},8,0`)).toBe(true);
      expect(reached.has(`${up / CELL},8,1`)).toBe(true);
      let y = 0;
      const path = [
        [x, 0.5, x, -4.8],
        [x, -4.8, up, -4.8],
        [up, -4.8, up, 0.5],
      ];
      for (const [x0, z0, x1, z1] of path)
        for (let t = 0; t <= 1; t += 0.02) {
          const at = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t] as const;
          const next = ground(...at, y);
          expect(next, `${at}`).not.toBeNull();
          y = next ?? y;
          expect(free(...at, y), `${at} at ${y}`).toBe(true);
        }
      expect(y).toBeCloseTo(LEVEL_HEIGHT);
    }
  });
  it('a trace has a whole wall behind it, as wide as a cupboard door', () => {
    for (const s of KUZE.spots.trace) {
      const [bx, bz] = [Math.sin(s.yaw), Math.cos(s.yaw)];
      for (const aside of [-0.6, 0, 0.6])
        for (const high of [0.5, 1.2, 1.9]) {
          const [x, z] = [s.x + bx * 0.5 + bz * aside, s.z + bz * 0.5 + bx * aside];
          const wall = KUZE.walls.some(
            w => !w.window && w.level === s.level && w.low <= high && w.high >= high && distance(w, x, z) < 0.12,
          );
          expect(wall, `${s.room} ${s.x},${s.z}`).toBe(true);
        }
    }
  });
  it('there are as many spots as the rules draw from, and a switch for every room with lamps', () => {
    const least = { trace: 10, pool: 6, paper: 12, relic: 10, supply: 10, loot: 12, foe: 30, anomaly: 12 };
    for (const [kind, count] of Object.entries(least))
      expect(KUZE.spots[kind as keyof typeof least].length, kind).toBeGreaterThanOrEqual(count);
    expect(KUZE.spots.switch.map(s => s.room).sort()).toEqual(
      KUZE.rooms
        .filter(r => r.lamps)
        .map(r => r.id)
        .sort(),
    );
  });
});
