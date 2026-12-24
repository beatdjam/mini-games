// The armoured train's gun car: sloped plates, rivets, gun slits, bogies and couplers. Metres; wheels stand on y = 0.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build } from '../geo.ts';
import { type GunModel, gunOn } from './gun.ts';

const SIDE_TILT = 0.16;
const END_TILT = 0.34;

function addHull(car: Build): void {
  car
    .box(3.4, 0.35, 15.4, COLOR.dark, 0, 1.05, 0, { c: 0.08 })
    .box(3.6, 0.95, 15.2, COLOR.greyDark, 0, 1.6, 0, { c: 0.2 })
    .box(3.2, 1.75, 12.6, COLOR.grey, 0, 2.9, 0, { taper: [0.86, 0.92], c: 0.3 })
    .box(2.7, 0.22, 11.4, COLOR.greyDark, 0, 3.78, 0, { c: 0.12 })
    .box(1.1, 0.16, 1.2, COLOR.greyDark, 0, 3.96, 5.1, { c: 0.06 })
    .box(1.1, 0.16, 1.2, COLOR.greyDark, 0, 3.96, -5.1, { c: 0.06 });
  for (const s of [-1, 1]) {
    car
      .box(0.2, 2.2, 13.0, COLOR.grey, s * 1.72, 2.75, 0, { rz: s * SIDE_TILT, c: 0.25 })
      .box(3.5, 1.85, 0.22, COLOR.grey, 0, 2.72, s * 7.35, { rx: -s * END_TILT, c: 0.25 })
      .box(3.4, 0.8, 0.3, COLOR.greyDark, 0, 1.65, s * 7.35, { c: 0.15 });
  }
}

function addRivets(car: Build): void {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      car.cyl(0.06, 0.06, 0.08, COLOR.steel, s * 1.94, 2.05, -6 + i * 1.5, { rz: Math.PI / 2, seg: 4 });
    }
    for (let i = 0; i < 7; i++) {
      car.cyl(0.055, 0.055, 0.08, COLOR.steel, s * 1.73, 3.4, -6.3 + i * 2.1, { rz: Math.PI / 2, seg: 4 });
    }
    for (let i = 0; i < 5; i++) {
      car.cyl(0.055, 0.055, 0.08, COLOR.steel, -1.2 + i * 0.6, 2.95, s * 7.38, { rx: Math.PI / 2, seg: 4 });
    }
  }
}

function addEmbrasures(car: Build): void {
  for (const s of [-1, 1]) {
    for (const z of [-2.9, 2.9]) {
      car.box(0.06, 0.11, 2.0, COLOR.red, s * 1.78, 3.05, z, { glow: 3, c: 0.01 });
    }
    car.box(1.6, 0.1, 0.06, COLOR.red, 0, 3.05, s * 7.38, { rx: -s * END_TILT, glow: 3, c: 0.01 });
  }
}

function addBogies(car: Build): void {
  car.mirror(s => {
    for (const z of [-5.6, -4, 4, 5.6]) {
      car.cyl(0.55, 0.55, 0.3, COLOR.dark, s * 1.7, 0.55, z, { rz: Math.PI / 2, seg: 10 });
    }
    for (const z of [-4.8, 4.8]) {
      car
        .box(0.18, 0.38, 3.2, COLOR.greyDark, s * 1.88, 0.95, z, { c: 0.08 })
        .box(0.16, 0.28, 0.7, COLOR.dark, s * 1.88, 0.72, z, { c: 0.04 });
    }
  });
  for (const z of [-4.8, 4.8]) car.box(1.8, 0.24, 0.5, COLOR.dark, 0, 0.72, z, { c: 0.05 });
}

function addCouplers(car: Build): void {
  for (const s of [-1, 1]) {
    car
      .box(3.6, 0.4, 0.26, COLOR.greyDark, 0, 1.18, s * 7.85, { c: 0.08 })
      .box(0.34, 0.26, 1.05, COLOR.dark, 0, 1.08, s * 8.5, { c: 0.05 })
      .box(0.52, 0.42, 0.5, COLOR.gunmetal, 0, 1.08, s * 8.85, { c: 0.08 })
      .cyl(0.09, 0.09, 0.6, COLOR.steel, 0, 1.08, s * 8.85, { seg: 6 });
  }
}

function addSteps(car: Build): void {
  for (let i = 0; i < 4; i++) {
    car.box(0.34, 0.12, 0.42, COLOR.dark, -1.84, 0.78 + i * 0.33, 6.55 - i * 0.34, { c: 0.03 });
  }
  car
    .box(0.06, 0.06, 1.5, COLOR.ironDark, -1.94, 1.95, 6.04, { rx: 0.77, c: 0.02 })
    .cyl(0.035, 0.035, 0.7, COLOR.ironDark, -1.94, 1.2, 6.45, { seg: 4 })
    .cyl(0.035, 0.035, 0.6, COLOR.ironDark, -1.94, 2.06, 5.63, { seg: 4 });
}

// a gun car of the armoured train; it runs along z, 16 m long, the muzzle 5 m up
export function trainCar(mat: THREE.Material, glow: THREE.Material): GunModel {
  const car = new Build();
  addHull(car);
  addRivets(car);
  addEmbrasures(car);
  addBogies(car);
  addCouplers(car);
  addSteps(car);
  return gunOn(car, 5, 5.4, mat, glow);
}
