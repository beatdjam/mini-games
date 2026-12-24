// The convoy's lorry: a canvas-covered military truck. Metres; the wheels stand on y = 0, the front is -z.
import type * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build } from '../geo.ts';

const CANVAS = '#565a46';
const GLASS = '#18262c';
const RUST = '#6b4832';
const WHEEL_R = 0.51;
const WHEEL_SEG = 10;
const WHEEL_Y = WHEEL_R * Math.cos(Math.PI / WHEEL_SEG);

function addWheel(b: Build, side: number, z: number): void {
  b.cyl(WHEEL_R, WHEEL_R, 0.34, COLOR.dark, side * 1.0, WHEEL_Y, z, { rz: Math.PI / 2, seg: WHEEL_SEG }).cyl(
    0.22,
    0.22,
    0.36,
    COLOR.oliveDark,
    side * 1.0,
    WHEEL_Y,
    z,
    { rz: Math.PI / 2, seg: 6 },
  );
}

function addCab(b: Build): void {
  b.box(1.95, 0.62, 1.1, COLOR.olive, 0, 1.06, -2.5, { c: 0.1 })
    .box(1.7, 0.48, 0.1, COLOR.oliveDark, 0, 1.03, -3.05, { c: 0.04 })
    .box(2.3, 0.2, 0.18, COLOR.dark, 0, 0.56, -3.12, { c: 0.04 })
    .box(2.05, 1.1, 1.65, COLOR.olive, 0, 1.45, -1.15, { c: 0.12 })
    .box(2.1, 0.12, 1.75, COLOR.oliveDark, 0, 2.04, -1.15, { c: 0.05 })
    .box(1.78, 0.55, 0.08, GLASS, 0, 1.73, -1.99, { rx: 0.14, c: 0.02 });
  for (let i = 0; i < 4; i++) {
    b.box(0.09, 0.4, 0.06, COLOR.dark, -0.54 + i * 0.36, 1.03, -3.11, { c: 0.01 });
  }
}

function addCabSide(b: Build, side: number): void {
  b.box(0.34, 0.14, 1.45, COLOR.oliveDark, side * 1.0, 1.08, -2.18, { c: 0.04 })
    .box(0.07, 0.52, 0.72, GLASS, side * 1.03, 1.72, -1.5, { c: 0.02 })
    .box(0.08, 0.85, 0.95, COLOR.oliveDark, side * 1.03, 1.2, -1.12, { c: 0.03 })
    .box(0.16, 0.04, 0.04, COLOR.dark, side * 1.07, 1.84, -1.85, { c: 0.01 })
    .box(0.05, 0.28, 0.16, COLOR.dark, side * 1.13, 1.82, -1.85, { c: 0.02 })
    .box(0.14, 0.5, 0.3, COLOR.dark, side * 1.03, 0.55, 2.88, { c: 0.03 })
    .cyl(0.13, 0.13, 0.14, COLOR.dark, side * 0.72, 1.21, -3.07, { rx: Math.PI / 2, seg: 6 })
    .cyl(0.09, 0.09, 0.05, COLOR.warmLight, side * 0.72, 1.21, -3.145, {
      rx: Math.PI / 2,
      seg: 6,
      glow: 1.4,
    });
}

function addBed(b: Build): void {
  b.box(1.9, 0.28, 5.7, COLOR.dark, 0, 0.72, 0, { c: 0.06 })
    .box(2.15, 0.18, 3.25, COLOR.oliveDark, 0, 1.01, 1.33, { c: 0.05 })
    .box(2.1, 0.85, 0.1, COLOR.olive, 0, 1.51, -0.25, { c: 0.04 })
    .box(2.1, 0.85, 0.1, COLOR.oliveDark, 0, 1.51, 2.95, { c: 0.04 });
  b.mirror(side => {
    b.box(0.1, 0.85, 3.25, COLOR.olive, side * 1.05, 1.51, 1.33, { c: 0.04 });
    b.box(0.12, 0.14, 3.27, COLOR.oliveDark, side * 1.05, 1.97, 1.33, { c: 0.03 });
  });
}

function addCanvas(b: Build): void {
  b.box(1.7, 0.12, 3.3, CANVAS, 0, 2.54, 1.33, { c: 0.05 })
    .box(2.1, 0.82, 0.09, CANVAS, 0, 2.13, -0.3, { c: 0.04 })
    .box(2.1, 0.55, 0.09, CANVAS, 0, 2.27, 2.96, { c: 0.04 });
  b.mirror(side => {
    b.box(0.62, 0.1, 3.3, CANVAS, side * 0.9, 2.235, 1.33, { rz: -side * 0.68, c: 0.04 });
    for (const z of [0.35, 1.33, 2.31]) {
      b.box(0.055, 0.6, 0.055, COLOR.dark, side * 0.9, 2.235, z, { rz: -side * 0.68, c: 0.02 });
    }
  });
}

function addRearDetails(b: Build): void {
  b.box(0.28, 0.18, 0.08, COLOR.dark, 0, 2.25, 3.02, { c: 0.03 })
    .box(0.18, 0.11, 0.06, COLOR.warmLight, 0, 2.25, 3.07, { glow: 2.4, c: 0.01 })
    .cyl(0.46, 0.46, 0.22, COLOR.dark, 0, 0.44, 2.4, { seg: 10 })
    .cyl(0.17, 0.17, 0.24, COLOR.oliveDark, 0, 0.44, 2.4, { seg: 6 })
    .cyl(0.28, 0.28, 1.0, RUST, -0.88, 0.64, -0.65, { rx: Math.PI / 2, seg: 8 });
}

export function lorry(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const b = new Build();
  addCab(b);
  addBed(b);
  addCanvas(b);
  addRearDetails(b);
  b.mirror(side => {
    addCabSide(b, side);
    addWheel(b, side, -2.2);
    addWheel(b, side, 1.32);
    addWheel(b, side, 2.25);
  });
  return b.mesh(mat, glow);
}
