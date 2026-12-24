// The night station yard: tracks, platform and canopy, station house, sheds and the train store.
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import { COLOR } from '../../data/colors.ts';
import { STATION } from '../../data/routes.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build } from '../geo.ts';
import { put } from './put.ts';
import type { WorldMaterials } from './types.ts';

const Z_START = -2380;
const Z_END = -2580;
const SECTION = 40;
const TRACKS = [STATION.railX, 26, 32];
const PLATFORM_X = -18.5;
const BUILDING_X = -23;
const COLUMN_Z = Array.from({ length: 17 }, (_, i) => -2384 - i * 12);
const LAMP_Z = Array.from({ length: 16 }, (_, i) => -2390 - i * 12);
const POST_Z = [-2392, -2416, -2440, -2464, -2488, -2512, -2536, -2560];
const WINDOW_Z = [-2432, -2440, -2448, -2456, -2464, -2480, -2488, -2496, -2504, -2512];
const FREIGHT: [number, number][] = [
  [26, -2402],
  [32, -2438],
  [26, -2450],
  [32, -2478],
  [26, -2520],
  [32, -2557],
];
const SIGNAL_Z = -2428;
const TOWER_Z = -2470;
const COAL_Z = -2548;
const YARD_SHEDS: ShedSpec[] = [
  { x: 44, z: -2396, w: 12, d: 22, h: 7.8, saw: false },
  { x: 58, z: -2436, w: 14, d: 22, h: 8.5, saw: true },
  { x: 50, z: -2476, w: 12, d: 22, h: 7.8, saw: false },
  { x: 60, z: -2516, w: 12, d: 22, h: 8.5, saw: true },
  { x: 46, z: -2556, w: 14, d: 22, h: 9, saw: false },
  { x: 58, z: -2596, w: 12, d: 22, h: 7.8, saw: true },
];
const YARD_WAGON_GAPS = [-2416, -2456, -2496, -2536, -2576];
const YARD_WAGON_X = [40, 42, 41, 42, 40];
const YARD_COAL: [number, number][] = [
  [36.5, -2415],
  [36.2, -2458],
  [36.5, -2590],
];
const TOWN_HOUSES: HouseSpec[] = [
  { x: -34, z: -2402, w: 12, d: 10, h: 9 },
  { x: -57, z: -2410, w: 11, d: 11, h: 10.5 },
  { x: -33, z: -2448, w: 11, d: 9, h: 7.5 },
  { x: -56, z: -2454, w: 13, d: 12, h: 12 },
  { x: -35, z: -2492, w: 13, d: 10, h: 10 },
  { x: -58, z: -2498, w: 11, d: 10, h: 8 },
  { x: -34, z: -2536, w: 12, d: 11, h: 9.5 },
  { x: -57, z: -2542, w: 12, d: 9, h: 7.5 },
  { x: -35, z: -2580, w: 11, d: 10, h: 8.5 },
  { x: -58, z: -2586, w: 12, d: 11, h: 10 },
];
const TOWN_CHIMNEYS: [number, number, number][] = [
  [-40, -2424, 22],
  [-50, -2506, 25],
  [-63, -2558, 21],
];
const FAR_FACTORIES: ShedSpec[] = [
  { x: -32, z: -2618, w: 14, d: 20, h: 11, saw: false },
  { x: -48, z: -2638, w: 12, d: 18, h: 14, saw: false },
  { x: -64, z: -2618, w: 12, d: 20, h: 10, saw: false },
  { x: 44, z: -2620, w: 14, d: 20, h: 12, saw: false },
  { x: 58, z: -2640, w: 12, d: 18, h: 14, saw: false },
  { x: 70, z: -2624, w: 10, d: 20, h: 10, saw: false },
];
const POLE_X = 29;
const POLE_Z = Array.from({ length: 10 }, (_, i) => -2384 - i * 24);
const SLEEPER_BUNDLES: [number, number][] = [
  [23.3, -2404],
  [35, -2462],
  [23.3, -2570],
];
const SWITCH_Z = [-2442, -2528];
const NEAR_SIGNS: [number, number, number][] = [
  [24.1, -2396, 0.15],
  [34.9, -2444, -0.2],
  [24.1, -2496, 0.1],
  [34.9, -2562, 0.2],
];
const NEAR_DRUMS: [number, number][] = [
  [34.7, -2402],
  [35.4, -2402.5],
  [35, -2403.3],
  [24, -2477.5],
  [24.7, -2478.3],
  [24.2, -2479.2],
  [34.8, -2512],
  [35.2, -2512.8],
];

interface ShedSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  saw: boolean;
}

interface HouseSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

function addRoofPrism(
  b: Build,
  x: number,
  y: number,
  z: number,
  r: number,
  length: number,
  seg: number,
  color: number,
): void {
  b.cyl(r, r, length, color, x, y, z, { rx: -Math.PI / 2, seg });
}

function addYardSheds(stone: Build, zHi: number, zLo: number): void {
  for (const shed of YARD_SHEDS) {
    if (shed.z < zLo || shed.z >= zHi) continue;
    const gy = groundY(shed.x, shed.z);
    const bodyH = shed.h - 3.2;
    stone.box(shed.w, bodyH, shed.d, COLOR.gunmetal, shed.x, gy + bodyH / 2, shed.z, { c: 0.25 });
    if (shed.saw) {
      for (const j of [-1, 0, 1]) {
        addRoofPrism(stone, shed.x + j * (shed.w / 3), gy + bodyH + 0.65, shed.z, 2.3, shed.d, 3, COLOR.ironDark);
      }
    } else {
      addRoofPrism(stone, shed.x, gy + bodyH, shed.z, 3.2, shed.d + 0.4, 4, COLOR.soot);
    }
  }
}

function addYardWagons(metal: Build, zHi: number, zLo: number): void {
  for (let i = 0; i < YARD_WAGON_GAPS.length; i++) {
    const zMid = YARD_WAGON_GAPS[i];
    const x = YARD_WAGON_X[i];
    for (const dz of [-3.9, 3.9]) {
      const z = zMid + dz;
      if (z < zLo || z >= zHi) continue;
      const gy = groundY(x, z);
      metal.box(3, 2.2, 6.6, i % 2 ? COLOR.soot : COLOR.ironDark, x, gy + 1.85, z, { taper: [0.9, 1], c: 0.1 });
    }
  }
}

function addYardCoal(stone: Build, zHi: number, zLo: number): void {
  for (const [x, z] of YARD_COAL) {
    if (z < zLo || z >= zHi) continue;
    stone.cyl(0.25, 2.1, 1.3, COLOR.soot, x, groundY(x, z) + 0.62, z, { seg: 6, c: 0.04 });
  }
}

function addCrane(metal: Build, zHi: number, zLo: number): void {
  const x = 37.5;
  const z = -2500;
  if (z < zLo || z >= zHi) return;
  const gy = groundY(x, z);
  metal
    .box(3.2, 1, 3.2, COLOR.ironDark, x, gy + 0.5, z, { c: 0.06 })
    .cyl(0.75, 1.15, 15.8, COLOR.gunmetal, x, gy + 8.7, z, { seg: 6 })
    .box(2.4, 1.8, 2.4, COLOR.dark, x, gy + 17.3, z, { c: 0.08 })
    .box(17, 0.55, 0.7, COLOR.ironDark, x - 4.5, gy + 17.8, z, { c: 0.04 })
    .box(2.6, 1.2, 1.5, COLOR.soot, x + 4.6, gy + 17.2, z, { c: 0.05 })
    .pipe([x - 13, gy + 17.6, z], [x - 13, gy + 9, z], 0.06, COLOR.soot, 4)
    .ball(0.35, COLOR.dark, x - 13, gy + 8.8, z, { det: 0, c: 0.04 });
}

function addTownHouses(stone: Build, random: () => number, zHi: number, zLo: number): void {
  for (let i = 0; i < TOWN_HOUSES.length; i++) {
    const house = TOWN_HOUSES[i];
    if (house.z < zLo || house.z >= zHi) continue;
    const gy = groundY(house.x, house.z);
    const bodyH = house.h - 3.5;
    const wall = i % 2 ? COLOR.soot : COLOR.ironDark;
    stone.box(house.w, bodyH, house.d, wall, house.x, gy + bodyH / 2, house.z, { c: 0.18 });
    addRoofPrism(stone, house.x, gy + bodyH, house.z, 3.5, house.d + 0.5, 4, COLOR.dark);
    if (i % 10 === 0) {
      const lit = random() < 0.6 ? COLOR.candle : COLOR.warmLight;
      stone.box(0.9, 1.2, 0.12, lit, house.x, gy + bodyH * 0.55, house.z + house.d / 2 + 0.05, {
        glow: 1.1,
        c: 0.01,
      });
    }
  }
}

function addTownChimneys(stone: Build, zHi: number, zLo: number): void {
  for (const [x, z, h] of TOWN_CHIMNEYS) {
    if (z < zLo || z >= zHi) continue;
    stone.cyl(0.85, 1.35, h, COLOR.ironDark, x, groundY(x, z) + h / 2, z, { seg: 6 });
  }
}

function addFarFactories(stone: Build, zHi: number, zLo: number): void {
  for (const factory of FAR_FACTORIES) {
    if (factory.z < zLo || factory.z >= zHi) continue;
    const gy = groundY(factory.x, factory.z);
    const bodyH = factory.h - 3.2;
    stone.box(factory.w, bodyH, factory.d, COLOR.soot, factory.x, gy + bodyH / 2, factory.z, { c: 0.2 });
    addRoofPrism(stone, factory.x, gy + bodyH, factory.z, 3.2, factory.d + 0.4, 4, COLOR.ironDark);
  }
}

function addPolesAndWires(metal: Build, zHi: number, zLo: number): void {
  for (const z of POLE_Z) {
    if (z < zLo || z >= zHi) continue;
    const gy = groundY(POLE_X, z);
    metal
      .cyl(0.11, 0.17, 7, COLOR.wood, POLE_X, gy + 3.5, z, { seg: 6 })
      .box(2.6, 0.14, 0.14, COLOR.dark, POLE_X, gy + 6.55, z, { c: 0.02 });
  }
  for (let i = 0; i < POLE_Z.length - 1; i++) {
    const z0 = POLE_Z[i];
    const z1 = POLE_Z[i + 1];
    const mid = (z0 + z1) / 2;
    if (mid < zLo || mid >= zHi) continue;
    for (const off of [-1, 0, 1]) {
      const x = POLE_X + off;
      const y0 = groundY(x, z0) + 6.55;
      const y1 = groundY(x, z1) + 6.55;
      const yMid = (y0 + y1) / 2 - 0.45;
      metal
        .pipe([x, y0, z0], [x, yMid, mid], 0.035, COLOR.soot, 4)
        .pipe([x, yMid, mid], [x, y1, z1], 0.035, COLOR.soot, 4);
    }
  }
}

function addSleeperBundles(stone: Build, zHi: number, zLo: number): void {
  for (const [x, z] of SLEEPER_BUNDLES) {
    if (z < zLo || z >= zHi) continue;
    const gy = groundY(x, z);
    for (let j = 0; j < 3; j++) {
      stone.box(2.6, 0.14, 0.32, COLOR.wood, x, gy + 0.09 + j * 0.15, z + (j - 1) * 0.04, {
        ry: (j - 1) * 0.03,
        c: 0.02,
      });
    }
  }
}

function addSwitches(metal: Build, zHi: number, zLo: number): void {
  for (const z of SWITCH_Z) {
    if (z < zLo || z >= zHi) continue;
    const x = 28.2;
    const gy = groundY(x, z);
    metal
      .box(0.65, 0.42, 0.9, COLOR.ironDark, x, gy + 0.21, z, { c: 0.03 })
      .cyl(0.05, 0.07, 1.1, COLOR.dark, x, gy + 0.75, z, { rz: 0.45, seg: 4 })
      .pipe([x - 0.3, gy + 0.12, z], [x - 1.4, gy + 0.1, z + 0.25], 0.035, COLOR.soot, 4);
  }
}

function addNearSigns(metal: Build, zHi: number, zLo: number): void {
  for (const [x, z, ry] of NEAR_SIGNS) {
    if (z < zLo || z >= zHi) continue;
    const gy = groundY(x, z);
    metal
      .cyl(0.06, 0.08, 2.6, COLOR.ironDark, x, gy + 1.3, z, { seg: 4 })
      .box(0.85, 0.7, 0.1, COLOR.grey, x, gy + 2.55, z, { ry, c: 0.03 });
  }
}

function addDrums(metal: Build, zHi: number, zLo: number): void {
  const colors = [COLOR.rust, COLOR.gunmetal, COLOR.dark, COLOR.oliveDark];
  for (let i = 0; i < NEAR_DRUMS.length; i++) {
    const [x, z] = NEAR_DRUMS[i];
    if (z < zLo || z >= zHi) continue;
    metal.cyl(0.27, 0.3, 0.88, colors[i % colors.length], x, groundY(x, z) + 0.44, z, { seg: 6, c: 0.03 });
  }
}

function addTrack(b: Build, x: number, zHi: number, zLo: number): void {
  const depth = zHi - zLo;
  const zMid = (zHi + zLo) / 2;
  const gy = groundY(x, zMid);
  for (let z = zHi - 0.5; z > zLo; z -= 1) {
    b.box(2.7, 0.09, 0.26, COLOR.ironDark, x, gy + 0.01, z, { c: 0.03 });
  }
  for (const side of [-1, 1]) {
    b.box(0.12, 0.1, depth + 0.02, COLOR.steel, x + side * 0.72, gy + 0.07, zMid, { c: 0.02 });
  }
}

function addGroove(b: Build, zHi: number, zLo: number): void {
  const depth = zHi - zLo;
  const pieces = Math.round(depth / 5);
  for (let i = 0; i < pieces; i++) {
    const z = zHi - (i + 0.5) * 5;
    const gy = groundY(0, z);
    for (const s of [-1, 1]) {
      b.box(0.12, 0.04, 4.7, COLOR.soot, s * 0.72, gy + 0.022, z, { c: 0.01 });
    }
  }
}

function addFreightCar(b: Build, x: number, z: number): void {
  const gy = groundY(x, z);
  b.box(2.8, 0.35, 9.6, COLOR.dark, x, gy + 0.95, z, { c: 0.05 })
    .box(3, 2, 9, COLOR.soot, x, gy + 2.05, z, { c: 0.15 })
    .box(3.1, 0.35, 9.2, COLOR.ironDark, x, gy + 3.2, z, { taper: [0.86, 1], c: 0.08 })
    .box(2.6, 0.5, 1.2, COLOR.dark, x, gy + 0.65, z - 2.8, { c: 0.03 })
    .box(2.6, 0.5, 1.2, COLOR.dark, x, gy + 0.65, z + 2.8, { c: 0.03 });
}

function addPlatform(b: Build, zHi: number, zLo: number): void {
  const depth = zHi - zLo;
  const zMid = (zHi + zLo) / 2;
  const gy = groundY(PLATFORM_X, zMid);
  b.box(7, 1.2, depth + 0.04, COLOR.gunmetal, PLATFORM_X, gy + 0.32, zMid, { c: 0.25 })
    .box(7.06, 0.08, depth + 0.04, COLOR.grey, PLATFORM_X, gy + 0.96, zMid, { c: 0.1 })
    .box(0.34, 0.03, depth + 0.02, COLOR.sandbagDark, -15.25, gy + 0.985, zMid, { c: 0.02 });
}

function addCanopy(b: Build, zHi: number, zLo: number): void {
  const depth = zHi - zLo;
  const zMid = (zHi + zLo) / 2;
  const top = groundY(PLATFORM_X, zMid) + 1;
  const roofY = top + 4;
  b.box(7.2, 0.3, depth + 0.04, COLOR.ironDark, -18.65, roofY, zMid, { taper: [0.9, 1], c: 0.2 }).box(
    0.24,
    0.22,
    depth + 0.04,
    COLOR.dark,
    -16.5,
    roofY - 0.26,
    zMid,
    { c: 0.05 },
  );
  for (const z of COLUMN_Z) {
    if (z < zLo || z >= zHi) continue;
    const h = roofY - 0.15 - top;
    b.box(0.26, h, 0.26, COLOR.gunmetal, -16.5, top + h / 2, z, { c: 0.06 }).box(
      6.9,
      0.18,
      0.22,
      COLOR.dark,
      -18.6,
      roofY - 0.27,
      z,
      { c: 0.04 },
    );
  }
  for (const z of LAMP_Z) {
    if (z < zLo || z >= zHi) continue;
    b.cyl(0.05, 0.05, 0.36, COLOR.dark, -18.6, roofY - 0.33, z, { seg: 4 })
      .box(0.55, 0.12, 0.55, COLOR.ironDark, -18.6, roofY - 0.54, z, { c: 0.04 })
      .box(0.42, 0.22, 0.42, COLOR.warmLight, -18.6, roofY - 0.71, z, { glow: 1.4, c: 0.02 });
  }
}

function addWindow(b: Build, z: number, gy: number): void {
  const lit = WINDOW_Z.indexOf(z) % 3 === 0;
  b.box(0.14, 2.3, 1.5, lit ? COLOR.candle : COLOR.dark, -22.15, gy + 6.4, z, {
    glow: lit ? 0.9 : 0,
    c: 0.03,
  })
    .box(0.34, 0.18, 1.8, COLOR.soot, -22.06, gy + 5.2, z, { c: 0.03 })
    .box(0.32, 0.18, 1.8, COLOR.soot, -22.07, gy + 7.62, z, { c: 0.03 });
}

function addClockAndDoor(b: Build, gy: number): void {
  const z = -2472;
  b.box(0.16, 3.0, 2.4, COLOR.soot, -22.12, gy + 2.5, z, { c: 0.04 })
    .box(0.34, 0.22, 2.8, COLOR.dark, -22.04, gy + 4.08, z, { c: 0.04 })
    .cyl(1.5, 1.5, 0.18, COLOR.dark, -22.1, gy + 6.9, z, { rz: Math.PI / 2, seg: 16 })
    .cyl(1.34, 1.34, 0.16, COLOR.steel, -22.0, gy + 6.9, z, { rz: Math.PI / 2, seg: 16 })
    .box(0.07, 0.95, 0.1, COLOR.soot, -21.88, gy + 7.28, z, { c: 0.01 })
    .box(0.07, 0.1, 0.65, COLOR.soot, -21.88, gy + 6.9, z + 0.27, { c: 0.01 })
    .cyl(0.12, 0.12, 0.12, COLOR.ironDark, -21.88, gy + 6.9, z, { rz: Math.PI / 2, seg: 6 });
}

function addStationBuilding(b: Build, zHi: number, zLo: number): void {
  const hi = Math.min(zHi, -2420);
  const lo = Math.max(zLo, -2520);
  if (hi <= lo) return;
  const mid = (hi + lo) / 2;
  const len = hi - lo;
  const gy = groundY(BUILDING_X, mid);
  b.box(1.6, 8.4, len, COLOR.gunmetal, BUILDING_X, gy + 4.2, mid, { c: 0.35 })
    .box(2.0, 0.6, len + 0.02, COLOR.soot, BUILDING_X, gy + 8.7, mid, { c: 0.18 })
    .box(1.9, 0.9, len + 0.02, COLOR.dark, BUILDING_X + 0.05, gy + 0.45, mid, { c: 0.12 });
  for (const z of WINDOW_Z) {
    if (z >= lo && z < hi) addWindow(b, z, gy);
  }
  if (-2472 >= lo && -2472 < hi) addClockAndDoor(b, gy);
}

function addSignal(b: Build, x: number, z: number): void {
  const gy = groundY(x, z);
  b.cyl(0.28, 0.36, 0.5, COLOR.dark, x, gy + 0.25, z, { seg: 8 })
    .cyl(0.09, 0.14, 4.8, COLOR.ironDark, x, gy + 2.6, z, { seg: 6 })
    .box(0.55, 1.35, 0.35, COLOR.dark, x, gy + 4.9, z, { c: 0.08 })
    .box(0.7, 0.15, 0.55, COLOR.soot, x, gy + 5.6, z, { c: 0.03 })
    .box(0.26, 0.32, 0.08, COLOR.red, x, gy + 5.0, z + 0.21, { glow: 3.2, c: 0.01 });
}

function addWaterTower(b: Build, x: number, z: number): void {
  const gy = groundY(x, z);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(0.32, 7.8, 0.32, COLOR.ironDark, x + sx * 1.9, gy + 3.9, z + sz * 1.9, { c: 0.08 });
    }
  }
  b.box(4.2, 0.18, 0.18, COLOR.dark, x, gy + 3.9, z - 1.9, { c: 0.04 })
    .box(4.2, 0.18, 0.18, COLOR.dark, x, gy + 3.9, z + 1.9, { c: 0.04 })
    .box(0.18, 0.18, 4.2, COLOR.dark, x - 1.9, gy + 3.9, z, { c: 0.04 })
    .box(0.18, 0.18, 4.2, COLOR.dark, x + 1.9, gy + 3.9, z, { c: 0.04 })
    .box(4.6, 0.22, 4.6, COLOR.dark, x, gy + 7.9, z, { c: 0.08 })
    .cyl(2.8, 3.0, 3.6, COLOR.greyDark, x, gy + 9.8, z, { seg: 14 })
    .cyl(3.04, 3.04, 0.18, COLOR.ironDark, x, gy + 8.5, z, { seg: 14 })
    .cyl(3.02, 3.02, 0.18, COLOR.ironDark, x, gy + 10.9, z, { seg: 14 })
    .cyl(0.2, 3.3, 1.5, COLOR.soot, x, gy + 12.35, z, { seg: 14 })
    .cyl(0.08, 0.12, 0.8, COLOR.dark, x, gy + 13.45, z, { seg: 6 });
}

function addCoalHeap(b: Build, random: () => number, x: number, z: number): void {
  const gy = groundY(x, z);
  b.cyl(0.25, 1.45, 1.35, COLOR.soot, x, gy + 0.56, z, { seg: 8, c: 0.04 });
  for (let i = 0; i < 5; i++) {
    const a = random() * Math.PI * 2;
    const r = 0.35 + random() * 0.65;
    const size = 0.28 + random() * 0.17;
    b.ball(size, COLOR.soot, x + Math.cos(a) * r, gy + size * 0.45, z + Math.sin(a) * r, {
      det: 0,
      c: 0.05,
    });
  }
}

function addCrate(b: Build, random: () => number, x: number, z: number, baseY: number, lift: number): void {
  const w = 0.9 + random() * 0.35;
  const h = 0.75 + random() * 0.3;
  const d = 0.9 + random() * 0.35;
  const ry = (random() - 0.5) * 0.35;
  b.box(w, h, d, COLOR.wood, x, baseY + lift + h / 2, z, { ry, c: 0.06 }).box(
    w * 0.92,
    0.08,
    d * 0.08,
    COLOR.ironDark,
    x,
    baseY + lift + h - 0.03,
    z,
    { ry, c: 0.02 },
  );
}

function addCrates(b: Build, random: () => number, zHi: number, zLo: number, baseY: number): void {
  const clusters: [number, number, number][] = [
    [-2434, -21.2, 3],
    [-2506, -21.1, 2],
    [-2560, -21.2, 2],
  ];
  for (const [z, x, count] of clusters) {
    if (z < zLo || z >= zHi) continue;
    for (let i = 0; i < count; i++) {
      const ox = i === 0 ? -0.55 : i === 1 ? 0.55 : 0;
      const oz = i === 0 ? 0.1 : i === 1 ? -0.1 : 0.02;
      addCrate(b, random, x + ox, z + oz, baseY, i === 2 ? 0.82 : 0);
    }
  }
}

function addLampPosts(b: Build, zHi: number, zLo: number): void {
  for (const z of POST_Z) {
    if (z < zLo || z >= zHi) continue;
    const x = 22.7;
    const gy = groundY(x, z);
    b.cyl(0.18, 0.24, 0.45, COLOR.ironDark, x, gy + 0.22, z, { seg: 6 })
      .cyl(0.07, 0.11, 4.1, COLOR.dark, x, gy + 2.45, z, { seg: 6 })
      .box(0.9, 0.1, 0.1, COLOR.dark, x - 0.35, gy + 4.45, z, { c: 0.02 })
      .box(0.5, 0.16, 0.5, COLOR.ironDark, x - 0.72, gy + 4.35, z, { c: 0.04 })
      .box(0.38, 0.28, 0.38, COLOR.warmLight, x - 0.72, gy + 4.16, z, { glow: 1.6, c: 0.02 });
  }
}

function addGarage(stone: Build, metal: Build): void {
  const z = -2588;
  const gy = groundY(8, z);
  stone
    .box(12, 12.5, 2.4, COLOR.gunmetal, -9, gy + 6.25, z, { c: 0.35 })
    .box(12, 12.5, 2.4, COLOR.gunmetal, 25, gy + 6.25, z, { c: 0.35 })
    .box(22, 3.3, 2.4, COLOR.gunmetal, 8, gy + 10.85, z, { c: 0.35 })
    .box(48, 0.7, 3, COLOR.soot, 8, gy + 12.85, z, { c: 0.18 })
    .box(22, 9.2, 0.6, COLOR.ventCold, 8, gy + 4.6, z - 1.1, { c: 0.02 });
  metal
    .box(0.55, 9.4, 0.6, COLOR.ironDark, -3.2, gy + 4.7, z + 1.1, { c: 0.05 })
    .box(0.55, 9.4, 0.6, COLOR.ironDark, 19.2, gy + 4.7, z + 1.1, { c: 0.05 })
    .box(22.9, 0.5, 0.6, COLOR.ironDark, 8, gy + 9.2, z + 1.1, { c: 0.05 });
}

export function makeStation(scene: THREE.Scene, mats: WorldMaterials): void {
  const rng = createRng(73);
  const random = (): number => rng.next();
  const extraRng = createRng(137);
  const extraRandom = (): number => extraRng.next();
  const count = Math.round((Z_START - Z_END) / SECTION);
  for (let i = 0; i < count; i++) {
    const zHi = Z_START - i * SECTION;
    const zLo = zHi - SECTION;
    const zMid = (zHi + zLo) / 2;
    const metal = new Build();
    const stone = new Build();
    for (const x of TRACKS) addTrack(metal, x, zHi, zLo);
    addGroove(stone, zHi, zLo);
    addPlatform(stone, zHi, zLo);
    addCanopy(metal, zHi, zLo);
    addStationBuilding(stone, zHi, zLo);
    for (const [x, z] of FREIGHT) {
      if (z >= zLo && z < zHi) addFreightCar(metal, x, z);
    }
    if (SIGNAL_Z >= zLo && SIGNAL_Z < zHi) addSignal(metal, 22.7, SIGNAL_Z);
    if (TOWER_Z >= zLo && TOWER_Z < zHi) addWaterTower(metal, 38, TOWER_Z);
    if (COAL_Z >= zLo && COAL_Z < zHi) addCoalHeap(stone, random, 23, COAL_Z);
    addCrates(stone, random, zHi, zLo, groundY(PLATFORM_X, zMid) + 1);
    addLampPosts(metal, zHi, zLo);
    addYardSheds(stone, zHi, zLo);
    addYardWagons(metal, zHi, zLo);
    addYardCoal(stone, zHi, zLo);
    addCrane(metal, zHi, zLo);
    addTownHouses(stone, extraRandom, zHi, zLo);
    addTownChimneys(stone, zHi, zLo);
    addPolesAndWires(metal, zHi, zLo);
    addSleeperBundles(stone, zHi, zLo);
    addSwitches(metal, zHi, zLo);
    addNearSigns(metal, zHi, zLo);
    addDrums(metal, zHi, zLo);
    if (i === count - 1) addGarage(stone, metal);
    put(scene, metal.mesh(mats.steelMat, mats.glow), 0, 0, 0);
    put(scene, stone.mesh(mats.conc, mats.glow), 0, 0, 0);
  }
  for (const zHi of [Z_END, Z_END - SECTION]) {
    const zLo = zHi - SECTION;
    const metal = new Build();
    const stone = new Build();
    addYardSheds(stone, zHi, zLo);
    addYardWagons(metal, zHi, zLo);
    addYardCoal(stone, zHi, zLo);
    addCrane(metal, zHi, zLo);
    addTownHouses(stone, extraRandom, zHi, zLo);
    addTownChimneys(stone, zHi, zLo);
    addFarFactories(stone, zHi, zLo);
    addPolesAndWires(metal, zHi, zLo);
    addSleeperBundles(stone, zHi, zLo);
    addSwitches(metal, zHi, zLo);
    addNearSigns(metal, zHi, zLo);
    addDrums(metal, zHi, zLo);
    put(scene, metal.mesh(mats.steelMat, mats.glow), 0, 0, 0);
    put(scene, stone.mesh(mats.conc, mats.glow), 0, 0, 0);
  }
}
