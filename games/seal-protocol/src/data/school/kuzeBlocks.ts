// The furniture of the old building, room by room.
import { EAST, NORTH, SOUTH, WEST, block } from './build.ts';
import type { Block, Level } from './types.ts';

const DESK = 0.72; // m high
type Seat = [x: number, z: number, yaw?: number];

const lectern = (level: Level, x: number): Block => block('lectern', level, x + 1.5, 8, 0.6, 1.1, 1.05, EAST);
const cubbies = (level: Level, x: number): Block[] => [
  block('cubby', level, x + 7.68, 7.9, 0.42, 4.8, 0.95, WEST),
  block('broom', level, x + 7.68, 11.6, 0.5, 0.5, 1.8, WEST),
];
// a desk with its chair behind it; the pupils look west, with the windows on their left
const desk = (level: Level, x: number, [dx, z, yaw = 0]: Seat): Block =>
  block('desk', level, x + dx, z, 0.95, 0.66, DESK, WEST + yaw);
const rows = (level: Level, x: number, seats: Seat[]): Block[] => seats.map(seat => desk(level, x, seat));

const ENTRANCE: Block[] = [
  block('shoes', 0, 0.3, 8.7, 0.42, 4.4, 1.7, EAST),
  block('shoesTwin', 0, 4, 8.7, 0.8, 4.4, 1.7, EAST),
  block('shoes', 0, 7.7, 8.7, 0.42, 4.4, 1.7, WEST),
  block('umbrella', 0, 7.65, 5.5, 0.4, 1, 0.6, WEST),
];
const SCIENCE: Block[] = [
  block('labDesk', 0, -25.9, 8, 0.8, 2.6, 0.9, EAST),
  block('labTable', 0, -20.9, 6.3, 1.3, 2, 0.8, EAST),
  block('labTable', 0, -20.9, 9.9, 1.3, 2, 0.8, EAST),
  block('labTable', 0, -18, 6.7, 1.3, 1.9, 0.8, EAST),
  block('labTable', 0, -18, 9.9, 1.3, 1.9, 0.8, EAST),
  block('specimens', 0, -23.2, 11.66, 3.2, 0.44, 1.05, NORTH),
  block('anatomy', 0, -27.5, 11.4, 0.6, 0.6, 1.8, EAST),
  block('sheeted', 0, -27.5, 5.5, 0.6, 0.6, 1.7, EAST),
];
const CLASS1A: Block[] = [
  lectern(0, -16),
  ...rows(0, -16, [
    [3, 5.7],
    [3, 7.2, 0.06],
    [3, 8.7],
    [3, 10.2, -0.05],
    [4.35, 5.7, -0.07],
    [4.35, 7.2],
    [4.35, 8.7, 0.1],
    [4.35, 10.2],
    [5.7, 5.7],
    [5.7, 7.2, 0.05],
    [5.7, 8.7],
    [5.7, 10.2, 0.12],
  ]),
  ...cubbies(0, -16),
];
// somebody pushed everything against the back door from the inside, and took it down again
const CLASS1B: Block[] = [
  lectern(0, -8),
  block('deskPile', 0, -3.3, 5.1, 2.2, 0.9, 1.3, NORTH),
  ...rows(0, -8, [
    [3, 7.2],
    [3, 8.7, 0.1],
    [3, 10.2],
    [4.35, 8.7, -0.2],
    [4.35, 10.2],
    [5.7, 10.2, 0.25],
  ]),
  ...cubbies(0, -8),
];
const OFFICE: Block[] = [
  ...[11.4, 12.55, 13.7].flatMap(x => [
    block('officeDesk', 0, x, 7.55, 1.14, 0.7, DESK, NORTH),
    block('officeDesk', 0, x, 8.25, 1.14, 0.7, DESK, SOUTH),
  ]),
  ...[16.2, 17.35].flatMap(x => [
    block('officeDesk', 0, x, 7.55, 1.14, 0.7, DESK, NORTH),
    block('officeDesk', 0, x, 8.25, 1.14, 0.7, DESK, SOUTH),
  ]),
  block('cabinet', 0, 19.74, 7.8, 0.42, 3.6, 1.85, WEST),
  block('copier', 0, 8.5, 10.9, 0.7, 1, 1.05, EAST),
  block('shelfLow', 0, 14, 11.72, 4.6, 0.36, 0.85, NORTH),
];
const INFIRMARY: Block[] = [
  block('bed', 0, 21.2, 7.2, 2, 0.95, 0.62, EAST),
  block('bed', 0, 21.2, 9.9, 2, 0.95, 0.62, EAST),
  block('screen', 0, 21.4, 8.55, 2.2, 0.12, 1.75, NORTH),
  block('medicine', 0, 27.74, 7.6, 0.42, 1.8, 1.8, WEST),
  block('officeDesk', 0, 25.2, 11.55, 1.2, 0.7, DESK, NORTH),
];
const toilet = (level: Level): Block[] => [
  block('stalls', level, -21.25, -3.6, 1.4, 4.6, 1.95, EAST),
  block('basins', level, -17.35, -3.5, 0.5, 2.4, 0.85, WEST),
];
const MUSIC: Block[] = [
  block('piano', 1, -25.3, 10, 1.5, 2, 1, NORTH),
  block('organ', 1, -27.55, 6.6, 0.5, 1.3, 1, EAST),
  block('musicChairs', 1, -17.4, 6.6, 1.9, 0.5, 0.85, WEST),
  block('musicChairs', 1, -17.4, 10.6, 1.9, 0.5, 0.85, WEST),
  block('stand', 1, -19.4, 9.3, 0.4, 0.4, 1.15, WEST),
  block('stand', 1, -19.6, 10.7, 0.4, 0.4, 1.15, WEST),
  block('timpani', 1, -21, 11.3, 0.8, 0.8, 0.85, NORTH),
  block('shelfLow', 1, -16.28, 8.6, 0.36, 1.6, 0.85, WEST),
];
const CLASS2A: Block[] = [
  lectern(1, -16),
  ...rows(1, -16, [
    [3, 5.7],
    [3, 7.2],
    [3, 8.7, 0.08],
    [4.35, 5.7],
    [4.35, 7.2, -0.06],
    [4.35, 10.2, 0.05],
    [5.7, 7.2],
    [5.7, 8.7, -0.1],
    [5.7, 10.2],
  ]),
  ...cubbies(1, -16),
];
// swept: everything is stacked at the back, as before the summer holidays
const CLASS2B: Block[] = [
  lectern(1, -8),
  block('deskPile', 1, -2.1, 9.6, 1, 3, 1.3, WEST),
  ...rows(1, -8, [[3.4, 10.4, 0.5]]),
  ...cubbies(1, -8),
];
// chairs in a ring, all looking at the middle
const CLASS2C: Block[] = [
  lectern(1, 0),
  ...[0, 1, 2, 3, 4, 5, 6].map(i => {
    const turn = 0.45 + (i * Math.PI * 2) / 7;
    return block('chair', 1, 4.5 + Math.sin(turn) * 1.75, 8.4 + Math.cos(turn) * 1.75, 0.44, 0.44, 0.8, turn);
  }),
  ...cubbies(1, 0),
];
const LIBRARY: Block[] = [
  block('books', 1, 14.4, 8.6, 0.5, 4.2, 2.1, WEST),
  block('books', 1, 16.8, 8.6, 0.5, 4.2, 2.1, WEST),
  block('booksWall', 1, 19.78, 8, 0.34, 7, 2.1, WEST),
  block('table', 1, 11.3, 7.3, 1.8, 0.9, DESK, NORTH),
  block('table', 1, 11.3, 9.9, 1.8, 0.9, DESK, NORTH),
  block('shelfLow', 1, 8.3, 8, 0.36, 3.2, 0.85, EAST),
];
const ART: Block[] = [
  block('table', 1, 23.4, 7.2, 1, 1.9, DESK, EAST),
  block('table', 1, 23.4, 10.1, 1, 1.9, DESK, EAST),
  block('easel', 1, 25.6, 6.3, 0.6, 0.6, 1.6, WEST),
  block('easel', 1, 26, 8.4, 0.6, 0.6, 1.6, WEST + 0.4),
  block('easel', 1, 25.5, 10.3, 0.6, 0.6, 1.6, WEST - 0.3),
  block('busts', 1, 27.72, 8, 0.44, 3.4, 0.95, WEST),
];
const BROADCAST: Block[] = [
  block('console', 1, 19.6, -5.5, 2.6, 0.8, 1, SOUTH),
  block('rack', 1, 17.45, -3.2, 0.6, 1.4, 1.75, EAST),
  block('shelfLow', 1, 21.75, -2.6, 0.36, 1.8, 0.85, WEST),
];
const GYM: Block[] = [
  block('vault', 0, 8.6, -34.6, 0.9, 1.4, 1.15, NORTH),
  block('vault', 0, 11.2, -23.6, 1.4, 0.9, 0.95, EAST),
  block('mats', 0, 21.8, -35.4, 2.4, 1.4, 0.55, NORTH),
  block('balls', 0, 22.9, -31.4, 0.8, 1.3, 0.95, WEST),
  block('chairCart', 0, 13.6, -36.8, 2.6, 0.9, 1.4, SOUTH),
  block('bench', 0, 14.6, -28.4, 2.6, 0.36, 0.42, NORTH),
  block('upright', 0, -3.4, -34.6, 0.7, 1.5, 1.25, EAST),
  block('stageBox', 0, -3.3, -23, 0.9, 1.2, 0.9 + 0.9, EAST),
];
const FRONT: Block[] = [
  block('statue', 0, 10.4, 17.6, 1, 1, 2.3, SOUTH),
  block('platform', 0, -8, 19, 2, 1.3, 0.95, NORTH),
  block('planter', 0, -1, 14.3, 3.4, 0.6, 0.5, NORTH),
  block('planter', 0, 9.4, 14.3, 3.4, 0.6, 0.5, NORTH),
  block('barrier', 0, 7.2, 21.6, 1.3, 0.4, 0.85, SOUTH + 0.2),
  block('barrier', 0, 0.8, 23.4, 1.3, 0.4, 0.85, SOUTH - 0.15),
  block('tarp', 0, -3.6, 25.4, 2.4, 1.6, 1.1, NORTH),
  block('tree', 0, 14.5, 24.6, 0.6, 0.6, 5, 0.3),
  block('tree', 0, -13.2, 24.4, 0.6, 0.6, 5, 2.1),
  block('tree', 0, 21.4, 19, 0.6, 0.6, 5, 4),
  block('tree', 0, -21.6, 18.4, 0.6, 0.6, 5, 1.2),
  block('bikes', 0, 24.6, 27.4, 4.2, 1.6, 1, NORTH),
  block('fence', 0, -23.8, 26.6, 5, 0.3, 1.8, NORTH),
];
const GARDEN: Block[] = [
  block('shrine', 0, -2, -14.6, 1.1, 1, 1.9, SOUTH),
  block('tree', 0, -5.6, -16, 0.7, 0.7, 5, 0.8),
  block('tree', 0, 9.6, -13.4, 0.6, 0.6, 5, 3),
  block('tree', 0, -14.6, -10.6, 0.6, 0.6, 5, 5),
  block('weather', 0, 5.4, -8, 0.7, 0.7, 1.6, SOUTH),
  block('shed', 0, -25.8, -8.2, 2.6, 1.8, 2.3, SOUTH),
  block('planter', 0, 4.6, -1.4, 3.4, 0.6, 0.5, NORTH),
  block('planter', 0, -4.2, -1.4, 3.4, 0.6, 0.5, NORTH),
  block('stoneBench', 0, 12.4, -4.6, 1.6, 0.5, 0.45, NORTH),
  block('burner', 0, -19.4, -18.2, 1.3, 1.3, 1.9, SOUTH),
];

export const KUZE_BLOCKS: Block[] = [
  ...ENTRANCE,
  ...SCIENCE,
  ...CLASS1A,
  ...CLASS1B,
  ...OFFICE,
  ...INFIRMARY,
  ...toilet(0),
  ...toilet(1),
  ...MUSIC,
  ...CLASS2A,
  ...CLASS2B,
  ...CLASS2C,
  ...LIBRARY,
  ...ART,
  ...BROADCAST,
  ...GYM,
  ...FRONT,
  ...GARDEN,
];
