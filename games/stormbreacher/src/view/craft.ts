// A landing craft: a dark empty deck between ribbed sides, a wheelhouse at the stern and a separate ramp.
import { createRng, type Rng } from '@engine/core/index.ts';
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { Build } from './geo.ts';

const HULL = '#444e44';
const HULL_DARK = '#333b34';
const HULL_LIGHT = '#556054';
const DECK_TOP = 0.65;
const RIM_Y = 3.62;

export interface CraftModel {
  root: THREE.Group;
  ramp: THREE.Group;
}

function addDeck(b: Build): void {
  b.box(8.2, 0.5, 14.8, HULL_DARK, 0, DECK_TOP - 0.35, 0, { c: 0.08 });
  for (let i = 0; i < 8; i++) {
    const z = -6.475 + i * 1.85;
    b.box(8.1, 0.1, 1.83, i % 2 ? HULL_DARK : COLOR.oliveDark, 0, DECK_TOP - 0.05, z, { c: 0.02 });
  }
}

function addInnerRibs(b: Build, side: number): void {
  for (let i = 0; i < 8; i++) {
    const z = 6.4 - i * 1.85;
    b.box(0.18, 2.75, 0.3, HULL_DARK, side * 4.0, 2.05, z, { c: 0.03 });
  }
  b.pipe([side * 4.0, 3.24, -6.8], [side * 4.0, 3.24, 6.8], 0.055, COLOR.iron, 5);
  b.pipe([side * 4.0, 1.25, -6.8], [side * 4.0, 1.25, 6.8], 0.05, COLOR.rust, 5);
}

function addRustStreaks(b: Build, side: number, rng: Rng): void {
  for (let i = 0; i < 5; i++) {
    const y = 1.3 + rng.next() * 1.2;
    const z = -6.2 + rng.next() * 10.5;
    const h = 0.8 + rng.next() * 1.0;
    const d = 0.3 + rng.next() * 0.5;
    b.box(0.05, h, d, COLOR.rust, side * 3.96, y, z, { c: 0.01 });
  }
}

function addBollardsAndRopes(b: Build, side: number): void {
  for (const z of [6.6, -5.9]) {
    b.cyl(0.12, 0.15, 0.55, COLOR.ironDark, side * 4.15, 4.0, z, { seg: 6 });
    b.cyl(0.19, 0.19, 0.14, COLOR.ironDark, side * 4.15, 4.3, z, { seg: 6 });
  }
  b.pipe([side * 4.05, 4.12, 6.6], [side * 4.22, 3.55, 3.4], 0.045, COLOR.sandbag, 5);
  b.pipe([side * 4.22, 3.55, 3.4], [side * 4.02, 3.85, 0.4], 0.045, COLOR.sandbag, 5);
  for (const [y, r] of [
    [1.15, 0.42],
    [1.33, 0.34],
  ]) {
    b.cyl(r, r, 0.1, COLOR.sandbag, side * 3.96, y, -5.5, { rz: Math.PI / 2, seg: 8 });
  }
}

function addSide(b: Build, side: number, rng: Rng): void {
  b.box(0.3, 3.0, 14.2, HULL, side * 4.14, 2.05, 0.25, { rz: -side * 0.045, c: 0.05 });
  b.box(0.42, 0.34, 14.3, HULL_DARK, side * 4.17, RIM_Y, 0.25, { c: 0.05 });
  b.box(0.08, 0.5, 14.2, COLOR.red, side * 4.26, 1.05, 0.25, { rz: -side * 0.045, c: 0.02 });
  b.box(0.3, 3.0, 1.1, HULL, side * 4.28, 2.05, -7.05, {
    ry: -side * 0.18,
    rz: -side * 0.045,
    c: 0.05,
  });
  addInnerRibs(b, side);
  addRustStreaks(b, side, rng);
  addBollardsAndRopes(b, side);
}

function addStern(b: Build): void {
  b.box(8.4, 3.0, 0.35, HULL, 0, 2.05, 7.32, { c: 0.05 });
  b.box(8.4, 0.34, 0.45, HULL_DARK, 0, RIM_Y, 7.32, { c: 0.03 });
  b.box(5.4, 1.15, 1.7, HULL_DARK, 0, 1.35, 6.35, { c: 0.06 });
  for (const side of [1, -1]) {
    b.cyl(0.3, 0.36, 3.6, COLOR.ironDark, side * 2.9, 3.725, 6.7, { seg: 6 });
    b.cyl(0.4, 0.4, 0.22, COLOR.iron, side * 2.9, 5.635, 6.7, { seg: 6 });
    b.box(1.3, 0.9, 0.9, HULL_LIGHT, side * 3.15, 1.1, 5.6, { c: 0.05 });
  }
}

function addWheelhouse(b: Build): void {
  const x = 2.5;
  const z = 6.35;
  b.box(2.2, 2.4, 1.8, HULL_LIGHT, x, 1.85, z, { c: 0.08 });
  b.box(2.45, 0.2, 2.0, HULL_DARK, x, 3.15, z, { c: 0.05 });
  b.box(1.8, 0.6, 0.08, COLOR.ventCold, x, 2.3, 5.43, { c: 0.02 });
  for (const side of [1, -1]) {
    b.box(0.08, 0.6, 1.3, COLOR.ventCold, x + side * 1.12, 2.3, z, { c: 0.02 });
  }
  b.box(0.16, 0.14, 0.1, COLOR.warmLight, 3.15, 2.78, 5.42, { glow: 1.6, c: 0.01 });
  b.cyl(0.28, 0.32, 0.5, COLOR.ironDark, 3.1, 3.48, 6.2, { rx: -1.32, seg: 6 });
  b.cyl(0.2, 0.2, 0.08, COLOR.ventCold, 3.1, 3.48, 5.96, { rx: -1.32, seg: 6 });
  b.pipe([1.7, 3.25, 7.0], [1.5, 5.7, 7.15], 0.035, COLOR.iron, 5);
  b.pipe([1.55, 4.9, 7.1], [2.2, 5.05, 7.2], 0.025, COLOR.iron, 5);
}

function addRampDetails(b: Build, rng: Rng): void {
  b.box(7.45, 0.34, 0.42, HULL_DARK, 0, 3.4, 0, { c: 0.04 });
  b.box(7.45, 0.35, 0.48, HULL_DARK, 0, 0.175, 0.02, { c: 0.04 });
  for (let i = 0; i < 6; i++) {
    b.box(0.3, 3.1, 0.22, HULL_DARK, -3.05 + i * 1.22, 1.68, -0.22, { c: 0.03 });
  }
  for (let i = 0; i < 5; i++) {
    b.box(6.9, 0.16, 0.14, COLOR.ironDark, 0, 0.55 + i * 0.68, 0.2, { c: 0.02 });
  }
  b.box(7.32, 0.42, 0.08, COLOR.red, 0, 2.95, -0.18, { c: 0.01 });
  for (const x of [-2.7, 0, 2.7]) {
    b.cyl(0.17, 0.17, 1.2, COLOR.ironDark, x, 0, 0, { rz: Math.PI / 2, seg: 6 });
  }
  for (const side of [1, -1]) {
    b.pipe([side * 3.45, 3.3, 0.12], [side * 3.45, 1.4, 0.36], 0.04, COLOR.ironDark, 5);
    b.box(0.5, 0.5, 0.24, COLOR.iron, side * 3.45, 3.15, 0.22, { c: 0.03 });
    for (let i = 0; i < 3; i++) {
      const x = side * (0.8 + rng.next() * 2.4);
      const y = 0.9 + rng.next() * 1.8;
      const h = 0.7 + rng.next() * 0.9;
      b.box(0.05, h, 0.08, COLOR.rust, x, y, -0.17, { c: 0.01 });
    }
  }
}

function makeRamp(): THREE.Group {
  const ramp = new THREE.Group();
  ramp.position.set(0, 0.55, -7.4);
  return ramp;
}

function buildRamp(rng: Rng): Build {
  const b = new Build().box(7.3, 3.35, 0.26, HULL, 0, 1.675, 0, { c: 0.06 });
  addRampDetails(b, rng);
  return b;
}

export function craft(mat: THREE.Material, glow: THREE.Material): CraftModel {
  const rng = createRng(13);
  const build = new Build();
  addDeck(build);
  for (const side of [1, -1]) addSide(build, side, rng);
  addStern(build);
  addWheelhouse(build);
  const root = new THREE.Group();
  root.add(build.mesh(mat, glow));
  const ramp = makeRamp();
  ramp.add(buildRamp(createRng(17)).mesh(mat, glow));
  root.add(ramp);
  return { root, ramp };
}
