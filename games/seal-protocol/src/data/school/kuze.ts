// The old building of Kuze High School. South is +z: the gate and the front yard, then the classrooms, the corridor on
// their north side, the courtyard with the shrine, and the gym at the end of the covered walk.
import { NORTH, EAST, SOUTH, buildLine, spot, type Built, type Line, type Opening } from './build.ts';
import { KUZE_BLOCKS } from './kuzeBlocks.ts';
import { KUZE_SPOTS } from './kuzeSpots.ts';
import { LEVEL_HEIGHT, type Level, type Room, type RoomKind, type School, type Stair, type Wall } from './types.ts';

const CEILING = 3;
const BAY = 4; // the columns of the building stand this far apart, from x = -28
const SILL = 0.9;
const HEAD = 2.4;
const DOOR = 1.8; // wide
const DOOR_HEAD = 2.1;
const GYM_HIGH = 8;
const BLOCK_WALL = 2.3; // around the grounds
const GATE = 1.9; // the two gates in it, both shut: `exits` lead through them
const STAGE = 0.9; // the stage of the gym above its floor

const room = (
  id: string,
  kind: RoomKind,
  level: Level,
  [x0, z0, x1, z1]: [number, number, number, number],
  o: { high?: number; lamps?: boolean; start?: boolean } = {},
): Room => ({ id, kind, level, x0, z0, x1, z1, high: o.high ?? CEILING, lamps: !!o.lamps, start: !!o.start });

const ROOMS: Room[] = [
  room('front', 'yard', 0, [-28, 12, 28, 30], { high: 0 }),
  room('entrance', 'entrance', 0, [0, 4, 8, 12]),
  room('hall1', 'corridor', 0, [-28, 0, 28, 4]),
  room('science', 'science', 0, [-28, 4, -16, 12], { lamps: true }),
  room('class1a', 'class', 0, [-16, 4, -8, 12]),
  room('class1b', 'class', 0, [-8, 4, 0, 12], { lamps: true }),
  room('office', 'office', 0, [8, 4, 20, 12], { lamps: true, start: true }),
  room('infirmary', 'infirmary', 0, [20, 4, 28, 12], { lamps: true }),
  room('wc1', 'toilet', 0, [-22, -6, -17, 0]),
  room('stairW1', 'stairs', 0, [-28, -6, -22, 0], { high: LEVEL_HEIGHT }),
  room('stairE1', 'stairs', 0, [22, -6, 28, 0], { high: LEVEL_HEIGHT }),
  room('hall2', 'corridor', 1, [-28, 0, 28, 4]),
  room('music', 'music', 1, [-28, 4, -16, 12], { lamps: true }),
  room('class2a', 'class', 1, [-16, 4, -8, 12]),
  room('class2b', 'class', 1, [-8, 4, 0, 12], { lamps: true }),
  room('class2c', 'class', 1, [0, 4, 8, 12]),
  room('library', 'library', 1, [8, 4, 20, 12], { lamps: true }),
  room('art', 'art', 1, [20, 4, 28, 12], { lamps: true }),
  room('wc2', 'toilet', 1, [-22, -6, -17, 0], { lamps: true }),
  room('broadcast', 'broadcast', 1, [17, -6, 22, 0], { lamps: true }),
  room('stairW2', 'stairs', 1, [-28, -6, -22, 0]),
  room('stairE2', 'stairs', 1, [22, -6, 28, 0]),
  room('walk', 'corridor', 0, [17, -20, 22, 0], { high: 2.8 }),
  room('court', 'yard', 0, [-17, -6, 17, 0], { high: 0 }),
  room('garden', 'yard', 0, [-28, -20, 17, -6], { high: 0 }),
  room('gym', 'gym', 0, [-4, -38, 24, -20], { high: GYM_HIGH, lamps: true }),
];

const door = (id: string, middle: number, wide = DOOR, high = DOOR_HEAD): Opening => ({
  a: middle - wide / 2,
  b: middle + wide / 2,
  door: id,
  high,
});
const pane = (a: number, b: number, low = SILL, high = HEAD): Opening => ({ a, b, low, high });
// one wide window in each bay between two columns
const bays = (from: number, to: number, low = SILL, high = HEAD): Opening[] => {
  const out: Opening[] = [];
  for (let x = from; x < to; x += BAY) out.push(pane(x + 0.3, x + BAY - 0.3, low, high));
  return out;
};
// the corridor side of a classroom: a door at each end, windows between them
const classFront = (id: string, x: number): Opening[] => [
  door(`${id}-front`, x + 1.2),
  pane(x + 2.5, x + 5.5, 1.1, 2.1),
  door(`${id}-back`, x + 6.8),
];
const wideFront = (id: string, x: number): Opening[] => [
  door(`${id}-front`, x + 1.4),
  pane(x + 2.8, x + 5.7, 1.1, 2.1),
  pane(x + 6.3, x + 9.2, 1.1, 2.1),
  door(`${id}-back`, x + 10.6),
];
const small = (id: string): Opening[] => [door(id, -19.5, 1.6)];

const H = LEVEL_HEIGHT;
const LINES: Line[] = [
  // the south face
  {
    level: 0,
    along: 'x',
    at: 12,
    from: -28,
    to: 28,
    high: H,
    openings: [
      ...bays(-28, 0),
      pane(0.3, 1.1, 0.3, 2.3),
      door('porch-west', 2.4, 2.4, 2.3),
      pane(3.7, 4.3, 0.3, 2.3),
      door('porch-east', 5.6, 2.4, 2.3),
      pane(6.9, 7.7, 0.3, 2.3),
      ...bays(8, 24),
      pane(24.3, 25.6),
      door('infirmary-out', 26.9),
    ],
  },
  { level: 1, along: 'x', at: 12, from: -28, to: 28, high: H, openings: bays(-28, 28) },
  // between the rooms and the corridor
  {
    level: 0,
    along: 'x',
    at: 4,
    from: -28,
    to: 28,
    high: H,
    openings: [
      ...wideFront('science', -28),
      ...classFront('class1a', -16),
      ...classFront('class1b', -8),
      door('entrance', 4, 6.8, 2.6),
      ...wideFront('office', 8),
      door('infirmary-front', 21.3),
      pane(22.9, 25.4, 1.1, 2.1),
      door('infirmary-back', 26.8),
    ],
  },
  {
    level: 1,
    along: 'x',
    at: 4,
    from: -28,
    to: 28,
    high: H,
    openings: [
      ...wideFront('music', -28),
      ...classFront('class2a', -16),
      ...classFront('class2b', -8),
      ...classFront('class2c', 0),
      ...wideFront('library', 8),
      ...classFront('art', 20),
    ],
  },
  // the north side of the corridor
  {
    level: 0,
    along: 'x',
    at: 0,
    from: -28,
    to: 28,
    high: H,
    openings: [
      door('stairW1', -23.5, 3, 2.8),
      ...small('wc1'),
      ...bays(-16, -12),
      door('court', -10, 2.2),
      ...bays(-8, 16),
      door('walk', 19.5, 2.4, 2.4),
      door('stairE1', 23.5, 3, 2.8),
    ],
  },
  {
    level: 1,
    along: 'x',
    at: 0,
    from: -28,
    to: -25,
    high: H,
    openings: [door('stairW2', -26.5, 3, 2.8)],
  },
  { level: 1, along: 'x', at: 0, from: -25, to: -22, high: 1.1 },
  {
    level: 1,
    along: 'x',
    at: 0,
    from: -22,
    to: 22,
    high: H,
    openings: [...small('wc2'), ...bays(-16, 16), door('broadcast', 19.5, 1.6)],
  },
  { level: 1, along: 'x', at: 0, from: 22, to: 25, high: 1.1 },
  { level: 1, along: 'x', at: 0, from: 25, to: 28, high: H, openings: [door('stairE2', 26.5, 3, 2.8)] },
  // both floors: the ends, the walls between the rooms, and the rooms on the north side
  ...([0, 1] as const).flatMap((level): Line[] => [
    { level, along: 'z', at: -28, from: -6, to: 12, high: H, openings: [pane(1.1, 2.9)] },
    { level, along: 'z', at: 28, from: -6, to: 12, high: H, openings: [pane(1.1, 2.9)] },
    ...[-16, -8, 0, 8, 20].map((at): Line => ({ level, along: 'z', at, from: 4, to: 12, high: H })),
    { level, along: 'z', at: -22, from: -6, to: 0, high: H },
    { level, along: 'z', at: -17, from: -6, to: 0, high: H, openings: [pane(-4.6, -2.4, 1.7, 2.4)] },
    { level, along: 'z', at: 17, from: -6, to: 0, high: H },
    { level, along: 'z', at: 22, from: -6, to: 0, high: H },
    { level, along: 'x', at: -6, from: -22, to: -17, high: H, openings: [pane(-21.4, -19.9, 1.7, 2.4)] },
    // the tall window over the landing runs through both floors
    ...[-28, 22].map((x): Line => ({
      level,
      along: 'x',
      at: -6,
      from: x,
      to: x + 6,
      high: H,
      openings: [level === 0 ? pane(x + 1, x + 5, 2.7, H) : pane(x + 1, x + 5, 0, 1.6)],
    })),
  ]),
  { level: 1, along: 'x', at: -6, from: 17, to: 22, high: H, openings: [pane(17.9, 21.1)] },
  // the covered walk: a low wall to the courtyard with two gaps in it
  {
    level: 0,
    along: 'z',
    at: 17,
    from: -20,
    to: -6,
    high: 0.9,
    openings: [door('walk-far', -17, 2.2, 0.9), door('walk-near', -10, 2.2, 0.9)],
  },
  { level: 0, along: 'z', at: 22, from: -20, to: -6, high: 2.8 },
  // the gym, its high windows, and its stage
  {
    level: 0,
    along: 'x',
    at: -20,
    from: -4,
    to: 24,
    high: GYM_HIGH,
    openings: [door('gym-court', 4, 2.4, 2.4), door('gym-walk', 19.5, 2.4, 2.4)],
  },
  { level: 0, along: 'x', at: -38, from: -4, to: 24, high: GYM_HIGH, openings: bays(0, 24, 4.4, 6.8) },
  { level: 0, along: 'z', at: -4, from: -38, to: -20, high: GYM_HIGH },
  { level: 0, along: 'z', at: 24, from: -38, to: -20, high: GYM_HIGH },
  { level: 0, along: 'z', at: 2, from: -34.8, to: -23.2, high: 1 },
  { level: 0, along: 'z', at: 2, from: -38, to: -36.4, high: 1 },
  { level: 0, along: 'z', at: 2, from: -21.6, to: -20, high: 1 },
  // around the grounds
  { level: 0, along: 'x', at: 30, from: -28, to: 1.2, high: BLOCK_WALL },
  { level: 0, along: 'x', at: 30, from: 1.2, to: 6.8, high: GATE },
  { level: 0, along: 'x', at: 30, from: 6.8, to: 28, high: BLOCK_WALL },
  { level: 0, along: 'z', at: -28, from: 12, to: 30, high: BLOCK_WALL },
  { level: 0, along: 'z', at: 28, from: 12, to: 30, high: BLOCK_WALL },
  { level: 0, along: 'z', at: -28, from: -20, to: -6, high: BLOCK_WALL },
  { level: 0, along: 'x', at: -20, from: -28, to: -25.2, high: BLOCK_WALL },
  { level: 0, along: 'x', at: -20, from: -25.2, to: -22.8, high: GATE },
  { level: 0, along: 'x', at: -20, from: -22.8, to: -4, high: BLOCK_WALL },
];

const RUN = 3.6; // m along the floor for each flight; it climbs half a level
const HALF = H / 2;
// two flights beside each other and a landing at the north end; `x` is the west side, `low` and `up` the flights' sides
const staircase = (x: number, low: number, up: number): Stair[] => [
  { x0: low, z0: -RUN, x1: low + 3, z1: 0, axis: 'z', up: -1, y0: 0, y1: HALF },
  { x0: x, z0: -6, x1: x + 6, z1: -RUN, axis: 'z', up: 1, y0: HALF, y1: HALF },
  { x0: up, z0: -RUN, x1: up + 3, z1: 0, axis: 'z', up: 1, y0: HALF, y1: H },
];
// the wall between the flights: as high as a handrail over the upper one
const between = (x: number): Wall[] =>
  [0, 1, 2, 3].map(i => {
    const z1 = (-RUN / 4) * i;
    return { x0: x, x1: x, z0: z1 - RUN / 4, z1, level: 0, low: 0, high: H - (HALF / 4) * i + 0.95, window: false };
  });
const stageSteps = (z: number): Stair => ({
  x0: 2,
  x1: 3.8,
  z0: z,
  z1: z + 1.6,
  axis: 'x',
  up: -1,
  y0: 0,
  y1: STAGE,
});
// (the sides of the steps, so that nobody walks into them from beside)
const stepSides = (z: number): Wall[] =>
  [z, z + 1.6].map(at => ({ x0: 2, x1: 3.4, z0: at, z1: at, level: 0, low: 0, high: 0.75, window: false }));

const built = LINES.reduce<Built>(
  (out, line) => {
    buildLine(line, out);
    return out;
  },
  { walls: [], doors: [] },
);

export const KUZE: School = {
  rooms: ROOMS,
  walls: [...built.walls, ...between(-25), ...between(25), ...stepSides(-36.4), ...stepSides(-23.2)],
  doors: built.doors,
  stairs: [
    ...staircase(-28, -25, -28),
    ...staircase(22, 22, 25),
    { x0: -4, z0: -38, x1: 2, z1: -20, axis: 'x', up: 1, y0: STAGE, y1: STAGE },
    stageSteps(-36.4),
    stageSteps(-23.2),
  ],
  blocks: KUZE_BLOCKS,
  places: {
    stage: spot('gym', 0, -1, -29, EAST),
    music: spot('music', 1, -21.4, 7.6, SOUTH),
    science: spot('science', 0, -23.6, 8, EAST),
    shrine: spot('garden', 0, -2, -11.7, SOUTH),
  },
  spots: KUZE_SPOTS,
  start: spot('front', 0, 4, 27.4, NORTH),
  exits: { gate: spot('front', 0, 4, 29.2, NORTH), back: spot('garden', 0, -24, -19.2, SOUTH) },
};
