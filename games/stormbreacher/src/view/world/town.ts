// The broad street of the town, its house fronts and the square.
import { createRng } from '@engine/core/index.ts';
import type * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { TOWN } from '../../data/routes.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build, type ColorValue } from '../geo.ts';
import { addDoor, addPane } from './house.ts';
import { addSandbag } from './litter.ts';
import { put } from './put.ts';
import type { WorldMaterials } from './types.ts';

const STONE = COLOR.townStone;
const STONE_DARK = '#3c3832';
const STONE_LIGHT = '#6b655a';
const PLASTER = COLOR.plaster;
const PLASTER_DARK = COLOR.plasterDark;
const ROOF = '#242220';
const LIT = 0.55; // of the window's own glow: a lamp behind a pane
const RUST = '#5c3a2a';
const WOOD_DARK = '#3f3022';
const SHADOW_DARK = '#0e0f13';
const BARK = '#302820';

const ROW_START = -1880;
const ROW_END = -2110;
const ALLEY_HALF = 2;
const SQUARE_NEAR = TOWN.squareZ + TOWN.squareHalf;
const SQUARE_FAR = TOWN.squareZ - TOWN.squareHalf;
const SQUARE_FRONT = 24;
const HOLE_HALF = 0.9;
const HOLE_TOP = TOWN.windowY + 2;
const SECTION_Z = [-1880, -1920, -1960, -2000, -2040, -2080, -2110];

// Sniper places in the logic of the town march: window(side, z).
const SNIPERS: { side: number; z: number }[] = [
  { side: 1, z: -1934 },
  { side: -1, z: -1944 },
  { side: -1, z: -1992 },
  { side: 1, z: -1996 },
  { side: 1, z: -2004 },
  { side: 1, z: -2040 },
  { side: -1, z: -2046 },
  { side: 1, z: -2054 },
];
const ALLEYS: { side: number; centers: number[] }[] = [
  { side: 1, centers: [-1903, -1928, -1954, -1980, -2009, -2034, -2060, -2086] },
  { side: -1, centers: [-1904, -1929, -1954, -1980, -2009, -2035, -2061, -2087] },
];
// Corner buildings at the north mouth of the square keep its two sniper windows on the street line.
const CORNER_BUILDINGS: { side: number; zSouth: number; zNorth: number }[] = [
  { side: -1, zSouth: -1984, zNorth: -2000 },
  { side: 1, zSouth: -1988, zNorth: -2000 },
];

interface Section {
  zHi: number;
  zLo: number;
  stone: Build;
  metal: Build;
}

interface HouseSpec {
  side: number;
  front: number;
  zSouth: number;
  zNorth: number;
  depth: number;
  height: number;
  color: ColorValue;
  trim: ColorValue;
  ruined: boolean;
  chimney: boolean;
  holes: number[];
}

interface Lamp {
  side: number;
  z: number;
}

interface Barricade {
  side: number;
  z: number;
}

const LAMPS: Lamp[] = [-1908, -1944, -1980, -2016, -2052, -2088].flatMap(z => [-1, 1].map(side => ({ side, z })));
const BARRICADES: Barricade[] = [
  { side: 1, z: -1918 },
  { side: -1, z: -1938 },
  { side: 1, z: -2022 },
  { side: -1, z: -2047 },
  { side: 1, z: -2074 },
];

function makeSections(): Section[] {
  return SECTION_Z.slice(0, -1).map((zHi, i) => ({
    zHi,
    zLo: SECTION_Z[i + 1],
    stone: new Build(),
    metal: new Build(),
  }));
}

function sectionAt(sections: Section[], z: number): Section {
  return sections.find(s => z <= s.zHi && z >= s.zLo) ?? sections[sections.length - 1];
}

function isSquareZ(z: number): boolean {
  return z <= SQUARE_NEAR && z >= SQUARE_FAR;
}

function snipersFor(side: number, front: number, zSouth: number, zNorth: number): number[] {
  if (front !== TOWN.frontX) return [];
  return SNIPERS.filter(s => s.side === side && s.z <= zSouth - 1.2 && s.z >= zNorth + 1.2).map(s => s.z);
}

function splitZone(zSouth: number, zNorth: number, cuts: number[]): [number, number][] {
  const points = [zSouth, ...cuts.filter(c => c < zSouth && c > zNorth).sort((a, b) => b - a), zNorth];
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    if (points[i] - points[i + 1] > 0.5) out.push([points[i], points[i + 1]]);
  }
  return out;
}

function rowZones(centers: number[]): [number, number][] {
  const raw: [number, number][] = [];
  let south = ROW_START;
  for (const c of centers) {
    const alleySouth = c + ALLEY_HALF;
    const alleyNorth = c - ALLEY_HALF;
    if (south - alleySouth > 0.1) raw.push([south, alleySouth]);
    south = alleyNorth;
  }
  if (south - ROW_END > 0.1) raw.push([south, ROW_END]);
  return raw.flatMap(([zs, zn]) => splitZone(zs, zn, [SQUARE_NEAR, SQUARE_FAR]));
}

function splitByHouses(zSouth: number, zNorth: number, random: () => number): [number, number][] {
  const len = zSouth - zNorth;
  const count = Math.max(1, Math.min(2, Math.round(len / 11.5)));
  if (count === 1) return [[zSouth, zNorth]];
  const low = zNorth + 6.5;
  const high = zSouth - 6.5;
  let split = zSouth - len / 2 + (random() - 0.5) * 1.6;
  split = Math.max(low, Math.min(high, split));
  for (const s of SNIPERS) {
    if (s.z > zSouth || s.z < zNorth) continue;
    if (Math.abs(split - s.z) < 2.8) split = Math.max(low, Math.min(high, s.z + (split >= s.z ? 2.8 : -2.8)));
  }
  return [
    [zSouth, split],
    [split, zNorth],
  ];
}

function makeHouses(random: () => number): HouseSpec[] {
  const houses: HouseSpec[] = [];
  let standing = 0;
  for (const { side, centers } of ALLEYS) {
    for (const [zs, zn] of rowZones(centers)) {
      const front = isSquareZ((zs + zn) / 2) ? SQUARE_FRONT : TOWN.frontX;
      for (const [hzs, hzn] of splitByHouses(zs, zn, random)) {
        const holes = snipersFor(side, front, hzs, hzn);
        const stone = random() < 0.55;
        const color = stone ? STONE : PLASTER;
        const trim = stone ? STONE_DARK : PLASTER_DARK;
        const height = standing % 3 === 0 ? 9.8 + random() * 0.4 : 8 + random() * 1.4;
        const ruined = holes.length === 0 && standing % 3 === 1;
        if (holes.length === 0) standing++;
        houses.push({
          side,
          front,
          zSouth: hzs,
          zNorth: hzn,
          depth: 8 + random() * 2,
          height,
          color,
          trim,
          ruined,
          chimney: random() < 0.55,
          holes,
        });
      }
    }
  }
  for (const corner of CORNER_BUILDINGS) {
    const holes = snipersFor(corner.side, TOWN.frontX, corner.zSouth, corner.zNorth);
    houses.push({
      side: corner.side,
      front: TOWN.frontX,
      zSouth: corner.zSouth,
      zNorth: corner.zNorth,
      depth: 9.4,
      height: corner.side < 0 ? 10.2 : 9.8,
      color: corner.side < 0 ? STONE : PLASTER,
      trim: corner.side < 0 ? STONE_DARK : PLASTER_DARK,
      ruined: false,
      chimney: true,
      holes,
    });
  }
  return houses;
}

function addWallBox(
  stone: Build,
  side: number,
  front: number,
  zSouth: number,
  zNorth: number,
  y0: number,
  y1: number,
  color: ColorValue,
): void {
  const len = zSouth - zNorth;
  const h = y1 - y0;
  if (len < 0.03 || h < 0.03) return;
  stone.box(0.5, h, len, color, side * (front + 0.25), (y0 + y1) / 2, (zSouth + zNorth) / 2, { c: 0.07 });
}

function addSniperOpening(stone: Build, side: number, front: number, z: number): void {
  stone.box(0.08, 2, 1.8, COLOR.soot, side * (front + 0.46), TOWN.windowY + 1, z, { c: 0.01 });
  stone.box(0.32, 0.16, 2.1, STONE_LIGHT, side * (front - 0.05), TOWN.windowY - 0.09, z, { c: 0.04 });
  stone.box(0.26, 0.16, 2.05, STONE_LIGHT, side * (front - 0.03), HOLE_TOP + 0.1, z, { c: 0.04 });
}

function addSniperBody(stone: Build, spec: HouseSpec, bottom: number, top: number): void {
  const { side, front, depth, zSouth, zNorth, color, holes } = spec;
  const bodyDepth = depth - 0.5;
  stone.box(
    bodyDepth,
    top - bottom,
    zSouth - zNorth,
    color,
    side * (front + 0.5 + bodyDepth / 2),
    (bottom + top) / 2,
    (zSouth + zNorth) / 2,
    { c: 0.09 },
  );
  const sorted = [...holes].sort((a, b) => b - a);
  let cursor = zSouth;
  for (const hz of sorted) {
    const southEdge = hz + HOLE_HALF;
    const northEdge = hz - HOLE_HALF;
    addWallBox(stone, side, front, cursor, southEdge, bottom, top, color);
    addWallBox(stone, side, front, southEdge, northEdge, bottom, TOWN.windowY, color);
    addWallBox(stone, side, front, southEdge, northEdge, HOLE_TOP, top, color);
    addSniperOpening(stone, side, front, hz);
    cursor = northEdge;
  }
  addWallBox(stone, side, front, cursor, zNorth, bottom, top, color);
}

function addWindow(
  stone: Build,
  side: number,
  front: number,
  z: number,
  bottomY: number,
  width: number,
  height: number,
  lit: boolean,
  glow: number,
): void {
  const ry = (-side * Math.PI) / 2;
  addPane(stone, { x: side * front, y: bottomY + height / 2, z, w: width, h: height, ry, lit, glow: glow * LIT });
}

function addShutters(
  stone: Build,
  side: number,
  front: number,
  z: number,
  bottomY: number,
  width: number,
  height: number,
  random: () => number,
): void {
  const both = random() < 0.35;
  const first = random() < 0.5 ? -1 : 1;
  const count = both ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const dir = i === 0 ? first : -first;
    const tilt = (random() - 0.5) * 0.5;
    stone.box(
      0.08,
      height * 0.95,
      0.42,
      random() < 0.5 ? WOOD_DARK : COLOR.wood,
      side * (front - 0.06),
      bottomY + height / 2,
      z + dir * (width / 2 + 0.24),
      { rx: tilt, c: 0.05 },
    );
  }
}

function bayCenters(zSouth: number, zNorth: number): number[] {
  const len = zSouth - zNorth;
  const count = Math.max(1, Math.floor((len - 2.4) / 3));
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(zSouth - ((i + 0.5) * len) / count);
  return out;
}

function addFacadeDetails(stone: Build, spec: HouseSpec, ground: number, random: () => number): void {
  const { side, front, zSouth, zNorth, height, holes } = spec;
  const bays = bayCenters(zSouth, zNorth);
  const doorBay = Math.min(bays.length - 1, Math.floor(random() * bays.length));
  for (let i = 0; i < bays.length; i++) {
    const z = bays[i];
    const nearHole = holes.some(hz => Math.abs(hz - z) < 2.3);
    if (i === doorBay) {
      addDoor(stone, side * front, ground, z, (-side * Math.PI) / 2);
    } else {
      const lit = random() < 0.2;
      addWindow(stone, side, front, z, ground + 1.55, 1.05, 1.85, lit, 1 + random() * 0.5);
      if (random() < 0.45) addShutters(stone, side, front, z, ground + 1.55, 1.05, 1.85, random);
    }
    if (!nearHole) {
      const lit = random() < 0.2;
      const glow = 1 + random() * 0.5;
      addWindow(stone, side, front, z, TOWN.windowY, 1.0, 1.8, lit, glow);
      if (random() < 0.5) addShutters(stone, side, front, z, TOWN.windowY, 1.0, 1.8, random);
    }
    if (height >= 9.8) {
      const lit = random() < 0.2;
      addWindow(stone, side, front, z, ground + 8.15, 0.95, 1.25, lit, 1 + random() * 0.5);
      if (random() < 0.3) addShutters(stone, side, front, z, ground + 8.15, 0.95, 1.25, random);
    }
  }
}

function addRoof(stone: Build, spec: HouseSpec, top: number): void {
  const { side, front, depth, zSouth, zNorth, trim, chimney } = spec;
  const zc = (zSouth + zNorth) / 2;
  const xc = side * (front + depth / 2);
  const len = zSouth - zNorth;
  stone.box(depth + 0.45, 0.28, len + 0.32, trim, xc, top - 0.12, zc, { c: 0.06 });
  stone.box(depth + 0.15, 1.35, len + 0.15, ROOF, xc, top + 0.68, zc, { taper: [0.72, 0.86], c: 0.05 });
  if (chimney) {
    const cx = side * (front + depth * 0.72);
    const cz = zc + len * 0.22;
    stone.box(0.65, 1.3, 0.65, STONE_DARK, cx, top + 1.0, cz, { c: 0.06 });
    stone.box(0.78, 0.14, 0.78, STONE_LIGHT, cx, top + 1.72, cz, { c: 0.04 });
  }
}

function addNormalHouse(stone: Build, spec: HouseSpec, random: () => number): void {
  const { side, front, depth, zSouth, zNorth, height, color } = spec;
  const zc = (zSouth + zNorth) / 2;
  const ground = groundY(side * front, zc);
  const bottom = ground - 0.2;
  const top = ground + height;
  if (spec.holes.length) addSniperBody(stone, spec, bottom, top);
  else {
    stone.box(depth, top - bottom, zSouth - zNorth, color, side * (front + depth / 2), (bottom + top) / 2, zc, {
      c: 0.09,
    });
  }
  addFacadeDetails(stone, spec, ground, random);
  addRoof(stone, spec, top);
}

function addRuinedHouse(stone: Build, spec: HouseSpec, random: () => number): void {
  const { side, front, depth, zSouth, zNorth, height, color, trim } = spec;
  const len = zSouth - zNorth;
  const zc = (zSouth + zNorth) / 2;
  const ground = groundY(side * front, zc);
  const bottom = ground - 0.2;
  const wallTop = ground + height;
  const intactLen = len * (0.55 + random() * 0.1);
  const collapseNorth = random() < 0.5;
  const boundary = collapseNorth ? zSouth - intactLen : zNorth + intactLen;
  const intactS = collapseNorth ? zSouth : boundary;
  const intactN = collapseNorth ? boundary : zNorth;
  const lowS = collapseNorth ? boundary : zSouth;
  const lowN = collapseNorth ? zNorth : boundary;
  const intactX = side * (front + depth / 2);
  stone.box(depth, wallTop - bottom, intactLen, color, intactX, (bottom + wallTop) / 2, (intactS + intactN) / 2, {
    c: 0.09,
  });
  stone.box(depth + 0.18, 0.16, intactLen * 0.86, ROOF, intactX, wallTop + 0.08, (intactS + intactN) / 2, {
    rx: (random() - 0.5) * 0.12,
    c: 0.04,
  });
  const lowTop = ground + height * (0.44 + random() * 0.1);
  const lowLen = lowS - lowN;
  const lowZc = (lowS + lowN) / 2;
  const innerDepth = depth * 0.62;
  const outerDepth = depth - innerDepth;
  stone.box(
    innerDepth,
    lowTop - bottom,
    lowLen,
    color,
    side * (front + outerDepth + innerDepth / 2),
    (bottom + lowTop) / 2,
    lowZc,
    {
      c: 0.1,
    },
  );
  const frontTop = ground + (lowTop - ground) * (0.62 + random() * 0.15);
  stone.box(
    outerDepth,
    frontTop - bottom,
    lowLen,
    color,
    side * (front + outerDepth / 2),
    (bottom + frontTop) / 2,
    lowZc,
    {
      c: 0.11,
    },
  );
  const breakZ = collapseNorth ? lowS - lowLen * 0.25 : lowN + lowLen * 0.25;
  stone.box(0.42, 0.95, 0.8, trim, side * (front + 0.3), frontTop + 0.18, breakZ, {
    ry: random() * 0.6,
    rz: side * 0.18,
    c: 0.06,
  });
  addRuinedTimber(stone, side, front, depth, lowTop, frontTop, breakZ, lowZc, lowLen, random);
  addDebris(stone, side, front, zSouth, zNorth, depth, ground, random);
  addBrokenRoofSlab(stone, side, front, depth, lowTop, lowZc, lowLen, random);
}

function addRuinedTimber(
  stone: Build,
  side: number,
  front: number,
  depth: number,
  lowTop: number,
  frontTop: number,
  breakZ: number,
  lowZc: number,
  lowLen: number,
  random: () => number,
): void {
  stone.box(0.18, 0.16, lowLen * 0.8, COLOR.wood, side * (front + 0.22), lowTop + 0.08, lowZc, {
    rx: (random() - 0.5) * 0.3,
    rz: side * 0.08,
    c: 0.04,
  });
  stone.box(depth * 0.78, 0.16, 0.18, COLOR.wood, side * (front + depth * 0.45), lowTop + 0.14, breakZ, {
    rz: (random() - 0.5) * 0.35,
    ry: (random() - 0.5) * 0.3,
    c: 0.04,
  });
  stone.box(0.16, 1.8, 0.16, WOOD_DARK, side * (front + 0.18), (frontTop + lowTop) / 2 + 0.25, breakZ - 0.5, {
    rx: 0.55 * (random() < 0.5 ? -1 : 1),
    rz: side * 0.25,
    c: 0.04,
  });
  stone.box(0.16, 1.4, 0.16, WOOD_DARK, side * (front + depth * 0.3), (frontTop + lowTop) / 2 + 0.1, breakZ + 0.55, {
    rx: 0.4,
    ry: 0.4,
    c: 0.04,
  });
}

function addDebris(
  stone: Build,
  side: number,
  front: number,
  zSouth: number,
  zNorth: number,
  depth: number,
  ground: number,
  random: () => number,
): void {
  for (let i = 0; i < 6; i++) {
    const x = side * (front - 0.4 - random() * 1.6);
    const z = zNorth + 0.35 + random() * (zSouth - zNorth - 0.7);
    const w = 0.45 + random() * 0.7;
    const h = 0.22 + random() * 0.35;
    const d = 0.45 + random() * 0.7;
    const color = i % 2 ? STONE_DARK : STONE;
    stone.box(w, h, d, color, x, ground + h / 2, z, {
      ry: random() * 3,
      rz: (random() - 0.5) * 0.5,
      c: 0.08,
    });
  }
  const inner = side * (front + depth * 0.35);
  stone.box(0.9, 0.4, 0.8, STONE_DARK, inner, ground + 0.2, zNorth + 1 + random() * (zSouth - zNorth - 2), {
    ry: random() * 2,
    rz: 0.2,
    c: 0.07,
  });
}

function addBrokenRoofSlab(
  stone: Build,
  side: number,
  front: number,
  depth: number,
  lowTop: number,
  lowZc: number,
  lowLen: number,
  random: () => number,
): void {
  stone.box(depth * 0.55, 0.16, lowLen * 0.55, ROOF, side * (front + depth * 0.34), lowTop + 0.45, lowZc, {
    rx: 0.3,
    ry: (random() - 0.5) * 0.5,
    rz: (random() - 0.5) * 0.55,
    c: 0.04,
  });
}

function addFountain(stone: Build, x: number, z: number): void {
  const y = groundY(x, z);
  stone.cyl(2.1, 2.1, 0.12, COLOR.soot, x, y + 0.12, z, { seg: 12 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const bx = x + Math.cos(a) * 2.15;
    const bz = z + Math.sin(a) * 2.15;
    stone.box(0.8, 0.62, 0.36, i % 2 ? STONE : STONE_DARK, bx, y + 0.32, bz, { ry: -a, c: 0.07 });
  }
  stone.cyl(0.48, 0.65, 1.15, STONE, x, y + 0.72, z, { seg: 8 });
  stone.cyl(0.72, 0.38, 0.26, STONE_LIGHT, x, y + 1.42, z, { seg: 8 });
  stone.cyl(0.14, 0.18, 0.65, STONE_DARK, x, y + 1.85, z, { seg: 6 });
}

function addStall(stone: Build, x: number, z: number, ry: number, tip: number, random: () => number): void {
  const y = groundY(x, z);
  stone.box(2.5, 1.45, 1.25, COLOR.wood, x, y + 0.62, z, { ry, rz: tip, c: 0.09 });
  const canvasColor = random() < 0.5 ? COLOR.sandbagDark : COLOR.sandbag;
  stone.box(1.5, 0.14, 1.55, canvasColor, x + 0.65, y + 0.38, z + 0.15, {
    ry: ry + 0.35,
    rz: tip * -0.4,
    c: 0.06,
  });
  stone.box(0.14, 1.3, 0.14, WOOD_DARK, x - 0.55, y + 0.85, z + 0.1, { ry, rz: tip * 0.7, c: 0.04 });
  const wheelA = x + 0.9 * Math.cos(ry);
  const wheelB = z - 0.9 * Math.sin(ry);
  stone.cyl(0.42, 0.42, 0.13, WOOD_DARK, wheelA, y + 0.42, wheelB, { rz: Math.PI / 2, seg: 8 });
  stone.cyl(0.34, 0.34, 0.12, WOOD_DARK, x - 0.7 * Math.cos(ry), y + 0.34, z + 1.15, {
    rx: Math.PI / 2,
    seg: 8,
  });
}

function addStump(stone: Build, x: number, z: number): void {
  const y = groundY(x, z);
  stone.cyl(0.34, 0.5, 0.42, BARK, x, y + 0.2, z, { seg: 7 });
  stone.cyl(0.34, 0.34, 0.08, COLOR.wood, x, y + 0.44, z, { seg: 7 });
}

function addSquare(sections: Section[], random: () => number): void {
  addFountain(sectionAt(sections, TOWN.squareZ).stone, 17, TOWN.squareZ);
  const stalls: [number, number, number][] = [
    [-15.4, -1962, -0.75],
    [15.2, -1958, 0.9],
    [-17.8, -1970, 0.55],
  ];
  for (const [sx, sz, tip] of stalls) {
    const section = sectionAt(sections, sz);
    addStall(section.stone, sx, sz, random() * 2, tip, random);
  }
  for (const side of [-1, 1]) {
    for (const z of [-1956, -1964, -1972, -1980]) {
      addStump(sectionAt(sections, z).stone, side * (20.2 + random() * 1.2), z + random() * 0.8);
    }
  }
}

function addRod(
  build: Build,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  z: number,
  r: number,
  color: string | number,
  seg = 6,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const rz = Math.atan2(-dx, dy);
  build.cyl(r, r, len, color, (x1 + x2) / 2, (y1 + y2) / 2, z, { rz, seg });
}

function addStreetLamp(metal: Build, x: number, z: number, side: number, tilt: number): void {
  const y = groundY(x, z);
  const arm = -side;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const at = (lx: number, ly: number): [number, number] => [x + arm * lx * c - ly * s, y + arm * lx * s + ly * c];
  const vertical = (r1: number, r2: number, h: number, color: string | number, lx: number, ly: number, seg = 8) => {
    const [wx, wy] = at(lx, ly);
    metal.cyl(r1, r2, h, color, wx, wy, z, { rz: tilt, seg });
  };
  vertical(0.34, 0.44, 0.5, COLOR.ironDark, 0, 0.25);
  vertical(0.3, 0.36, 0.22, COLOR.gunmetal, 0, 0.61);
  vertical(0.075, 0.11, 3.5, COLOR.gunmetal, 0, 2.4, 10);
  vertical(0.13, 0.13, 0.16, COLOR.ironDark, 0, 1.5);
  vertical(0.11, 0.11, 0.14, COLOR.ironDark, 0, 3.3);
  vertical(0.05, 0.05, 0.22, COLOR.ironDark, 1.42, 4.34, 6);
  vertical(0.1, 0.34, 0.3, COLOR.gunmetal, 1.42, 4.12);
  vertical(0.35, 0.35, 0.05, RUST, 1.42, 3.98);
  const armPts: [number, number][] = [
    [0, 4.12],
    [0.28, 4.34],
    [0.68, 4.46],
    [1.08, 4.48],
    [1.38, 4.42],
  ];
  for (let i = 0; i < armPts.length - 1; i++) {
    const [x1, y1] = at(armPts[i][0], armPts[i][1]);
    const [x2, y2] = at(armPts[i + 1][0], armPts[i + 1][1]);
    addRod(metal, x1, y1, x2, y2, z, 0.055, COLOR.gunmetal);
  }
  const [sx1, sy1] = at(0, 3.55);
  const [sx2, sy2] = at(0.95, 4.42);
  addRod(metal, sx1, sy1, sx2, sy2, z, 0.025, COLOR.ironDark);
  const [bx, by] = at(1.42, 3.92);
  metal.ball(0.15, COLOR.warmLight, bx, by, z, { glow: 2.4, det: 1 });
  const [gx, gy] = at(0, 2.6);
  metal.box(0.5, 0.34, 0.04, RUST, gx, gy, z + 0.12, { rz: tilt + 0.04, c: 0.03 });
}

function addLamps(sections: Section[]): void {
  LAMPS.forEach(({ side, z }, i) => {
    const x = side * 11.8;
    addStreetLamp(sectionAt(sections, z).metal, x, z, side, (i % 3 === 0 ? 0.035 : 0.02) * (i % 2 ? -1 : 1));
  });
}

function addBarricadeParts(metal: Build, x: number, z: number, side: number, ry: number): void {
  const y = groundY(x, z);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  const rows = [
    { y: 0.19, n: 5, z: 0 },
    { y: 0.52, n: 4, z: 0.06 },
    { y: 0.85, n: 5, z: -0.02 },
  ];
  rows.forEach((row, ri) => {
    for (let i = 0; i < row.n; i++) {
      const lx = (i - (row.n - 1) / 2) * 0.96;
      const [wx, wz] = at(lx, row.z);
      addSandbag(metal, wx, y + row.y, wz, ry, i + ri * 9);
    }
  });
  for (const sign of [-1, 1]) {
    const [wx, wz] = at(sign * 1.6, -0.35);
    metal.box(0.16, 1.9, 0.16, COLOR.wood, wx, y + 0.8, wz, { ry, rz: side * sign * 0.14, c: 0.05 });
    const [wx2, wz2] = at(sign * 0.6, -0.3);
    metal.box(0.14, 1.6, 0.14, WOOD_DARK, wx2, y + 0.68, wz2, { ry, rz: side * sign * 0.1, c: 0.05 });
  }
  const [rx1, rz1] = at(0, -0.18);
  metal.box(4.3, 0.18, 0.14, COLOR.wood, rx1, y + 1.28, rz1, { ry, c: 0.06 });
  const [rx2, rz2] = at(-0.3, -0.3);
  metal.box(3.4, 0.16, 0.12, WOOD_DARK, rx2, y + 1.52, rz2, { ry, c: 0.06 });
  for (let i = 0; i < 4; i++) {
    const [wx, wz] = at(-1.5 + i, 0.35);
    metal.cyl(0.02, 0.07, 1.5, WOOD_DARK, wx, y + 0.55, wz, { ry, rx: side * 0.85, seg: 6 });
  }
  const drums: [number, number, number][] = [
    [1.8, 0.15, 0.04],
    [2.35, -0.1, -0.03],
    [-2.05, 0.2, 0.02],
  ];
  for (const [lx, lz, tilt] of drums) {
    const [wx, wz] = at(lx, lz);
    metal.cyl(0.31, 0.31, 0.92, RUST, wx, y + 0.46, wz, { ry, rz: side * tilt, seg: 9 });
    metal.cyl(0.325, 0.325, 0.07, COLOR.ironDark, wx, y + 0.72, wz, { ry, rz: side * tilt, seg: 9 });
    metal.cyl(0.325, 0.325, 0.07, COLOR.ironDark, wx, y + 0.24, wz, { ry, rz: side * tilt, seg: 9 });
  }
  for (const sign of [-1, 1]) {
    const [wx, wz] = at(sign * 2.1, 0.35);
    metal.cyl(0.035, 0.045, 1.5, COLOR.ironDark, wx, y + 0.75, wz, { ry, rx: side * sign * 0.12, seg: 6 });
  }
  const fallenZ = z + 0.9;
  metal.cyl(0.31, 0.31, 0.92, RUST, side * 11.9, y + 0.31, fallenZ, { rx: Math.PI / 2, seg: 9 });
}

function addBarricades(sections: Section[]): void {
  for (const { side, z } of BARRICADES) {
    addBarricadeParts(sectionAt(sections, z).metal, side * 11.8, z, side, side * Math.PI * 0.5);
  }
}

// The church the street runs up to. It closes the last picture of the march, so it is a building and not a shadow.
const CHURCH_WALL = '#38352f';
const CHURCH_TRIM = '#4a463e';
const CHURCH_ROOF = '#1d1c1e';
function addEndChurch(stone: Build): void {
  const zc = -2132;
  const base = groundY(0, zc) - 0.2;
  const nave = { w: 15, h: 11, d: 20, front: zc + 10 };
  stone.box(nave.w, nave.h, nave.d, CHURCH_WALL, 0, base + nave.h / 2, zc, { c: 0.08 });
  stone.box(nave.w, 6, nave.d - 0.2, CHURCH_WALL, 0, base + nave.h + 3, zc, { taper: [0.02, 1], c: 0.02 });
  stone.mirror(s => {
    stone.box(10, 0.3, nave.d + 0.8, CHURCH_ROOF, s * 3.95, base + nave.h + 3.05, zc, { rz: -s * 0.675, c: 0.03 });
    // buttresses, and tall windows between them
    for (const x of [4.6, 7.4]) {
      stone.box(0.9, 7.6, 1.1, CHURCH_TRIM, s * x, base + 3.8, nave.front + 0.5, { c: 0.08 });
      stone.box(0.9, 1.4, 1, CHURCH_TRIM, s * x, base + 8, nave.front + 0.35, { taper: [1, 0.15], c: 0.04 });
    }
    addPane(stone, { x: s * 6, y: base + 5.6, z: nave.front, w: 1.3, h: 5, ry: 0, lit: false, frame: CHURCH_TRIM });
    for (let i = 0; i < 4; i++)
      stone.box(1.2, 8, 0.9, CHURCH_TRIM, s * (nave.w / 2 + 0.4), base + 4, nave.front - 2 - i * 5, { c: 0.08 });
  });
  addEndTower(stone, base, -2121.5);
}
function addEndTower(stone: Build, base: number, z: number): void {
  const front = z + 2.7;
  stone.box(5.4, 22, 5.4, CHURCH_WALL, 0, base + 11, z, { c: 0.1 });
  for (const y of [9.4, 16, 21.8]) stone.box(5.9, 0.4, 5.9, CHURCH_TRIM, 0, base + y, z, { c: 0.08 });
  for (const x of [-2.6, 2.6])
    for (const dz of [-2.6, 2.6]) stone.box(0.8, 21.6, 0.8, CHURCH_TRIM, x, base + 10.8, z + dz, { c: 0.1 });
  // the door under its arch, the round window, the belfry's openings with their slats
  stone.box(2.3, 3.6, 0.3, SHADOW_DARK, 0, base + 2, front, { c: 0.03 });
  stone.cyl(1.15, 1.15, 0.3, SHADOW_DARK, 0, base + 3.8, front, { rx: Math.PI / 2, seg: 14 });
  stone.box(0.1, 4.6, 0.12, COLOR.wood, 0, base + 2.4, front + 0.18, { c: 0.01 });
  stone.mirror(s => {
    stone.box(0.45, 3.8, 0.6, CHURCH_TRIM, s * 1.45, base + 2.1, front + 0.15, { c: 0.06 });
    stone.box(0.45, 1.8, 0.6, CHURCH_TRIM, s * 0.98, base + 4.7, front + 0.15, { rz: s * 0.75, c: 0.06 });
  });
  stone.cyl(1.5, 1.5, 0.3, CHURCH_TRIM, 0, base + 12.7, front, { rx: Math.PI / 2, seg: 16 });
  stone.cyl(1.2, 1.2, 0.3, COLOR.warmLight, 0, base + 12.7, front + 0.06, { rx: Math.PI / 2, seg: 16, glow: 0.3 });
  for (let i = 0; i < 4; i++)
    stone.box(0.12, 2.5, 0.12, SHADOW_DARK, 0, base + 12.7, front + 0.24, { rz: (i * Math.PI) / 4, c: 0.01 });
  for (const x of [-1.05, 1.05]) {
    stone.box(1.2, 3.2, 0.2, SHADOW_DARK, x, base + 19, front, { c: 0.02 });
    for (let i = 0; i < 4; i++)
      stone.box(1.2, 0.12, 0.3, CHURCH_TRIM, x, base + 17.9 + i * 0.75, front + 0.1, { rx: 0.6, c: 0.01 });
  }
  stone.box(4.9, 9.5, 4.9, CHURCH_ROOF, 0, base + 26.6, z, { taper: [0.02, 0.02], c: 0.03 });
  stone.box(0.14, 2, 0.14, COLOR.ironDark, 0, base + 32, z, { c: 0.02 });
  stone.box(1, 0.14, 0.14, COLOR.ironDark, 0, base + 32.3, z, { c: 0.02 });
}

function addTownHouses(sections: Section[], random: () => number): void {
  for (const spec of makeHouses(random)) {
    const section = sectionAt(sections, (spec.zSouth + spec.zNorth) / 2);
    if (spec.ruined) addRuinedHouse(section.stone, spec, random);
    else addNormalHouse(section.stone, spec, random);
  }
}

function flush(scene: THREE.Scene, section: Section, mats: WorldMaterials): void {
  const stone = section.stone.mesh(mats.conc, mats.glow);
  if (stone.children.length) put(scene, stone, 0, 0, 0);
  const metal = section.metal.mesh(mats.steelMat, mats.glow);
  if (metal.children.length) put(scene, metal, 0, 0, 0);
}

export function makeTown(scene: THREE.Scene, mats: WorldMaterials): void {
  const rng = createRng(73);
  const random = (): number => rng.next();
  const sections = makeSections();
  addTownHouses(sections, random);
  addSquare(sections, random);
  addLamps(sections);
  addBarricades(sections);
  addEndChurch(sectionAt(sections, ROW_END).stone);
  for (const section of sections) flush(scene, section, mats);
}
