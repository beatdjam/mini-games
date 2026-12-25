// A small school in the agreed shape, for the tests: two floors, eight rooms round two stairwells, a yard on both sides.
//   north yard (back exit)
//   stairsW | science | class1 | gym  | stairsE     (upper floor: stairsW | music | class2 | library | stairsE)
//   corridor
//   south yard (gate, shrine)
import type { Block, Door, Level, Room, RoomKind, School, Spot, Wall } from '../../src/data/school/types.ts';

const DOOR = 1.6;
const [NORTH, HALL, SOUTH] = [0, 9, 12.4];
const COLS = [0, 5, 14, 23, 32, 37];
const [YARD_N, YARD_S] = [-6, 26];

const walls: Wall[] = [];
const doors: Door[] = [];
// a wall along x or z with gaps at `gaps` (the middles of the doors)
function wall(
  axis: 'x' | 'z',
  at: number,
  from: number,
  to: number,
  level: Level,
  gaps: number[],
  window = false,
): void {
  let start = from;
  const put = (end: number): void => {
    if (end <= start) return;
    const ends = axis === 'x' ? { x0: start, x1: end, z0: at, z1: at } : { x0: at, x1: at, z0: start, z1: end };
    if (!window) walls.push({ ...ends, level, low: 0, high: 3.6, window: false });
    else {
      walls.push({ ...ends, level, low: 0, high: 1, window: false });
      walls.push({ ...ends, level, low: 1, high: 2.4, window: true });
      walls.push({ ...ends, level, low: 2.4, high: 3.6, window: false });
    }
  };
  for (const g of gaps) {
    put(g - DOOR / 2);
    start = g + DOOR / 2;
    const [x, z] = axis === 'x' ? [g, at] : [at, g];
    doors.push({ id: `${axis}${at}-${g}-${level}`, x, z, along: axis, wide: DOOR, level });
  }
  put(to);
}
const mids = COLS.slice(0, -1).map((x, i) => (x + COLS[i + 1]) / 2);
for (const level of [0, 1] as const) {
  wall('x', NORTH, COLS[0], COLS[5], level, level === 0 ? [mids[1], mids[3]] : [], level === 1);
  wall('x', HALL, COLS[0], COLS[5], level, [3.6, mids[1] - 3, mids[1] + 3, mids[2] - 3, mids[2] + 3, mids[3], 33.4]);
  wall('x', SOUTH, COLS[0], COLS[5], level, level === 0 ? [9, 28] : [], true);
  wall('z', COLS[0], NORTH, SOUTH, level, []);
  wall('z', COLS[5], NORTH, SOUTH, level, []);
  for (const x of [COLS[1], COLS[4]]) wall('z', x, NORTH, HALL, level, []);
  wall('z', COLS[2], NORTH, HALL, level, [4.5]);
  wall('z', COLS[3], NORTH, HALL, level, [4.5]);
}
// the fence round the yards
wall('x', YARD_N, COLS[0], COLS[5], 0, []);
wall('x', YARD_S, COLS[0], COLS[5], 0, []);
for (const x of [COLS[0], COLS[5]]) {
  wall('z', x, YARD_N, NORTH, 0, []);
  wall('z', x, SOUTH, YARD_S, 0, []);
}
// the rails by the holes of the stairs
for (const x of [2.4, 34.6]) walls.push({ x0: x, x1: x, z0: 1.6, z1: 7, level: 1, low: 0, high: 1, window: false });

const room = (id: string, kind: RoomKind, level: Level, col: number, lamps = true, start = false): Room => ({
  ...{ id, kind, level, high: 3.4, lamps, start, x0: COLS[col], x1: COLS[col + 1], z0: NORTH, z1: HALL },
});
const hall = (id: string, level: Level): Room => ({
  ...{ id, kind: 'corridor', level, high: 3.4, lamps: false, start: false },
  ...{ x0: COLS[0], x1: COLS[5], z0: HALL, z1: SOUTH },
});
const yard = (id: string, z0: number, z1: number): Room => ({
  ...{ id, kind: 'yard', level: 0, high: 0, lamps: false, start: false, x0: COLS[0], x1: COLS[5], z0, z1 },
});
const rooms: Room[] = [
  ...[
    room('stairsW0', 'stairs', 0, 0, false),
    room('science', 'science', 0, 1),
    room('class1', 'class', 0, 2, true, true),
  ],
  ...[room('gym', 'gym', 0, 3), room('stairsE0', 'stairs', 0, 4, false), hall('hall0', 0)],
  ...[room('stairsW1', 'stairs', 1, 0, false), room('music', 'music', 1, 1), room('class2', 'class', 1, 2)],
  ...[room('library', 'library', 1, 3), room('stairsE1', 'stairs', 1, 4, false), hall('hall1', 1)],
  ...[yard('yardN', YARD_N, NORTH), yard('yardS', SOUTH, YARD_S)],
];

const block = (level: Level, x: number, z: number, w: number, d: number, top: number, look: string): Block => ({
  ...{ level, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top, look, yaw: 0 },
});
const desks = (level: Level): Block[] =>
  [16, 18.5, 21].flatMap(x => [2.5, 6.5].map(z => block(level, x, z, 1.1, 0.6, 0.75, 'desk')));
const blocks: Block[] = [
  ...desks(0),
  ...desks(1),
  ...[
    block(0, 8, 3, 2.4, 1, 0.9, 'desk'),
    block(0, 11.5, 3, 2.4, 1, 0.9, 'desk'),
    block(0, 27, 1.2, 1, 1, 1.1, 'vault'),
  ],
  ...[
    block(1, 9, 2.5, 2.2, 1.4, 1.1, 'piano'),
    block(1, 26, 3, 0.5, 3.4, 2, 'shelf'),
    block(1, 29, 3, 0.5, 3.4, 2, 'shelf'),
  ],
  block(0, 18, 19, 1.5, 1.5, 1.5, 'crate'),
];

const spot = (r: string, x: number, z: number, yaw = 0): Spot => {
  const level = rooms.find(o => o.id === r)?.level ?? 0;
  return { x, z, level, yaw, room: r };
};
const inside = ['science', 'class1', 'gym', 'music', 'class2', 'library'];
// a point of a room, told by its share of the width and the depth
const at = (r: string, u: number, v: number): Spot => {
  const o = rooms.find(q => q.id === r) ?? rooms[0];
  return spot(r, o.x0 + (o.x1 - o.x0) * u, o.z0 + (o.z1 - o.z0) * v);
};
const each = (list: string[], points: [number, number][]): Spot[] =>
  list.flatMap(r => points.map(([u, v]) => at(r, u, v)));

export const SMALL: School = {
  rooms,
  walls,
  doors,
  stairs: [
    { x0: 0.1, x1: 2.3, z0: 1.6, z1: 7, axis: 'z', up: -1, y0: 0, y1: 3.6 },
    { x0: 34.7, x1: 36.9, z0: 1.6, z1: 7, axis: 'z', up: -1, y0: 0, y1: 3.6 },
  ],
  blocks,
  places: {
    ...{ stage: at('gym', 0.7, 0.25), music: at('music', 0.75, 0.5) },
    ...{ science: at('science', 0.5, 0.7), shrine: at('yardS', 0.88, 0.7) },
  },
  spots: {
    trace: each([...inside, 'hall0', 'hall1'], [[0.12, 0.85]]),
    pool: each(['science', 'gym', 'hall0', 'hall1', 'library', 'yardS'], [[0.5, 0.5]]),
    paper: each(inside, [
      [0.1, 0.12],
      [0.9, 0.88],
    ]),
    relic: each(inside, [
      [0.92, 0.1],
      [0.08, 0.6],
    ]),
    supply: each(
      [...inside, 'hall0', 'hall1'],
      [
        [0.95, 0.5],
        [0.3, 0.92],
      ],
    ),
    loot: each(inside, [
      [0.5, 0.08],
      [0.7, 0.94],
    ]),
    foe: each(
      [...inside, 'hall0', 'hall1', 'yardN', 'yardS'],
      [
        [0.15, 0.4],
        [0.85, 0.4],
      ],
    ),
    anomaly: each(
      [...inside, 'hall0', 'hall1', 'yardN', 'yardS'],
      [
        [0.3, 0.6],
        [0.8, 0.6],
      ],
    ),
    switch: each(inside, [[0.45, 0.95]]),
  },
  start: spot('yardS', 9, 24.5),
  exits: { gate: spot('yardS', 9, 25.3), back: spot('yardN', 18, -5) },
};
