// The great guns on both sides of the palace gate: squat stone towers with corner pillars, loopholes and cracks.
import type * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build } from '../geo.ts';
import { type GunModel, gunOn } from './gun.ts';

const BODY_HEIGHT = 9.2;
const TOWER_TOP = 9.8;
const TAPER = 0.86;
const FACE_HALF = 4;

// the half-width of the tapered tower at a height
function halfAt(y: number): number {
  return FACE_HALF * (1 + (TAPER - 1) * (y / BODY_HEIGHT));
}

function addTowerCore(b: Build): void {
  b.box(8, BODY_HEIGHT, 8, COLOR.stone, 0, BODY_HEIGHT / 2, 0, { taper: [TAPER, TAPER], c: 0.3 });
  b.box(9, 1.1, 9, COLOR.stoneDark, 0, 0.55, 0, { taper: [0.95, 0.95], c: 0.28 });
  b.box(7.85, 0.45, 7.85, COLOR.stoneDark, 0, 4.6, 0, { c: 0.16 });
  b.box(8.2, 0.55, 8.2, COLOR.stoneDark, 0, 8.35, 0, { c: 0.18 });
  b.box(7.4, 0.55, 7.4, COLOR.stoneLight, 0, 9.45, 0, { c: 0.16 });
}

function addCornerPillars(b: Build): void {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.box(1.32, 8.2, 1.32, COLOR.stone, sx * 3.38, 4.1, sz * 3.38, { taper: [0.86, 0.86], c: 0.2 });
}

function addBattlements(b: Build): void {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.box(1.45, 0.78, 1.45, COLOR.stone, sx * 3.0, TOWER_TOP - 0.39, sz * 3.0, { taper: [0.82, 0.82], c: 0.12 });
  for (const s of [-1, 1]) {
    for (const x of [-1.6, 0, 1.6]) b.box(1.35, 0.62, 0.5, COLOR.stoneLight, x, TOWER_TOP - 0.32, s * 3.3, { c: 0.1 });
    for (const z of [-1.6, 0, 1.6]) b.box(0.5, 0.62, 1.35, COLOR.stoneLight, s * 3.3, TOWER_TOP - 0.32, z, { c: 0.1 });
  }
}

function addLoopholes(b: Build): void {
  const y = 6.1;
  const face = halfAt(y) - 0.03;
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      b.box(0.6, 1.0, 0.22, COLOR.soot, t * 1.55, y, s * face, { c: 0.01 });
      b.box(0.22, 1.0, 0.6, COLOR.soot, s * face, y, t * 1.55, { c: 0.01 });
    }
  }
}

const FRONT_CRACKS: [number, number, number, number][] = [
  [-2.1, 2.6, 1.5, 0.5],
  [-1.6, 3.7, 0.9, -0.35],
];
const SIDE_CRACKS: [number, number, number, number][] = [
  [-1.3, 2.8, 1.3, 0.6],
  [1.4, 3.3, 0.9, -0.5],
];

function addCracks(b: Build): void {
  for (const [x, y, length, angle] of FRONT_CRACKS)
    b.box(0.12, length, 0.1, COLOR.soot, x, y, halfAt(y) + 0.02, { rz: angle, c: 0.01 });
  for (const s of [-1, 1])
    for (const [z, y, length, angle] of SIDE_CRACKS) {
      const thickness = 0.1;
      b.box(thickness, length, 0.12, COLOR.soot, s * (halfAt(y) + 0.02), y, z, { rx: angle, c: 0.01 });
    }
}

function addTowerBody(b: Build): void {
  addTowerCore(b);
  addCornerPillars(b);
  addBattlements(b);
  addLoopholes(b);
  addCracks(b);
}

// a gun on a stone tower beside the palace gate, the muzzle 11 m up
export function palaceGun(mat: THREE.Material, glow: THREE.Material): GunModel {
  const body = new Build();
  addTowerBody(body);
  return gunOn(body, 11, 6, mat, glow);
}
