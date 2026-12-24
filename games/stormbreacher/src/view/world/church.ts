// The church of the second mission: a ruined church, sandbags, dead trees and a village on fire.
import { createRng } from '@engine/core/index.ts';
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { CHURCH_Z } from '../../data/field.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build } from '../geo.ts';
import { put } from './put.ts';
import type { WorldMaterials } from './types.ts';

const STONE_BURNT = '#3b3631';
const GLASS_COLORS = ['#33262a', '#232c36', '#363226', '#25322c'];
const SAND_BAG_COLORS = [COLOR.sandbag, COLOR.sandbagLight, COLOR.sandbagDark];
const CANDLES: [number, number][] = [
  [-6.2, 7.5],
  [6.2, 7.5],
  [0, 13],
];
// The ruin sits south of the open north end, inside z = CHURCH_Z + 9.6 .. 18.
const WALL_X = 8.95;
const WALL_T = 0.8;
const WALL_Z0 = 9.6;
const WALL_Z1 = 17.4;
const WALL_Z_MID = (WALL_Z0 + WALL_Z1) / 2;
const WALL_LEN = WALL_Z1 - WALL_Z0;
const WALL_H = 9.5;
const BASE_H = 1.6;
const BAND_Y = 8.55;
const BAND_H = 1.9;
const PIER_Z = [10.1, 13.5, 16.9];
const WINDOW_Z = [11.8, 15.2];
const COLUMN_Z = [10.1, 13.5, 16.9];
const BUTTRESS_Z = [10.1, 13.5, 16.9];
const TOWER_X = 7.7;
const TOWER_Z = 16.5;

function groundAt(x: number, z: number): number {
  return groundY(x, CHURCH_Z + z);
}

function addPier(b: Build, side: number, z: number, y: number, height: number, broken: boolean): void {
  const x = side * WALL_X;
  const color = broken ? COLOR.stoneDark : COLOR.stone;
  b.box(WALL_T, height, 0.98, color, x, y + BASE_H + height / 2, CHURCH_Z + z, { c: 0.08 });
  if (!broken) return;
  b.box(0.85, 0.42, 0.7, STONE_BURNT, x, y + BASE_H + height + 0.14, CHURCH_Z + z, {
    rx: 0.1,
    ry: 0.2,
    rz: 0.08,
    c: 0.05,
  });
  b.box(1.05, 0.55, 0.8, COLOR.stoneDark, x + side * 0.5, y + 0.35, CHURCH_Z + z + 0.4, {
    rx: 0.2,
    ry: 0.6,
    rz: 0.1,
    c: 0.05,
  });
}

function addSideWindow(b: Build, random: () => number, side: number, winZ: number, y: number): void {
  const x = side * WALL_X;
  const z = CHURCH_Z + winZ;
  for (const s of [-1, 1])
    b.box(0.42, 5.8, 0.28, COLOR.stoneLight, x, y + 4.5, z + s * 1.07, { c: 0.04 }).box(
      0.42,
      0.45,
      0.95,
      COLOR.stoneLight,
      x,
      y + 7.0,
      z + s * 0.52,
      { rx: s * 0.62, c: 0.04 },
    );
  b.box(0.42, 0.45, 0.42, COLOR.stoneLight, x, y + 7.46, z, { c: 0.04 })
    .box(0.28, 5.2, 0.16, COLOR.stoneDark, x, y + 4.3, z, { c: 0.03 })
    .box(0.28, 0.16, 1.95, COLOR.stoneDark, x, y + 5.55, z, { c: 0.03 });
  for (let i = 0; i < 3; i++) {
    const skip = random() > 0.55;
    const h = 0.9 + random() * 1.0;
    const gy = 2.6 + random() * 4.1;
    const off = random() > 0.5 ? 0.46 : -0.46;
    const color = GLASS_COLORS[Math.floor(random() * GLASS_COLORS.length)];
    if (skip) continue;
    b.box(0.05, h, 0.72, color, x, y + gy, z + off, { c: 0.02 });
  }
}

function addSideWall(b: Build, random: () => number, side: number): void {
  const x = side * WALL_X;
  const y = groundAt(x, WALL_Z_MID);
  b.box(WALL_T, BASE_H, WALL_LEN, COLOR.stoneDark, x, y + BASE_H / 2, CHURCH_Z + WALL_Z_MID, { c: 0.08 });
  const breakZ = side > 0 ? 13.5 : 10.1;
  for (const z of PIER_Z) {
    const broken = z === breakZ;
    addPier(b, side, z, y, broken ? 2.8 : 6.0, broken);
  }
  if (side > 0) {
    b.box(WALL_T, BAND_H, 3.4, COLOR.stone, x, y + BAND_Y, CHURCH_Z + 11.3, { c: 0.08 });
    b.box(WALL_T, BAND_H, 3.0, COLOR.stoneDark, x, y + BAND_Y - 0.1, CHURCH_Z + 15.8, { rx: 0.03, c: 0.08 });
  } else {
    b.box(WALL_T, BAND_H, 6.8, COLOR.stone, x, y + BAND_Y, CHURCH_Z + 14.0, { c: 0.08 });
  }
  for (const z of WINDOW_Z) addSideWindow(b, random, side, z, y);
  const bx = side * (WALL_X + 0.6);
  for (const z of BUTTRESS_Z) {
    const gy = groundAt(bx, z);
    b.box(1.0, 6.4, 1.0, COLOR.stoneDark, bx, gy + 3.2, CHURCH_Z + z, { rz: -side * 0.09, c: 0.07 });
  }
  const chips = side > 0 ? [10.7, 12.3, 15.0, 16.3] : [11.5, 13.4, 15.2, 16.8];
  for (const z of chips) {
    b.box(0.82, 0.35 + random() * 0.45, 1.1 + random() * 1.1, COLOR.stoneLight, x, y + WALL_H + 0.12, CHURCH_Z + z, {
      rx: (random() - 0.5) * 0.2,
      rz: (random() - 0.5) * 0.15,
      c: 0.06,
    });
  }
}

function addColumns(b: Build, random: () => number): void {
  for (const side of [-1, 1]) {
    for (let i = 0; i < COLUMN_Z.length; i++) {
      const z = COLUMN_Z[i];
      const x = side * 8.1;
      const gy = groundAt(x, z);
      const broken = (side > 0 && i === 1) || (side < 0 && (i === 0 || i === 2));
      const h = broken ? 1.8 + random() * 1.0 : 5.4;
      b.box(1.0, 0.55, 1.0, COLOR.stoneDark, x, gy + 0.27, CHURCH_Z + z, { c: 0.06 });
      b.cyl(0.36, 0.43, h, COLOR.stone, x, gy + 0.55 + h / 2, CHURCH_Z + z, { seg: 8, c: 0.06 });
      if (broken) {
        b.box(0.8, 0.4, 0.8, STONE_BURNT, x, gy + 0.55 + h + 0.12, CHURCH_Z + z, {
          rx: 0.12,
          ry: 0.3,
          rz: 0.1,
          c: 0.05,
        });
      } else {
        b.box(0.92, 0.42, 0.92, COLOR.stoneLight, x, gy + 0.55 + h + 0.2, CHURCH_Z + z, { c: 0.05 });
        b.box(0.5, 0.35, 1.2, COLOR.stoneDark, x, gy + 0.55 + h + 0.55, CHURCH_Z + z + 0.45, { rx: 0.4, c: 0.05 });
      }
    }
  }
  const drums: [number, number, number, number][] = [
    [-8.1, 12.4, 2.8, 0.2],
    [8.1, 15.9, 3.0, -0.25],
  ];
  for (const [x, z, len, ry] of drums) {
    b.cyl(0.4, 0.42, len, COLOR.stone, x, groundAt(x, z) + 0.36, CHURCH_Z + z, {
      rx: Math.PI / 2,
      ry,
      seg: 8,
      c: 0.06,
    });
  }
}

function addChurchArc(b: Build, random: () => number): void {
  addSideWall(b, random, 1);
  addSideWall(b, random, -1);
  addColumns(b, random);
}

function addSouthTower(b: Build, side: number, tall: boolean): void {
  // The broken west tower stands a little farther out so its north face stays clear of the end camera.
  const x = side > 0 ? TOWER_X : -(TOWER_X + 0.75);
  const z = TOWER_Z;
  const y = groundAt(x, z);
  b.box(2.8, 0.8, 2.5, COLOR.stoneDark, x, y + 0.4, CHURCH_Z + z, { c: 0.08 });
  if (tall) {
    const h = 10.6;
    b.box(2.5, h, 2.3, COLOR.stone, x, y + 0.8 + h / 2, CHURCH_Z + z, { c: 0.1 });
    b.cyl(0.12, 1.45, 2.8, STONE_BURNT, x, y + 0.8 + h + 1.4, CHURCH_Z + z, { seg: 6, c: 0.04 });
    b.box(0.5, 1.9, 0.18, COLOR.soot, x, y + 7.4, CHURCH_Z + z - 1.14, { c: 0.02 });
    b.box(0.75, 0.28, 0.24, COLOR.stoneLight, x, y + 8.45, CHURCH_Z + z - 1.14, { c: 0.03 });
    b.box(0.75, 0.28, 0.24, COLOR.stoneLight, x, y + 6.35, CHURCH_Z + z - 1.14, { c: 0.03 });
    return;
  }
  const h = 6.8;
  b.box(2.5, h, 2.3, COLOR.stone, x, y + 0.8 + h / 2, CHURCH_Z + z, { c: 0.1 });
  b.box(2.5, 0.72, 2.3, STONE_BURNT, x, y + 0.8 + h + 0.22, CHURCH_Z + z, {
    rx: 0.06,
    ry: 0.15,
    rz: -0.05,
    c: 0.05,
  });
  b.box(1.5, 0.8, 1.3, COLOR.stoneDark, x + side * 1.1, y + 0.45, CHURCH_Z + 15.9, {
    rx: 0.2,
    ry: 0.7,
    rz: 0.12,
    c: 0.06,
  });
}

function addSouthFacade(b: Build): void {
  addSouthTower(b, -1, false);
  addSouthTower(b, 1, true);
  const z = 17.15;
  const y = groundAt(0, 17.0);
  const wallColor = COLOR.stone;
  for (const side of [-1, 1]) {
    const cx = side * 4.35;
    b.box(3.9, 2.1, 1.0, wallColor, cx, y + 1.05, CHURCH_Z + z, { c: 0.08 });
    b.box(0.62, 2.65, 1.15, COLOR.stoneLight, side * 2.5, y + 1.325, CHURCH_Z + z - 0.05, { c: 0.05 });
  }
  const blocks: [number, number, number, number][] = [
    [-5.3, 2.0, 0.55, 0.02],
    [-3.6, 0.85, 0.35, -0.04],
    [-0.9, 1.6, 0.42, 0.26],
    [1.3, 1.15, 0.4, -0.18],
    [3.9, 2.2, 0.65, 0.05],
    [5.75, 0.85, 0.32, -0.03],
  ];
  for (let i = 0; i < blocks.length; i++) {
    const [cx, w, h, rz] = blocks[i];
    b.box(w, h, 0.95, i % 2 ? COLOR.stoneDark : COLOR.stoneLight, cx, y + 2.1 + h / 2, CHURCH_Z + z, { rz, c: 0.06 });
  }
}

function addAltar(b: Build): void {
  const y = groundAt(0, 16.35);
  b.box(4.4, 0.38, 1.35, COLOR.stoneDark, 0, y + 0.19, CHURCH_Z + 16.35, { c: 0.08 })
    .box(2.8, 1.0, 0.78, COLOR.stoneLight, 0, y + 0.88, CHURCH_Z + 16.4, { c: 0.07 })
    .box(1.0, 0.72, 0.62, COLOR.stone, 1.55, y + 0.72, CHURCH_Z + 16.2, {
      rx: 0.1,
      ry: 0.5,
      rz: 0.06,
      c: 0.05,
    })
    .box(0.14, 1.1, 0.14, COLOR.ironDark, -0.9, y + 1.93, CHURCH_Z + 16.5, { rz: 0.3, c: 0.03 });
  b.cyl(0.22, 0.28, 0.16, COLOR.ironDark, -1.06, y + 2.47, CHURCH_Z + 16.5, { rz: 0.3, seg: 8, c: 0.03 });
}

function addPew(b: Build, x: number, z: number, ry: number, broken: boolean): void {
  const y = groundAt(x, z);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const place = (
    w: number,
    h: number,
    d: number,
    color: number,
    lx: number,
    ly: number,
    lz: number,
    rz: number,
  ): void => {
    b.box(w, h, d, color, x + lx * c + lz * s, y + ly, CHURCH_Z + z - lx * s + lz * c, { ry, rz, c: 0.05 });
  };
  place(3.4, 0.16, 0.62, COLOR.wood, 0, 0.55, 0, 0);
  place(3.4, 0.82, 0.14, COLOR.wood, 0, 0.96, 0.34, broken ? -0.35 : -0.1);
  for (const sgn of [-1, 1]) place(0.16, 0.62, 0.6, COLOR.ironDark, sgn * 1.55, 0.31, 0, 0);
}

function addChurchSouth(b: Build): void {
  addSouthFacade(b);
  addAltar(b);
  addPew(b, -4.9, 16.15, 0, false);
  addPew(b, 4.5, 15.8, -0.28, true);
}

function addChurchFloor(b: Build): void {
  for (const side of [-1, 1]) {
    const x = side * 8.65;
    b.box(1.4, 0.12, WALL_LEN, COLOR.stoneDark, x, groundAt(x, WALL_Z_MID) + 0.04, CHURCH_Z + WALL_Z_MID, { c: 0.05 });
  }
  b.box(11.0, 0.12, 1.9, COLOR.stoneDark, 0, groundAt(0, 16.65) + 0.04, CHURCH_Z + 16.65, { c: 0.05 });
}

function addCross(b: Build): void {
  const cx = 7.0;
  const cz = 14.6;
  const gy = groundAt(cx, 14.6);
  const lean = 0.2;
  const rx = 0.07;
  const sinA = Math.sin(lean);
  const cosA = Math.cos(lean);
  b.box(0.9, 0.5, 0.9, STONE_BURNT, cx, gy + 0.2, CHURCH_Z + cz, { ry: 0.3, rx: 0.1, c: 0.05 });
  b.box(0.35, 4.2, 0.35, COLOR.wood, cx - sinA * 2.1, gy + cosA * 2.1, CHURCH_Z + cz + Math.sin(rx) * 2.1, {
    rx,
    rz: lean,
    c: 0.03,
  });
  b.box(2.0, 0.32, 0.32, COLOR.wood, cx - sinA * 3.2, gy + cosA * 3.2, CHURCH_Z + cz + Math.sin(rx) * 3.2, {
    rx,
    rz: lean,
    c: 0.03,
  });
}

function addRubbleAt(b: Build, random: () => number, x: number, z: number): void {
  const gy = groundAt(x, z);
  if (random() > 0.42) {
    const r = 0.3 + random() * 0.65;
    const color = random() > 0.5 ? COLOR.stone : COLOR.stoneDark;
    b.box(r * 1.7, r, r * 1.3, color, x, gy + r * 0.42, CHURCH_Z + z, {
      rx: (random() - 0.5) * 0.5,
      ry: random() * 3,
      rz: (random() - 0.5) * 0.4,
      c: 0.05,
    });
    return;
  }
  const r = 0.25 + random() * 0.55;
  const color = random() > 0.5 ? COLOR.stoneDark : STONE_BURNT;
  b.ball(r, color, x, gy + r * 0.5, CHURCH_Z + z, { det: 0, ry: random() * 3, c: 0.05 });
}

function addChurchCrossAndRubble(b: Build, random: () => number): void {
  addCross(b);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const x = side * (8.4 + random() * 3.2);
      const z = 10.4 + random() * 6.4;
      addRubbleAt(b, random, x, z);
    }
  }
  for (let i = 0; i < 10; i++) {
    const sign = i % 2 ? 1 : -1;
    const x = sign * (3.2 + random() * 2.5);
    const z = 16.6 + random() * 0.4;
    addRubbleAt(b, random, x, z);
  }
}

function addChurchSlabsAndCandles(build: Build): void {
  for (let i = 0; i < 8; i++) {
    const x = -4.4 + (i % 4) * 2.4 + 0.8;
    const z = 9 + (i % 2) * 1.6 + (i > 3 ? 3 : 0);
    build.box(0.75, 0.1, 2.0, '#8a8468', x - 0.8, groundAt(x, z) + 0.1, CHURCH_Z + z, { c: 0.03 });
  }
  for (const [x, z] of CANDLES) {
    build.cyl(0.05, 0.05, 2.1, COLOR.ironDark, x, groundAt(x, z) + 1, CHURCH_Z + z, { seg: 5 });
    build.box(0.3, 0.4, 0.3, COLOR.candle, x, groundAt(x, z) + 2.2, CHURCH_Z + z, { glow: 3.2, c: 0.04 });
    build.box(0.42, 0.08, 0.42, COLOR.ironDark, x, groundAt(x, z) + 2.46, CHURCH_Z + z, { c: 0.01 });
  }
}

function addChurchSandBags(build: Build): void {
  for (let i = 0; i < 15; i++) {
    const angle = -1.3 + i * 0.186;
    const x = Math.sin(angle) * 10.6;
    const z = 4.6 - Math.cos(angle) * 8.8;
    for (let k = 0; k < 2; k++) {
      for (const side of [-0.48, 0.48]) {
        build.box(
          0.95,
          0.36,
          0.55,
          SAND_BAG_COLORS[(i + k) % 3],
          x + Math.cos(angle) * side,
          groundAt(x, z) + 0.16 + k * 0.32,
          CHURCH_Z + z + Math.sin(angle) * side,
          { ry: -angle, c: 0.13 },
        );
      }
    }
  }
}

function addDeadTrees(build: Build, random: () => number): void {
  for (let i = 0; i < 24; i++) {
    const angle = (random() - 0.5) * 3;
    const dist = 21 + random() * 34;
    const x = Math.sin(angle) * dist;
    const z = -Math.cos(angle) * dist;
    const height = 2.5 + random() * 4;
    const leanX = (random() - 0.5) * 0.3;
    const leanZ = (random() - 0.5) * 0.4;
    build.cyl(0.1, 0.26, height, '#2c241d', x, groundAt(x, z) + height / 2 - 0.2, CHURCH_Z + z, {
      rx: leanX,
      rz: leanZ,
      seg: 6,
    });
    build.cyl(0.04, 0.1, 1.5, '#2c241d', x + 0.5, groundAt(x, z) + height * 0.7, CHURCH_Z + z, {
      rz: -0.9,
      seg: 5,
    });
  }
}

function addBurningVillage(scene: THREE.Scene, mats: WorldMaterials, random: () => number): void {
  const build = new Build();
  for (let i = 0; i < 26; i++) {
    const x = -95 + i * 7.6 + random() * 3;
    const height = 4 + random() * 7;
    const z = -78 - random() * 24;
    const width = 5 + random() * 4;
    build.box(width, height, 6, '#1d1b1c', x, height / 2, CHURCH_Z + z, { c: 0.05 });
    if (random() < 0.6) {
      const roofWidth = 4 + random() * 3;
      build.box(roofWidth, 2.4, 5, '#191718', x, height + 0.9, CHURCH_Z + z, {
        taper: [0.1, 1],
        c: 0.02,
      });
    }
    if (random() < 0.4) {
      build.box(1, 1.3, 0.2, '#ff7a30', x, height * 0.55, CHURCH_Z + z + 3.05, {
        glow: 2.2,
        c: 0.01,
      });
    }
  }
  put(scene, build.mesh(mats.conc, mats.glow, false), 0, 0, 0);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 420).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x14120e, roughness: 1, envMapIntensity: 0.3 }),
  );
  plane.position.set(0, -1.4, -800);
  scene.add(plane);
}

export function makeChurch(scene: THREE.Scene, mats: WorldMaterials, random: () => number): void {
  const build = new Build();
  const rng = createRng(29);
  const churchRandom = (): number => rng.next();
  addChurchArc(build, churchRandom);
  addChurchSouth(build);
  addChurchFloor(build);
  addChurchCrossAndRubble(build, churchRandom);
  addChurchSlabsAndCandles(build);
  addChurchSandBags(build);
  addDeadTrees(build, random);
  put(scene, build.mesh(mats.conc, mats.glow), 0, 0, 0);
  addBurningVillage(scene, mats, random);
}
