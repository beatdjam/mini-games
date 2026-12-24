// The avenue to the palace: stone ministry fronts, the square with empty plinths and dry pools, and the palace itself.
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import { COLOR } from '../../data/colors.ts';
import { CAPITAL } from '../../data/routes.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build, type ColorValue } from '../geo.ts';
import { put } from './put.ts';
import type { WorldMaterials } from './types.ts';

const FIRST_Z = -2880;
const SECTION_LEN = 40;
const SECTION_COUNT = 7;
const FRONT_X = 18;
const DEPTH = 10;
const PLAZA_Z = CAPITAL.plazaZ;
const PLAZA_HALF = 22;
const WING_INNER_X = 8.6;
const WING_FRONT_Z = -3088;
const WING_CZ = -3099;
const WING_WIDTH = 60 - WING_INNER_X;
const WING_DEPTH = 22;
const CENTRAL_CZ = -3135;
const CENTRAL_FRONT_Z = -3125;
const FORECOURT_END_Z = CAPITAL.gateZ - 30;

const SNIPERS: [number, number][] = [
  [1, -2936],
  [-1, -2940],
  [1, -3044],
  [-1, -3048],
];
const SAND_BAG_COLORS = [COLOR.sandbag, COLOR.sandbagLight, COLOR.sandbagDark];

interface CapitalCtx {
  stone: Build[];
  metal: Build[];
  rng: ReturnType<typeof createRng>;
}
interface SandbagPost {
  side: number;
  z: number;
  crateZ: number;
}

const sectionIndex = (z: number): number =>
  Math.min(SECTION_COUNT - 1, Math.max(0, Math.floor((FIRST_Z - z) / SECTION_LEN)));
const stoneAt = (ctx: CapitalCtx, z: number): Build => ctx.stone[sectionIndex(z)];
const metalAt = (ctx: CapitalCtx, z: number): Build => ctx.metal[sectionIndex(z)];
const nextHeight = (ctx: CapitalCtx): number => 14 + Math.floor(ctx.rng.next() * 9) * 0.5;

// ---- the ministry fronts along the avenue ----

function addColonnade(
  b: Build,
  side: number,
  front: number,
  zc: number,
  bodyZ: number,
  y0: number,
  height: number,
): void {
  const colH = height - 3.6;
  const colY = y0 + 1.4 + colH / 2;
  const colX = side * (front - 0.25);
  const span = bodyZ - 1.2;
  b.box(1.05, 0.8, bodyZ + 0.2, COLOR.stoneLight, side * (front - 0.3), y0 + height - 1.8, zc, { c: 0.12 });
  for (let i = 0; i <= 5; i++) {
    const cz = zc - span / 2 + (span * i) / 5;
    if (SNIPERS.some(([s, z]) => s === side && Math.abs(z - cz) < 1.9)) continue;
    b.cyl(0.44, 0.5, colH, COLOR.stoneLight, colX, colY, cz, { seg: 8 });
  }
}

function addWindows(
  b: Build,
  side: number,
  front: number,
  zc: number,
  bodyZ: number,
  y0: number,
  height: number,
  seed: number,
): void {
  const span = bodyZ - 1.2;
  const wx = side * (front - 0.07);
  const rows = [y0 + 5.2, y0 + height - 4.6];
  const sniper = front === FRONT_X ? SNIPERS.find(([s, z]) => s === side && Math.abs(z - zc) <= bodyZ / 2) : undefined;
  for (let row = 0; row < 2; row++) {
    for (let bay = 0; bay < 5; bay++) {
      const bz = zc - span / 2 + ((bay + 0.5) * span) / 5;
      if (sniper && Math.abs(bz - sniper[1]) < 1.8) continue;
      const lit = (seed * 11 + bay * 7 + row * 5 + (side > 0 ? 3 : 0)) % 19 === 0;
      b.box(
        0.2,
        2.0,
        1.3,
        lit ? COLOR.warmLight : COLOR.dark,
        wx,
        rows[row],
        bz,
        lit ? { glow: 0.85, c: 0.02 } : { c: 0.02 },
      );
      b.box(0.28, 0.22, 1.65, COLOR.stoneLight, side * (front - 0.14), rows[row] + 1.12, bz, { c: 0.05 });
    }
  }
  if (sniper) b.box(0.22, 2.6, 1.5, COLOR.soot, side * (front - 0.08), 9.3, sniper[1], { c: 0.02 });
}

function addBuilding(
  ctx: CapitalCtx,
  side: number,
  zc: number,
  width: number,
  front: number,
  height: number,
  seed: number,
): void {
  const b = stoneAt(ctx, zc);
  const bodyZ = width - 0.6;
  const x = side * (front + DEPTH / 2);
  const y0 = groundY(x, zc) - 0.2;
  const top = y0 + height;
  const bodyTop = top - 1.0;
  b.box(DEPTH, bodyTop - y0, bodyZ, COLOR.stone, x, (y0 + bodyTop) / 2, zc, { c: 0.28 });
  b.box(DEPTH + 0.5, 1.4, bodyZ + 0.25, COLOR.stoneDark, x, y0 + 0.7, zc, { c: 0.18 });
  b.box(DEPTH + 1.4, 1.0, bodyZ + 0.6, COLOR.stoneDark, x, top - 0.5, zc, { c: 0.2 });
  b.box(DEPTH + 0.35, 0.45, bodyZ + 0.15, COLOR.stoneLight, x, y0 + height * 0.52, zc, { c: 0.12 });
  addColonnade(b, side, front, zc, bodyZ, y0, height);
  addWindows(b, side, front, zc, bodyZ, y0, height, seed);
}

function addAvenue(ctx: CapitalCtx): void {
  const width = 23;
  for (let i = 0; i < 6; i++) {
    const zc = FIRST_Z - i * width - width / 2;
    for (const side of [-1, 1]) addBuilding(ctx, side, zc, width, FRONT_X, nextHeight(ctx), i * 2 + (side > 0 ? 1 : 0));
  }
}

function addPlazaFronts(ctx: CapitalCtx): void {
  const width = 22;
  const zStart = PLAZA_Z + PLAZA_HALF;
  for (let i = 0; i < 2; i++) {
    const zc = zStart - i * width - width / 2;
    for (const side of [-1, 1]) addBuilding(ctx, side, zc, width, 26, nextHeight(ctx), 20 + i * 2 + (side > 0 ? 1 : 0));
  }
}

function addGateFronts(ctx: CapitalCtx): void {
  const width = 18;
  const zc = PLAZA_Z - PLAZA_HALF - width / 2;
  for (const side of [-1, 1]) addBuilding(ctx, side, zc, width, FRONT_X, nextHeight(ctx), 30 + (side > 0 ? 1 : 0));
}

// ---- balconies and the square's empty plinths and dry pools ----

function addBalconyRail(b: Build, side: number, z: number): void {
  const edgeX = side * (FRONT_X - 2.0 + 0.08);
  b.box(0.16, 0.18, 3.0, COLOR.stoneDark, edgeX, 8.4, z, { c: 0.06 });
  for (const s of [-1, 1]) b.box(2.0, 0.18, 0.14, COLOR.stoneDark, side * 17, 8.4, z + s * 1.43, { c: 0.06 });
  for (const x of [16.08, 17.72])
    for (const s of [-1, 1]) b.box(0.16, 0.46, 0.16, COLOR.stoneDark, side * x, 8.23, z + s * 1.42, { c: 0.04 });
}

function addSniperBalconies(ctx: CapitalCtx): void {
  for (const [side, z] of SNIPERS) {
    const b = stoneAt(ctx, z);
    b.box(2.0, 0.35, 3.0, COLOR.stoneLight, side * 17, 8 - 0.175, z, { c: 0.1 });
    addBalconyRail(b, side, z);
    if (Math.abs(z - PLAZA_Z) <= PLAZA_HALF) {
      const base = groundY(side * 17, z);
      const slabBottom = 8 - 0.35;
      for (const s of [-1, 1])
        b.box(0.6, slabBottom - base, 0.6, COLOR.stone, side * 17.4, (base + slabBottom) / 2, z + s * 1.05, {
          taper: [0.9, 0.9],
          c: 0.12,
        });
      b.box(1.9, 0.6, 3.2, COLOR.stoneDark, side * 17, base + 0.3, z, { c: 0.15 });
    } else {
      for (const s of [-1, 1]) b.box(0.4, 0.45, 0.4, COLOR.stoneDark, side * 17.25, 7.33, z + s * 1.0, { c: 0.08 });
    }
  }
}

function addPedestal(b: Build, side: number, z: number): void {
  const x = side * 22;
  const y = groundY(x, z);
  b.box(3.0, 0.7, 3.0, COLOR.stoneDark, x, y + 0.35, z, { c: 0.18 });
  b.box(2.4, 1.2, 2.4, COLOR.stone, x, y + 1.3, z, { c: 0.15 });
  b.box(2.0, 0.5, 2.0, COLOR.stoneLight, x, y + 2.15, z, { c: 0.1 });
  b.box(1.7, 0.16, 1.5, COLOR.stoneDark, x, y + 2.48, z - 0.15, { ry: 0.2, rz: 0.08, c: 0.06 });
}

function addDryPool(b: Build, side: number, z: number): void {
  const x = side * 22;
  const y = groundY(x, z);
  const radius = 2.65;
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const color = i % 2 ? COLOR.stoneDark : COLOR.stone;
    b.box(0.55, 0.55, 1.8, color, x + Math.cos(angle) * radius, y + 0.275, z + Math.sin(angle) * radius, {
      ry: -angle,
      c: 0.08,
    });
  }
  b.cyl(2.35, 2.45, 0.18, COLOR.stoneDark, x, y + 0.09, z, { seg: 12 });
  b.cyl(0.55, 0.75, 0.5, COLOR.stoneDark, x, y + 0.25, z, { seg: 8 });
  b.box(1.1, 0.12, 0.35, COLOR.soot, x + 0.8, y + 0.21, z - 0.7, { ry: 0.5, c: 0.02 });
  b.box(0.9, 0.12, 0.3, COLOR.soot, x - 0.9, y + 0.21, z + 0.55, { ry: -0.8, c: 0.02 });
}

function addPlaza(ctx: CapitalCtx): void {
  const left = stoneAt(ctx, -3032);
  const leftPool = stoneAt(ctx, -3051);
  const rightPool = stoneAt(ctx, -3030);
  const right = stoneAt(ctx, -3052);
  addPedestal(left, -1, -3032);
  addDryPool(leftPool, -1, -3051);
  addDryPool(rightPool, 1, -3030);
  addPedestal(right, 1, -3052);
}

// ---- flags, lamps, sandbags and wrecked cars ----

function addFlags(ctx: CapitalCtx): void {
  for (let z = -2890; z >= -3070; z -= 20) {
    for (const side of [-1, 1]) {
      const b = metalAt(ctx, z);
      const x = side * 17.2;
      const y = groundY(x, z);
      b.cyl(0.07, 0.11, 15.0, COLOR.ironDark, x, y + 7.5, z, { seg: 6 });
      b.cyl(0.045, 0.045, 1.8, COLOR.ironDark, x, y + 14.3, z - 0.45, { rx: Math.PI / 2, seg: 5 });
      b.box(0.08, 5.5, 1.5, COLOR.red, x, y + 11.55, z - 0.55, { c: 0.02 });
      b.ball(0.15, COLOR.ironDark, x, y + 15.08, z, { det: 0 });
    }
  }
}

function addLamps(ctx: CapitalCtx): void {
  for (let z = -2900; z >= -3060; z -= 20) {
    for (const side of [-1, 1]) {
      if (SNIPERS.some(([s, sz]) => s === side && Math.abs(sz - z) < 2.6)) continue;
      const b = metalAt(ctx, z);
      const x = side * 17.6;
      const y = groundY(x, z);
      b.cyl(0.32, 0.42, 0.55, COLOR.ironDark, x, y + 0.275, z, { seg: 6 });
      b.cyl(0.07, 0.11, 4.2, COLOR.ironDark, x, y + 2.45, z, { seg: 6 });
      b.box(0.95, 0.12, 0.12, COLOR.ironDark, side * 17.27, y + 4.6, z, { c: 0.03 });
      b.box(0.5, 0.3, 0.42, COLOR.greyDark, side * 16.95, y + 4.45, z, { c: 0.08 });
      b.box(0.32, 0.18, 0.28, COLOR.warmLight, side * 16.95, y + 4.2, z, { glow: 2.0, c: 0.02 });
    }
  }
}

function addSandbagPosts(ctx: CapitalCtx): void {
  const posts: SandbagPost[] = [
    { side: -1, z: -2925, crateZ: -2922.4 },
    { side: 1, z: -2965, crateZ: -2967.6 },
    { side: -1, z: -3005, crateZ: -3002.4 },
    { side: 1, z: -3072, crateZ: -3074.5 },
  ];
  for (const { side, z, crateZ } of posts) {
    const b = stoneAt(ctx, z);
    const y = groundY(side * 17.15, z);
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 5; i++) {
        const zz = z - 2.0 + i * 1.0 + (row ? 0.12 : 0);
        const xx = side * (17.15 - (row ? 0.1 : -0.1));
        b.box(0.55, 0.36, 0.95, SAND_BAG_COLORS[(i + row) % 3], xx, y + 0.18 + row * 0.33, zz, {
          ry: i % 2 ? 0.07 : -0.07,
          c: 0.13,
        });
      }
    }
    b.box(1.1, 0.75, 0.9, COLOR.wood, side * 17.25, y + 0.375, crateZ, { ry: 0.15, c: 0.08 });
    b.box(1.15, 0.12, 0.95, COLOR.ironDark, side * 17.25, y + 0.8, crateZ, { ry: 0.15, c: 0.03 });
  }
}

function addWreckCar(b: Build, x: number, z: number, paint: ColorValue, roll: number, lift: number): void {
  const y0 = groundY(x, z) + lift;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const part = (lx: number, ly: number, lz: number, w: number, h: number, d: number, color: ColorValue): void => {
    const px = x + lx * cos - ly * sin;
    const py = y0 + lx * sin + ly * cos;
    b.box(w, h, d, color, px, py, z + lz, { rz: roll, c: 0.1 });
  };
  part(0, 0.62, 0, 1.7, 0.55, 4.2, paint);
  part(0, 1.2, -0.35, 1.5, 0.58, 1.85, COLOR.greyDark);
  for (const sx of [-0.88, 0.88])
    for (const wz of [-1.35, 1.35]) {
      const wx = x + sx * cos - 0.36 * sin;
      const wy = y0 + sx * sin + 0.36 * cos;
      b.cyl(0.36, 0.36, 0.22, COLOR.dark, wx, wy, z + wz, { rz: roll + Math.PI / 2, seg: 8 });
    }
}

function addWrecks(ctx: CapitalCtx): void {
  addWreckCar(metalAt(ctx, -2955), 17.6, -2955, COLOR.oliveDark, 1.45, 0.82);
  addWreckCar(metalAt(ctx, -3036.5), 18.4, -3036.5, COLOR.greyDark, 0.04, 0);
  addWreckCar(metalAt(ctx, -3039), -18.4, -3039, COLOR.grey, -0.03, 0);
}

// ---- the palace behind the gate ----

function addPalaceWindowZ(b: Build, x: number, y: number, z: number, w: number, h: number, lit: boolean): void {
  b.box(w, h, 0.2, lit ? COLOR.warmLight : COLOR.dark, x, y, z, lit ? { glow: 0.75, c: 0.02 } : { c: 0.02 });
  b.box(w + 0.5, 0.28, 0.34, COLOR.stoneLight, x, y + h / 2 + 0.2, z + 0.04, { c: 0.05 });
}

function addPalaceWindowX(b: Build, side: number, y: number, z: number, w: number, h: number, lit: boolean): void {
  const glassX = side * (WING_INNER_X - 0.09);
  const frameX = side * (WING_INNER_X - 0.2);
  b.box(0.2, h, w, lit ? COLOR.warmLight : COLOR.dark, glassX, y, z, lit ? { glow: 0.75, c: 0.02 } : { c: 0.02 });
  b.box(0.34, 0.28, w + 0.5, COLOR.stoneLight, frameX, y + h / 2 + 0.2, z, { c: 0.05 });
}

function addWingInner(b: Build, side: number): void {
  for (const z of [-3092, -3099, -3106])
    for (const y of [8, 18.2]) addPalaceWindowX(b, side, y, z, 1.4, 3.0, side === -1 && z === -3099 && y === 8);
  for (const z of [-3089, -3095.3, -3102.7, -3109])
    b.box(0.5, 21.2, 0.9, COLOR.stoneLight, side * (WING_INNER_X - 0.25), 13.0, z, { c: 0.12 });
}

function addWingTower(b: Build, side: number): void {
  const tx = side * 50;
  const tz = -3092.5;
  b.box(9, 28, 9, COLOR.stone, tx, 14, tz, { taper: [0.92, 0.92], c: 0.4 });
  b.box(8.8, 0.6, 8.8, COLOR.stoneDark, tx, 20, tz, { c: 0.15 });
  b.box(10, 1.2, 10, COLOR.stoneDark, tx, 28.4, tz, { c: 0.2 });
  b.box(8.0, 4.4, 8.0, COLOR.stoneDark, tx, 31.1, tz, { taper: [0.14, 0.14], c: 0.06 });
  b.ball(0.3, COLOR.stoneDark, tx, 33.45, tz, { det: 0 });
  addPalaceWindowZ(b, tx, 9.5, WING_FRONT_Z + 0.09, 1.2, 2.8, false);
  addPalaceWindowZ(b, tx, 21.0, WING_FRONT_Z + 0.09, 1.2, 2.8, side === 1);
}

function addPalaceWing(ctx: CapitalCtx, side: number): void {
  const b = stoneAt(ctx, WING_CZ);
  const cx = side * (WING_INNER_X + WING_WIDTH / 2);
  b.box(WING_WIDTH, 24, WING_DEPTH, COLOR.stone, cx, 12, WING_CZ, { c: 0.45 });
  b.box(WING_WIDTH + 0.8, 2.0, WING_DEPTH + 1.0, COLOR.stoneDark, cx, 25, WING_CZ, { c: 0.25 });
  b.box(WING_WIDTH + 0.8, 2.2, WING_DEPTH + 0.8, COLOR.stoneDark, cx, 1.1, WING_CZ, { c: 0.22 });
  b.box(WING_WIDTH + 0.35, 0.45, WING_DEPTH + 0.5, COLOR.stoneLight, cx, 13.4, WING_CZ, { c: 0.15 });
  for (let j = 0; j < 8; j++) {
    const px = side * (WING_INNER_X + (WING_WIDTH * j) / 7);
    if (Math.abs(Math.abs(px) - 50) < 5.1) continue;
    b.box(0.9, 21.2, 0.8, COLOR.stoneLight, px, 13.0, WING_FRONT_Z + 0.35, { c: 0.12 });
  }
  for (let j = 0; j < 7; j++) {
    const wx = side * (WING_INNER_X + (WING_WIDTH * (j + 0.5)) / 7);
    if (Math.abs(Math.abs(wx) - 50) < 5.1) continue;
    addPalaceWindowZ(b, wx, 8.0, WING_FRONT_Z + 0.09, 1.7, 3.2, side === 1 && j === 1);
    addPalaceWindowZ(b, wx, 18.2, WING_FRONT_Z + 0.09, 1.7, 3.2, false);
  }
  addWingInner(b, side);
  addWingTower(b, side);
}

function addCentralFront(b: Build): void {
  const z = CENTRAL_FRONT_Z + 0.09;
  b.box(5.4, 6.0, 0.24, COLOR.soot, 0, 7.0, z, { c: 0.02 });
  b.box(6.6, 0.5, 0.4, COLOR.stoneLight, 0, 10.25, z + 0.12, { c: 0.06 });
  addPalaceWindowZ(b, 0, 17.0, z, 3.8, 5.0, true);
  for (const side of [-1, 1]) {
    for (const dx of [9.5, 16, 22.5, 29]) {
      const x = side * dx;
      addPalaceWindowZ(b, x, 8.2, z, 2.0, 3.4, side === -1 && dx === 16);
      addPalaceWindowZ(b, x, 20.0, z, 2.0, 3.4, false);
    }
  }
  for (const x of [-32, -26, -19.5, -13, -6.5, 6.5, 13, 19.5, 26, 32])
    b.box(1.2, 21.6, 1.0, COLOR.stoneLight, x, 13.2, CENTRAL_FRONT_Z + 0.45, { c: 0.14 });
}

function addStairs(b: Build): void {
  for (let i = 0; i < 8; i++) {
    const height = (i + 1) * 0.5;
    const z = FORECOURT_END_Z - 1 - (i + 0.5) * 1.5;
    const color = i % 2 ? COLOR.stone : COLOR.stoneLight;
    b.box(14, height, 1.5, color, 0, height / 2, z, { c: 0.2 });
  }
  for (const side of [-1, 1])
    b.box(0.7, 1.6, 0.7, COLOR.stoneDark, side * 7.25, 0.8, FORECOURT_END_Z - 0.8, { c: 0.12 });
}

function addDome(b: Build): void {
  b.cyl(12.4, 13.2, 3.2, COLOR.stoneDark, 0, 27.6, CENTRAL_CZ, { seg: 16 });
  b.cyl(13.4, 13.5, 0.55, COLOR.stoneLight, 0, 28.95, CENTRAL_CZ, { seg: 16 });
  b.ball(10.8, COLOR.grey, 0, 29.2, CENTRAL_CZ, { det: 2 });
}

function addCentralPalace(ctx: CapitalCtx): void {
  const b = stoneAt(ctx, CENTRAL_CZ);
  b.box(68, 24, 20, COLOR.stone, 0, 12, CENTRAL_CZ, { c: 0.5 });
  b.box(69, 2.0, 21, COLOR.stoneDark, 0, 25, CENTRAL_CZ, { c: 0.25 });
  b.box(69, 2.4, 21, COLOR.stoneDark, 0, 1.2, CENTRAL_CZ, { c: 0.22 });
  b.box(68.4, 0.45, 20.4, COLOR.stoneLight, 0, 13.4, CENTRAL_CZ, { c: 0.15 });
  addCentralFront(b);
  addStairs(b);
  addDome(b);
}

function addPalace(ctx: CapitalCtx): void {
  addPalaceWing(ctx, -1);
  addPalaceWing(ctx, 1);
  addCentralPalace(ctx);
}

export function makeCapital(scene: THREE.Scene, mats: WorldMaterials): void {
  const ctx: CapitalCtx = {
    stone: Array.from({ length: SECTION_COUNT }, () => new Build()),
    metal: Array.from({ length: SECTION_COUNT }, () => new Build()),
    rng: createRng(97),
  };
  addAvenue(ctx);
  addPlazaFronts(ctx);
  addGateFronts(ctx);
  addSniperBalconies(ctx);
  addPlaza(ctx);
  addFlags(ctx);
  addLamps(ctx);
  addSandbagPosts(ctx);
  addWrecks(ctx);
  addPalace(ctx);
  for (let i = 0; i < SECTION_COUNT; i++) {
    put(scene, ctx.stone[i].mesh(mats.conc, mats.glow), 0, 0, 0);
    put(scene, ctx.metal[i].mesh(mats.steelMat, mats.glow), 0, 0, 0);
  }
}
