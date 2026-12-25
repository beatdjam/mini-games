// The stone and iron road bridge over the river: its deck, broken railings, piers, lamps and the two banks.
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import { COLOR } from '../../data/colors.ts';
import { BRIDGE } from '../../data/routes.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build, type ColorValue } from '../geo.ts';
import { addHouse } from './house.ts';
import { addDeadTree, addSandbag } from './litter.ts';
import { put } from './put.ts';
import type { WorldMaterials } from './types.ts';

const STONE = '#67635a';
const STONE_DARK = '#504d46';
const STONE_LIGHT = '#787369';
const JOINT = '#2d2b27';
const HOUSE_WALLS = [COLOR.townStone, COLOR.plaster, COLOR.plasterDark, 0x574a3f];
const HOUSE_ROOF = '#2a2624';
const CRATE_DARK = '#453620';

const DECK_THICK = 1.2;
const DECK_SLAB_TOP = -0.01;
const CHUNK_COUNT = 4;
const CHUNK_LEN = (BRIDGE.nearZ - BRIDGE.farZ) / CHUNK_COUNT;
const RAIL_SEGMENTS = 6;
const RAIL_LEN = CHUNK_LEN / RAIL_SEGMENTS;
const RAIL_X = BRIDGE.deckHalf + 0.4;
const PIER_BOTTOM = BRIDGE.waterY - 3;
const PIERS = [30, 60, 90, 120];
const LAMPS: [number, boolean][] = [
  [12.5, true],
  [37.5, false],
  [62.5, false],
  [87.5, true],
  [112.5, false],
  [137.5, true],
];

function addDeck(stone: Build, nearZ: number, farZ: number): void {
  const len = nearZ - farZ;
  const midZ = (nearZ + farZ) / 2;
  const slabH = DECK_THICK + DECK_SLAB_TOP;
  stone.box(BRIDGE.deckHalf * 2, slabH, len, STONE_DARK, 0, DECK_SLAB_TOP - slabH / 2, midZ, { c: 0.06 });
  for (const side of [-1, 1]) {
    stone.box(0.9, 0.3, len, STONE_DARK, side * RAIL_X, -0.15, midZ, { c: 0.05 });
  }
  for (const x of [-6, -2, 2, 6]) {
    stone.box(0.08, 0.01, len, JOINT, x, -0.005, midZ, { c: 0.001 });
  }
  for (let dz = 1.5; dz < len; dz += 3) {
    stone.box(BRIDGE.deckHalf * 2 - 0.2, 0.01, 0.08, JOINT, 0, -0.005, nearZ - dz, { c: 0.001 });
  }
}

// Where the deck meets the bank: a block of stone the road runs over, with a wall to each side holding the earth.
export const ABUTMENT_Y = 0.03; // so much over the earth it lies in, so the two do not flicker
function addAbutment(stone: Build, z: number, inland: number): void {
  const mid = z + (inland * BRIDGE.abutment) / 2;
  const half = BRIDGE.deckHalf;
  stone.box(half * 2 + 1.8, 5, BRIDGE.abutment, STONE_DARK, 0, ABUTMENT_Y - 2.5, mid, { c: 0.04 });
  for (const side of [-1, 1]) {
    stone.box(0.9, 6, 4.6, STONE, side * (half + 1.1), -2.4, z + inland * 1.7, { ry: side * inland * 0.32, c: 0.08 });
    stone.box(1.15, 0.22, 4.8, STONE_LIGHT, side * (half + 1.1), 0.66, z + inland * 1.7, {
      ry: side * inland * 0.32,
      c: 0.05,
    });
  }
}

function addRailingPost(stone: Build, side: number, z: number, lean: number): void {
  const x = side * RAIL_X;
  stone.box(0.45, 0.8, 0.45, STONE, x, 0.4, z, { rz: lean, c: 0.04 });
  stone.box(0.56, 0.11, 0.56, STONE_LIGHT, x + lean * 0.8, 0.85, z, { rz: lean, c: 0.03 });
}

function addRailingSegment(stone: Build, side: number, z: number, state: number, random: () => number): void {
  const x = side * RAIL_X;
  stone.box(0.55, 0.16, RAIL_LEN - 0.02, STONE_DARK, x, 0.08, z, { c: 0.03 });
  if (state === 0) {
    stone.box(0.5, 0.16, RAIL_LEN - 0.35, STONE, x, 0.82, z, { c: 0.03 });
    for (let i = 0; i < 6; i++) {
      const bz = z - (RAIL_LEN - 1.2) / 2 + i * ((RAIL_LEN - 1.2) / 5) + (random() - 0.5) * 0.04;
      stone.cyl(0.055, 0.085, 0.58, STONE_LIGHT, x + (random() - 0.5) * 0.03, 0.45, bz, { seg: 6 });
    }
  } else if (state === 1) {
    const count = 2 + Math.floor(random() * 2);
    for (let i = 0; i < count; i++) {
      const bz = z - RAIL_LEN * 0.36 + i * 1.25 + random() * 0.4;
      stone.cyl(0.055, 0.085, 0.58, STONE_LIGHT, x + (random() - 0.5) * 0.12, 0.4, bz, {
        seg: 6,
        rx: (random() - 0.5) * 0.5,
        rz: (random() - 0.5) * 0.3,
      });
    }
    stone.box(0.46, 0.14, 1.7, STONE, x - side * 0.12, 0.5, z - RAIL_LEN * 0.2, {
      rx: 0.22,
      rz: side * 0.12,
      c: 0.03,
    });
    stone.box(0.46, 0.14, 1.3, STONE_DARK, x - side * 0.55, 0.09, z + RAIL_LEN * 0.25, {
      ry: side * 0.4,
      c: 0.03,
    });
  } else if (random() < 0.65) {
    stone.box(0.42, 0.28, 0.55, STONE_DARK, x - side * 0.15, 0.14, z + (random() - 0.5) * 1.8, {
      ry: random() * 1.2,
      rz: 0.2,
      c: 0.03,
    });
  }
}

function addRailing(stone: Build, nearZ: number, random: () => number): void {
  for (const side of [-1, 1]) {
    for (let s = 0; s < RAIL_SEGMENTS; s++) {
      const zNear = nearZ - s * RAIL_LEN;
      const r = random();
      const state = r < 0.42 ? 0 : r < 0.72 ? 1 : 2;
      addRailingSegment(stone, side, zNear - RAIL_LEN / 2, state, random);
      addRailingPost(stone, side, zNear, state === 0 ? (random() - 0.5) * 0.04 : (random() - 0.5) * 0.16);
    }
  }
}

function addPier(stone: Build, metal: Build, z: number): void {
  stone.mirror(s => {
    stone.box(2.8, 5.8, 2.8, STONE_DARK, s * 5.4, PIER_BOTTOM + 2.9, z, { c: 0.12 });
  });
  stone.box(14, 1.0, 3.2, STONE, 0, -1.7, z, { c: 0.12 });
  metal.mirror(s => {
    metal.box(3.3, 0.3, 0.5, COLOR.gunmetal, s * 8.15, -1.95, z, { rz: s * 0.49, c: 0.04 });
  });
}

function addBar(
  build: Build,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  z: number,
  thick: number,
  color: number,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  build.box(len, thick, thick, color, (x1 + x2) / 2, (y1 + y2) / 2, z, {
    rz: Math.atan2(dy, dx),
    c: thick * 0.35,
  });
}

function addWorkingLamp(metal: Build, side: number, z: number): void {
  const bx = side * (BRIDGE.deckHalf - 0.45);
  const d = -side;
  metal
    .cyl(0.27, 0.35, 0.42, COLOR.ironDark, bx, 0.21, z, { seg: 8 })
    .cyl(0.23, 0.29, 0.18, COLOR.gunmetal, bx, 0.51, z, { seg: 8 })
    .cyl(0.07, 0.1, 3.35, COLOR.gunmetal, bx, 2.26, z, { seg: 6 })
    .cyl(0.11, 0.11, 0.13, COLOR.ironDark, bx, 1.5, z, { seg: 6 });
  const arm: [number, number][] = [
    [0, 3.92],
    [0.3, 4.18],
    [0.72, 4.3],
    [1.12, 4.3],
    [1.42, 4.16],
  ];
  for (let i = 0; i < arm.length - 1; i++) {
    const [ax, ay] = arm[i];
    const [cx, cy] = arm[i + 1];
    addBar(metal, bx + d * ax, ay, bx + d * cx, cy, z, 0.075, COLOR.gunmetal);
  }
  addBar(metal, bx, 3.45, bx + d * 0.95, 4.33, z, 0.045, COLOR.ironDark);
  const hx = bx + d * 1.42;
  metal
    .cyl(0.09, 0.32, 0.28, COLOR.gunmetal, hx, 4.02, z, { seg: 8 })
    .cyl(0.32, 0.32, 0.05, COLOR.ironDark, hx, 3.86, z, { seg: 8 })
    .ball(0.13, COLOR.warmLight, hx, 3.78, z, { glow: 3.2, det: 0 });
}

function addBrokenLamp(metal: Build, side: number, z: number): void {
  const bx = side * (BRIDGE.deckHalf - 0.45);
  const tilt = side * 0.22;
  const h = 1.9;
  const cx = bx - Math.sin(tilt) * (h / 2);
  const cy = 0.6 + Math.cos(tilt) * (h / 2);
  const topX = bx - Math.sin(tilt) * h;
  const topY = 0.6 + Math.cos(tilt) * h;
  metal
    .cyl(0.27, 0.35, 0.42, COLOR.ironDark, bx, 0.21, z, { seg: 8 })
    .cyl(0.23, 0.29, 0.18, COLOR.gunmetal, bx, 0.51, z, { seg: 8 })
    .cyl(0.07, 0.1, h, COLOR.gunmetal, cx, cy, z, { rz: tilt, seg: 6 })
    .box(0.16, 0.12, 0.16, COLOR.ironDark, topX, topY - 0.05, z)
    .cyl(0.06, 0.085, 2.2, COLOR.gunmetal, bx - side * 1.15, 0.11, z + 0.5, {
      rz: Math.PI / 2,
      ry: side * 0.25,
      seg: 6,
    })
    .cyl(0.09, 0.32, 0.26, COLOR.gunmetal, bx - side * 2.05, 0.36, z + 0.78, { rz: side * 1.2, seg: 8 });
}

function addLamps(metal: Build, nearZ: number): void {
  LAMPS.forEach(([dz, working], i) => {
    const z = BRIDGE.nearZ - dz;
    if (z > nearZ || z <= nearZ - CHUNK_LEN) return;
    const side = i % 2 === 0 ? -1 : 1;
    if (working) addWorkingLamp(metal, side, z);
    else addBrokenLamp(metal, side, z);
  });
}

function addSandbagLine(stone: Build, cx: number, cz: number, ry: number, len: number): void {
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  for (let row = 0; row < 2; row++) {
    const count = len - (row % 2);
    for (let i = 0; i < count; i++) {
      const lx = (i - (count - 1) / 2) * 0.96;
      const lz = row * 0.1;
      const x = cx + lx * cos + lz * sin;
      const z = cz - lx * sin + lz * cos;
      addSandbag(stone, x, groundY(x, z) + 0.16 + row * 0.32, z, ry, i + row * 9);
    }
  }
}

function addCrate(stone: Build, x: number, z: number, size: number, ry: number, tilt: number, color: ColorValue): void {
  stone.box(size, size * 0.82, size, color, x, groundY(x, z) + size * 0.41, z, {
    ry,
    rz: tilt,
    c: 0.06,
  });
}

function addBrokenCart(stone: Build, metal: Build, x: number, z: number, ry: number, flip: number): void {
  const gy = groundY(x, z);
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const at = (dx: number, dz: number): [number, number] => [x + dx * cos + dz * sin, z - dx * sin + dz * cos];
  stone
    .box(1.5, 0.4, 2.5, COLOR.wood, x, gy + 0.55, z, { ry, rz: flip * 0.18, rx: 0.08, c: 0.06 })
    .box(1.6, 0.12, 2.6, CRATE_DARK, x, gy + 0.76, z, { ry, rz: flip * 0.18, rx: 0.08, c: 0.04 });
  const [wx1, wz1] = at(0.95 * flip, -0.65);
  metal.cyl(0.55, 0.55, 0.16, COLOR.ironDark, wx1, gy + 0.55, wz1, { rz: Math.PI / 2, ry, seg: 10 });
  const [wx2, wz2] = at(-0.9 * flip, 1.0);
  metal.cyl(0.52, 0.52, 0.15, COLOR.ironDark, wx2, gy + 0.09, wz2, { seg: 10 });
  const [sx, sz] = at(0.5 * flip, -1.7);
  stone.box(0.16, 0.16, 1.5, COLOR.wood, sx, gy + 0.22, sz, { rx: 0.15, ry: ry + 0.2, rz: 0.1 });
}

function addBankProps(
  stone: Build,
  metal: Build,
  random: () => number,
  zFrom: number,
  zSpan: number,
  carts: [number, number, number, number][],
): void {
  for (let i = 0; i < 6; i++) {
    const x = (i % 2 ? 1 : -1) * (14 + random() * 18);
    const z = zFrom - random() * zSpan;
    const size = 0.85 + random() * 0.55;
    const color = i % 3 === 0 ? CRATE_DARK : COLOR.wood;
    addCrate(stone, x, z, size, random() * 1.4, (random() - 0.5) * 0.18, color);
    if (i % 3 === 0) addCrate(stone, x + 0.15, z, size * 0.85, random() * 1.4, 0.1, color);
  }
  for (const [x, z, ry, flip] of carts) addBrokenCart(stone, metal, x, z, ry, flip);
  for (let i = 0; i < 6; i++) {
    const x = (i % 2 ? 1 : -1) * (15 + random() * 22);
    const z = zFrom - 4 - random() * (zSpan - 8);
    addDeadTree(stone, x, groundY(x, z), z, 2.6 + random() * 3.4);
  }
}

// the first houses of the far bank, which the road runs between
function addNorthHouses(stone: Build, random: () => number): void {
  for (let i = 0; i < 24; i++) {
    const x = -86 + i * 7.4 + (random() - 0.5) * 2.4;
    if (Math.abs(x) < 9) continue;
    const z = BRIDGE.farZ - 38 - random() * 6;
    addHouse(stone, {
      x,
      y: groundY(x, z) - 0.3,
      z,
      w: 4.4 + random() * 1.8,
      d: 5 + random() * 2.4,
      h: 3.4 + random() * 3.4,
      ry: (random() - 0.5) * 0.3,
      wall: HOUSE_WALLS[i % HOUSE_WALLS.length],
      roof: HOUSE_ROOF,
      seed: i,
      faces: Math.abs(x) < 50 ? 'all' : 'front',
    });
  }
}

function addBanks(scene: THREE.Scene, mats: WorldMaterials, random: () => number): void {
  const southStone = new Build();
  const southMetal = new Build();
  addSandbagLine(southStone, -15.5, -1401, 0.12, 5);
  addSandbagLine(southStone, 15, -1399, -0.18, 4);
  addSandbagLine(southStone, -22, -1385, 0.35, 4);
  addSandbagLine(southStone, 20, -1384, -0.25, 5);
  addBankProps(southStone, southMetal, random, -1382, 20, [
    [-18.5, -1388, 0.5, 1],
    [21, -1391, -0.4, -1],
  ]);
  put(scene, southStone.mesh(mats.conc, mats.glow), 0, 0, 0);
  put(scene, southMetal.mesh(mats.steelMat, mats.glow), 0, 0, 0);

  const northStone = new Build();
  const northMetal = new Build();
  addSandbagLine(northStone, -16, -1572, 0.1, 5);
  addSandbagLine(northStone, 15.5, -1576, -0.2, 4);
  addSandbagLine(northStone, -24, -1590, -0.3, 4);
  addSandbagLine(northStone, 23, -1592, 0.25, 5);
  addBankProps(northStone, northMetal, random, -1572, 26, [
    [-19, -1594, 0.6, 1],
    [20, -1582, -0.5, -1],
  ]);
  addNorthHouses(northStone, random);
  put(scene, northStone.mesh(mats.conc, mats.glow), 0, 0, 0);
  put(scene, northMetal.mesh(mats.steelMat, mats.glow), 0, 0, 0);
}

export function makeBridge(scene: THREE.Scene, mats: WorldMaterials): void {
  const rng = createRng(152);
  const random = (): number => rng.next();
  for (let i = 0; i < CHUNK_COUNT; i++) {
    const nearZ = BRIDGE.nearZ - i * CHUNK_LEN;
    const farZ = nearZ - CHUNK_LEN;
    const stone = new Build();
    const metal = new Build();
    addDeck(stone, nearZ, farZ);
    addRailing(stone, nearZ, random);
    for (const d of PIERS) {
      if (Math.floor(d / CHUNK_LEN) === i) addPier(stone, metal, BRIDGE.nearZ - d);
    }
    addLamps(metal, nearZ);
    if (i === 0) addAbutment(stone, BRIDGE.nearZ, 1);
    if (i === CHUNK_COUNT - 1) {
      addAbutment(stone, BRIDGE.farZ, -1);
      addRailingPost(stone, -1, BRIDGE.farZ, 0);
      addRailingPost(stone, 1, BRIDGE.farZ, 0);
    }
    put(scene, stone.mesh(mats.conc, mats.glow), 0, 0, 0);
    put(scene, metal.mesh(mats.steelMat, mats.glow), 0, 0, 0);
  }
  addBanks(scene, mats, random);
}
