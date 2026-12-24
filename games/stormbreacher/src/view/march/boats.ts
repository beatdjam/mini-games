// The enemy on the river: the gunboat and the machine-gun barge. Metres; y = 0 is the waterline.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build, type BuildGeometries } from '../geo.ts';
import { type GunModel, gunOn } from './gun.ts';

function addGunboatHull(b: Build): void {
  b.box(8, 3.6, 20, COLOR.greyDark, 0, 0.9, 3, { taper: [0.84, 1], c: 0.5 })
    .box(7.9, 0.7, 19.8, COLOR.dark, 0, -0.05, 3, { taper: [0.9, 1], c: 0.2 })
    .box(6.9, 0.24, 19.8, COLOR.grey, 0, 2.78, 3, { c: 0.15 })
    .box(5.8, 0.22, 2.2, COLOR.grey, 0, 2.62, -8.2, { c: 0.12 })
    .box(3.6, 0.22, 2.2, COLOR.grey, 0, 2.62, -10.2, { c: 0.12 })
    .box(1.8, 0.22, 2.0, COLOR.grey, 0, 2.62, -12.0, { c: 0.12 })
    .box(0.7, 3.4, 0.45, COLOR.dark, 0, 0.9, -12.8, { c: 0.1 });
  for (const s of [-1, 1]) {
    b.box(0.5, 3.4, 6.8, COLOR.greyDark, s * 2.15, 0.9, -9.9, { ry: s * 0.503, c: 0.25 });
  }
}

function addGunboatBridge(b: Build): void {
  b.box(5.2, 4, 4.4, COLOR.grey, 0, 4.85, -3.6, { taper: [0.82, 0.88], c: 0.35 })
    .box(3.8, 0.55, 0.12, COLOR.dark, 0, 6.15, -5.82, { c: 0.03 })
    .box(3.6, 1.5, 2.8, COLOR.greyDark, 0, 7.35, -3.9, { taper: [0.85, 0.9], c: 0.2 })
    .box(4, 0.25, 3.2, COLOR.grey, 0, 8.22, -3.9, { c: 0.1 })
    .cyl(0.85, 1.15, 4.6, COLOR.greyDark, 0, 5.15, 3.7, { seg: 14 })
    .cyl(0.95, 0.85, 0.7, COLOR.dark, 0, 7.8, 3.7, { seg: 14 })
    .cyl(0.66, 0.72, 0.35, COLOR.soot, 0, 8.32, 3.7, { seg: 12 })
    .box(3.8, 1.8, 3.6, COLOR.greyDark, 0, 3.75, 7.6, { taper: [0.88, 0.9], c: 0.2 })
    .box(4, 0.2, 3.8, COLOR.grey, 0, 4.75, 7.6, { c: 0.1 });
  b.mirror(s => b.box(0.12, 0.5, 1.8, COLOR.dark, s * 2.18, 6.2, -3.6, { c: 0.03 }));
}

function addGunboatGunMount(b: Build): void {
  b.cyl(1.7, 2, 4.75, COLOR.grey, 0, 5.2, 0, { seg: 12 })
    .cyl(2.45, 2.7, 1.95, COLOR.greyDark, 0, 8.525, 0, { seg: 16 })
    .cyl(2.75, 2.75, 0.25, COLOR.dark, 0, 7.62, 0, { seg: 16 })
    .box(1.4, 0.22, 1.4, COLOR.greyDark, 0, 2.85, -9.2, { c: 0.05 })
    .box(1.5, 0.22, 1.5, COLOR.greyDark, 0, 2.85, 10.2, { c: 0.05 });
}

function addGunboatRailings(b: Build): void {
  b.mirror(s => {
    b.box(0.06, 0.06, 19, COLOR.ironDark, s * 3.28, 3.55, 3, { c: 0.01 });
    for (let i = 0; i < 9; i++) {
      const z = -6.2 + i * 2.3;
      b.cyl(0.035, 0.045, 0.95, COLOR.ironDark, s * 3.28, 3.05, z, { seg: 4 });
    }
  });
  b.box(6.56, 0.06, 0.06, COLOR.ironDark, 0, 3.55, 12.8, { c: 0.01 });
  b.cyl(0.035, 0.045, 0.95, COLOR.ironDark, 0, 3.05, 12.8, { seg: 4 });
}

function addGunboatMastAndLights(b: Build): void {
  b.cyl(0.07, 0.13, 5.4, COLOR.dark, 0, 11.05, -4.3, { seg: 6 })
    .box(3, 0.09, 0.09, COLOR.dark, 0, 12.0, -4.3, { c: 0.02 })
    .box(0.16, 0.16, 0.16, COLOR.red, 0, 13.85, -4.3, { glow: 1.8, c: 0.01 });
  for (const s of [-1, 1]) {
    for (const z of [-4, -1, 2, 5, 8, 10.5]) {
      b.box(0.08, 0.34, 0.5, COLOR.candle, s * 3.55, 1.55, z, { glow: 1.4, c: 0.02 });
    }
    b.box(0.06, 0.22, 15, COLOR.red, s * 3.42, 2.35, 3, { c: 0.02 });
  }
}

// on the river; y = 0 is the waterline, the gun stands 11 m above it to clear the bridge
export function gunboat(mat: THREE.Material, glow: THREE.Material): GunModel {
  const hull = new Build();
  addGunboatHull(hull);
  addGunboatBridge(hull);
  addGunboatGunMount(hull);
  addGunboatRailings(hull);
  addGunboatMastAndLights(hull);
  return gunOn(hull, 11, 5.4, mat, glow);
}

function addBargeHull(b: Build): void {
  b.box(5, 1.7, 8.8, COLOR.greyDark, 0, 0.35, 1.1, { taper: [0.86, 1], c: 0.4 })
    .box(4.2, 0.22, 8.8, COLOR.grey, 0, 1.27, 1.1, { taper: [0.94, 1], c: 0.12 })
    .box(0.55, 1.6, 0.24, COLOR.dark, 0, 0.37, -5.38, { c: 0.06 })
    .box(2.6, 0.18, 1.7, COLOR.grey, 0, 1.27, -4.2, { c: 0.1 });
  for (const s of [-1, 1]) {
    b.box(0.35, 1.6, 2.8, COLOR.greyDark, s * 1.27, 0.37, -4.35, { ry: s * 0.733, c: 0.2 });
  }
}

function addBargeTower(b: Build): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(0.16, 3.45, 0.16, COLOR.dark, sx * 0.95, 3.075, -1.2 + sz * 0.95, { c: 0.03 });
    }
    b.box(0.09, 3.94, 0.09, COLOR.dark, sx * 0.95, 3.075, -1.2, { rx: 0.504, c: 0.03 });
    b.box(0.09, 3.94, 0.09, COLOR.dark, sx * 0.95, 3.075, -1.2, { rx: -0.504, c: 0.03 });
  }
  b.box(2.1, 0.12, 0.12, COLOR.dark, 0, 4.72, -2.15, { c: 0.03 })
    .box(2.1, 0.12, 0.12, COLOR.dark, 0, 4.72, -0.25, { c: 0.03 })
    .box(2.6, 0.2, 2.6, COLOR.greyDark, 0, 4.9, -1.2, { c: 0.12 });
}

function addBargeShieldAndGun(b: Build): void {
  b.box(2.8, 1, 0.12, COLOR.grey, 0, 5.55, -2.33, { c: 0.08 })
    .box(2.8, 0.18, 0.3, COLOR.greyDark, 0, 6.05, -2.31, { rx: 0.25, c: 0.04 })
    .box(1.8, 0.14, 0.04, COLOR.red, 0, 5.72, -2.4, { c: 0.01 })
    .box(0.18, 0.18, 2.3, COLOR.gunmetal, 0, 6.3, -1.55, { c: 0.02 })
    .cyl(0.15, 0.15, 0.8, COLOR.dark, 0, 6.3, -1.25, { rx: Math.PI / 2, seg: 8 })
    .cyl(0.11, 0.15, 0.28, COLOR.dark, 0, 6.3, -2.75, { rx: Math.PI / 2, seg: 6 })
    .box(0.34, 0.5, 0.45, COLOR.dark, 0, 5.75, -0.9, { c: 0.04 })
    .box(0.25, 0.55, 0.25, COLOR.ironDark, 0, 5.25, -0.9, { c: 0.03 })
    .box(0.55, 0.35, 0.35, COLOR.wood, 0.45, 5.175, -1.05, { ry: 0.15, c: 0.04 });
  for (const s of [-1, 1]) {
    b.box(0.12, 1, 1.8, COLOR.greyDark, s * 1.34, 5.55, -1.45, { c: 0.08 });
  }
}

function addBargeDeck(b: Build): void {
  b.box(2.2, 0.75, 1.7, COLOR.greyDark, 0, 1.75, 4.2, { taper: [0.88, 0.9], c: 0.15 })
    .cyl(0.12, 0.15, 0.9, COLOR.dark, 0.55, 2.5, 4.3, { seg: 6 })
    .box(1, 0.35, 1, COLOR.wood, -1.45, 1.555, -2.9, { ry: 0.1, c: 0.04 })
    .box(0.9, 0.5, 0.8, COLOR.soot, 1.35, 1.63, 0.4, { ry: 0.2, c: 0.05 })
    .cyl(0.32, 0.32, 0.9, COLOR.ironDark, 1.55, 1.83, 2.6, { seg: 8 });
}

// a gun barge; y = 0 is the waterline, the gunner's floor is 5 m up; the front is -z
export const barge = (): BuildGeometries => {
  const b = new Build();
  addBargeHull(b);
  addBargeTower(b);
  addBargeShieldAndGun(b);
  addBargeDeck(b);
  return b.geos();
};
