// The enemy's machines and structures, built from parts.
import { createRng, type Rng } from '@engine/core/index.ts';
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { Build, type BuildGeometries } from './geo.ts';

const IRON_LIGHT = '#565d66'; // lighter iron on shoulder pads and helmet crowns
const RUST = '#6e4a33'; // rust on tanks, exhausts and patch plates
const FURNACE = '#ff5a30'; // glowing furnace slits
const CONCRETE = '#5f605a';
const CONCRETE_DARK = '#474843';
const CONCRETE_LIGHT = '#6c6d66';

export const parts = {
  // The empire's walking infantry: a hunched iron body, one red eye, armoured legs.
  gruntBody: (): BuildGeometries => {
    const body = new Build();
    const lean = -0.3;
    const c = Math.cos(lean);
    const s = Math.sin(lean);
    const tp = (x: number, y: number, z: number): [number, number, number] => [x, 1.18 + y * c - z * s, y * s + z * c];
    const hp = (x: number, y: number, z: number): [number, number, number] => tp(x, 1.0 + y, -0.22 + z);

    body
      .cyl(0.34, 0.42, 0.34, COLOR.greyDark, ...tp(0, 0.05, 0), { rx: lean, seg: 6 })
      .cyl(0.48, 0.58, 1.0, COLOR.grey, ...tp(0, 0.62, 0), { rx: lean, seg: 6 })
      .cyl(0.63, 0.63, 0.12, COLOR.red, ...tp(0, 0.3, 0), { rx: lean, seg: 6 })
      .box(0.78, 0.72, 0.14, COLOR.grey, ...tp(0, 0.72, -0.52), { rx: lean + 0.1 })
      .cyl(0.035, 0.035, 0.32, FURNACE, ...tp(0, 0.4, -0.58), {
        rz: Math.PI / 2,
        seg: 5,
        glow: 1.4,
      })
      .cyl(0.035, 0.035, 0.32, FURNACE, ...tp(0, 0.27, -0.58), {
        rz: Math.PI / 2,
        seg: 5,
        glow: 1.4,
      })
      .cyl(0.2, 0.24, 0.7, RUST, ...tp(-0.34, 0.72, 0.52), { rx: lean, seg: 6 })
      .cyl(0.13, 0.16, 0.4, COLOR.greyDark, ...tp(0.3, 0.98, 0.44), { rx: lean, seg: 5 })
      .cyl(0.17, 0.17, 0.1, COLOR.red, ...tp(0.3, 1.15, 0.44), { rx: lean, seg: 5 });
    for (const side of [-1, 1]) {
      body
        .cyl(0.16, 0.16, 0.3, COLOR.greyDark, ...tp(side * 0.58, 0.92, -0.02), {
          rz: Math.PI / 2,
          seg: 5,
        })
        .ball(0.25, IRON_LIGHT, ...tp(side * 0.66, 1.0, -0.02), { det: 0 });
    }

    body
      .ball(0.28, COLOR.grey, ...hp(0, 0.08, 0), { det: 1 })
      .box(0.52, 0.16, 0.4, COLOR.greyDark, ...hp(0, 0.26, 0.02), { rx: lean + 0.15 })
      .cyl(0.16, 0.19, 0.18, COLOR.greyDark, ...hp(0, 0.08, -0.26), {
        rx: lean + Math.PI / 2,
        seg: 6,
      })
      .ball(0.105, COLOR.enemyEye, ...hp(0, 0.08, -0.36), { glow: 6, det: 0 })
      .box(0.4, 0.2, 0.3, COLOR.greyDark, ...hp(0, -0.18, -0.08), { rx: lean })
      .cyl(0.025, 0.025, 0.14, COLOR.grey, ...hp(-0.07, -0.18, -0.24), { rx: lean, seg: 5 })
      .cyl(0.025, 0.025, 0.14, COLOR.grey, ...hp(0.07, -0.18, -0.24), { rx: lean, seg: 5 })
      .cyl(0.2, 0.2, 0.05, IRON_LIGHT, ...hp(0, 0.33, 0), { seg: 5 });

    // Right arm holds the machine gun; its muzzle stays at (0.6, 1.65, -1.5).
    body
      .cyl(0.14, 0.16, 0.44, COLOR.grey, 0.61, 1.88, -0.41, { rx: 0.6, rz: -0.05, seg: 5 })
      .ball(0.16, COLOR.greyDark, 0.6, 1.72, -0.52, { det: 0 })
      .box(0.24, 0.3, 0.82, COLOR.greyDark, 0.6, 1.65, -0.7)
      .cyl(0.075, 0.075, 0.46, COLOR.red, 0.6, 1.855, -0.64, { rx: Math.PI / 2, seg: 5 })
      .cyl(0.055, 0.055, 0.5, COLOR.dark, 0.6, 1.65, -1.15, { rx: Math.PI / 2, seg: 5 })
      .cyl(0.085, 0.085, 0.32, COLOR.greyDark, 0.6, 1.65, -1.22, { rx: Math.PI / 2, seg: 5 })
      .cyl(0.09, 0.07, 0.18, COLOR.dark, 0.6, 1.65, -1.41, { rx: Math.PI / 2, seg: 5 })
      .cyl(0.2, 0.2, 0.14, COLOR.grey, 0.8, 1.6, -0.64, { rz: Math.PI / 2, seg: 6 });

    // Left arm ends in three claw prongs.
    body
      .cyl(0.14, 0.16, 0.46, COLOR.grey, -0.63, 1.81, -0.35, { rx: 0.21, rz: -0.04, seg: 5 })
      .ball(0.16, COLOR.greyDark, -0.64, 1.58, -0.4, { det: 0 })
      .cyl(0.13, 0.15, 0.4, COLOR.greyDark, -0.65, 1.39, -0.43, { rx: 0.16, rz: -0.05, seg: 5 })
      .cyl(0.15, 0.18, 0.18, COLOR.grey, -0.66, 1.15, -0.46, { rx: 0.15, rz: -0.02, seg: 5 });
    for (const x of [-0.78, -0.66, -0.54]) {
      body.cyl(0.055, 0.012, 0.32, COLOR.grey, x, 0.97, -0.52, { rx: 0.45, seg: 5 });
    }
    return body.geos();
  },
  gruntLeg: (): BuildGeometries =>
    new Build()
      .cyl(0.17, 0.17, 0.3, COLOR.greyDark, 0, 0, 0, { rz: Math.PI / 2, seg: 5 })
      .cyl(0.15, 0.15, 0.54, COLOR.grey, 0, -0.3, -0.09, { rx: 0.35, seg: 6 })
      .cyl(0.18, 0.18, 0.13, COLOR.red, 0, -0.19, -0.05, { rx: 0.35, seg: 5 })
      .ball(0.17, COLOR.greyDark, 0, -0.57, -0.19, { det: 0 })
      .cyl(0.1, 0.1, 0.36, COLOR.grey, 0, -0.57, -0.19, { rz: Math.PI / 2, seg: 5 })
      .cyl(0.11, 0.11, 0.548, COLOR.grey, 0, -0.825, -0.06, { rx: -0.37, seg: 6 })
      .cyl(0.045, 0.045, 0.461, COLOR.steel, 0.13, -0.83, 0.005, { rx: -0.42, seg: 5 })
      .box(0.3, 0.46, 0.12, COLOR.greyDark, 0, -0.82, -0.11, { rx: -0.35 })
      .box(0.42, 0.18, 0.84, COLOR.greyDark, 0, -1.16, -0.08)
      .geos(),
  // A suicide runner: a low iron torso on four dog legs, with a red charge on its back.
  houndBody: (): BuildGeometries => {
    const body = new Build()
      .cyl(0.3, 0.3, 1.15, COLOR.grey, 0, 0.92, 0.12, { rx: Math.PI / 2, seg: 8 })
      .box(0.56, 0.16, 0.7, IRON_LIGHT, 0, 1.12, 0.12, { rx: 0.08 })
      .box(0.1, 0.36, 0.72, COLOR.grey, -0.3, 0.9, 0.05)
      .box(0.1, 0.36, 0.72, COLOR.grey, 0.3, 0.9, 0.05)
      .box(0.44, 0.4, 0.42, COLOR.greyDark, 0, 0.94, -0.5, { rx: -0.12 })
      .box(0.48, 0.12, 0.4, COLOR.grey, 0, 1.16, -0.47, { rx: 0.1 })
      .cyl(0.15, 0.18, 0.16, COLOR.dark, 0, 0.96, -0.72, { rx: -Math.PI / 2, seg: 6 })
      .ball(0.11, COLOR.enemyEye, 0, 0.96, -0.79, { glow: 6, det: 1 })
      .box(0.34, 0.16, 0.3, COLOR.grey, 0, 0.7, -0.59, { rx: -0.3 })
      .cyl(0.24, 0.24, 0.78, COLOR.red, 0, 1.26, 0.18, { rx: Math.PI / 2, seg: 10 })
      .cyl(0.255, 0.255, 0.1, COLOR.dark, 0, 1.26, -0.08, { rx: Math.PI / 2, seg: 6 })
      .cyl(0.255, 0.255, 0.1, COLOR.dark, 0, 1.26, 0.44, { rx: Math.PI / 2, seg: 6 })
      .cyl(0.1, 0.13, 0.16, IRON_LIGHT, 0, 1.26, -0.26, { rx: -Math.PI / 2, seg: 6 })
      .ball(0.055, COLOR.enemyEye, 0, 1.5, 0.18, { glow: 4, det: 0 })
      .cyl(0.025, 0.045, 0.36, COLOR.greyDark, 0, 1.05, 0.63, { rx: -1.05, seg: 5 })
      .box(0.09, 0.09, 0.09, COLOR.red, 0, 1.18, 0.78);
    for (const side of [-1, 1]) {
      body.cyl(0.05, 0.07, 0.3, IRON_LIGHT, side * 0.26, 1.12, -0.36, {
        rx: -0.9,
        rz: side * 0.5,
        seg: 5,
      });
    }
    return body.geos();
  },
  // One dog leg: hip at the origin and the foot sole at y = -0.82.
  houndLeg: (): BuildGeometries =>
    new Build()
      .cyl(0.11, 0.11, 0.16, COLOR.greyDark, 0, 0, 0, { rz: Math.PI / 2, seg: 6 })
      .cyl(0.1, 0.1, 0.461, COLOR.grey, 0, -0.238, -0.092, { rx: 0.412, seg: 5 })
      .cyl(0.1, 0.1, 0.18, IRON_LIGHT, 0, -0.475, -0.198, { rz: Math.PI / 2, seg: 5 })
      .cyl(0.07, 0.07, 0.325, COLOR.greyDark, 0, -0.62, -0.099, { rx: -0.464, seg: 5 })
      .box(0.14, 0.12, 0.44, COLOR.dark, 0, -0.76, -0.14)
      .geos(),
  // The empire's own shield: a riveted plate on wheels with a charge lashed behind it.
  // a painted board on a post
  target: () =>
    new Build()
      .box(0.2, 1.6, 0.2, COLOR.wood, 0, 0.8, 0.12)
      .box(1.7, 1.7, 0.12, '#cbbf9c', 0, 1.75, 0, { c: 0.02 })
      .cyl(0.68, 0.68, 0.06, '#b0402c', 0, 1.75, 0.07, { rx: Math.PI / 2, seg: 18 })
      .cyl(0.44, 0.44, 0.07, '#cbbf9c', 0, 1.75, 0.08, { rx: Math.PI / 2, seg: 16 })
      .cyl(0.2, 0.2, 0.08, '#ff5a30', 0, 1.75, 0.09, { rx: Math.PI / 2, seg: 12, glow: 1.6 })
      .geos(),
  ramBody: (): BuildGeometries => {
    const body = new Build();
    // Three riveted plates, red bands, three lit slits and a row of spikes.
    for (let i = 0; i < 3; i++) {
      body.box(1.44, 3.0, 0.28, i % 2 ? IRON_LIGHT : COLOR.grey, -1.44 + i * 1.44, 1.95, -0.72, { c: 0.04 });
    }
    body
      .cyl(0.22, 0.22, 4.5, COLOR.greyDark, 0, 3.33, -0.72, { rz: Math.PI / 2, seg: 4 })
      .cyl(0.24, 0.24, 4.5, COLOR.greyDark, 0, 0.62, -0.72, { rz: Math.PI / 2, seg: 4 })
      .cyl(0.09, 0.09, 4.4, COLOR.red, 0, 3.05, -0.87, { rz: Math.PI / 2, seg: 4 })
      .cyl(0.09, 0.09, 4.4, COLOR.red, 0, 1.18, -0.87, { rz: Math.PI / 2, seg: 4 })
      .box(4.4, 0.28, 0.08, COLOR.dark, 0, 2.75, -0.86)
      .box(3.4, 0.24, 1.7, COLOR.dark, 0, 0.72, 0.3, { c: 0.05 });
    for (const x of [-1.44, 0, 1.44]) {
      body
        .box(0.56, 0.1, 0.08, COLOR.enemyEye, x, 2.75, -0.89, { glow: 5 })
        .cyl(0.1, 0.1, 0.72, COLOR.greyDark, x, 2.92, -0.88, { rz: Math.PI / 2, rx: 0.2, seg: 4 });
    }
    for (let i = 0; i < 7; i++) {
      body.cyl(0.01, 0.06, 0.24, IRON_LIGHT, -2.0 + i * 0.667, 3.58, -0.7, { rx: -0.18, seg: 4 });
    }
    for (const y of [1.48, 2.55]) {
      for (const x of [-1.8, -0.6, 0.6, 1.8]) {
        body.cyl(0.045, 0.045, 0.06, IRON_LIGHT, x, y, -0.88, { rx: Math.PI / 2, seg: 4 });
      }
    }
    // Axle, back frame and the red charge bundle strapped behind the wall.
    body
      .cyl(0.07, 0.07, 3.6, COLOR.dark, 0, 0.55, 0.35, { rz: Math.PI / 2, seg: 6 })
      .box(1.15, 0.95, 0.14, RUST, 0, 1.35, -0.38)
      .cyl(0.13, 0.13, 1.25, COLOR.dark, 0, 1.05, -0.17, { rz: Math.PI / 2, seg: 4 })
      .cyl(0.13, 0.13, 1.25, COLOR.dark, 0, 1.65, -0.17, { rz: Math.PI / 2, seg: 4 })
      .cyl(0.07, 0.07, 0.2, IRON_LIGHT, 0, 1.88, -0.17, { seg: 6 });
    for (let i = 0; i < 4; i++) {
      body.cyl(0.13, 0.13, 0.82, COLOR.red, -0.42 + i * 0.28, 1.35, -0.17, { seg: 6 });
    }
    for (const y of [1.1, 2.15, 3.1]) {
      body.cyl(0.09, 0.09, 4.1, COLOR.greyDark, 0, y, -0.44, { rz: Math.PI / 2, seg: 4 });
    }
    body.mirror(side => {
      body
        .cyl(0.1, 0.1, 2.9, COLOR.greyDark, side * 1.8, 1.95, -0.5, { seg: 4 })
        .cyl(0.1, 0.1, 2.9, COLOR.greyDark, side * 0.6, 1.95, -0.5, { seg: 4 })
        .cyl(0.07, 0.07, 1.651, COLOR.greyDark, side * 1.75, 1.275, -0.045, { rx: 2.643, seg: 5 })
        .cyl(0.055, 0.055, 1.236, COLOR.greyDark, side * 1.1, 1.025, -0.045, { rx: 2.448, seg: 5 })
        .cyl(0.55, 0.55, 0.28, COLOR.dark, side * 1.75, 0.55, 0.35, { rz: Math.PI / 2, seg: 10 })
        .cyl(0.39, 0.39, 0.32, COLOR.greyDark, side * 1.75, 0.55, 0.35, { rz: Math.PI / 2, seg: 6 })
        .cyl(0.16, 0.16, 0.36, RUST, side * 1.75, 0.55, 0.35, { rz: Math.PI / 2, seg: 5 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        body.cyl(0.09, 0.09, 0.32, IRON_LIGHT, side * 1.75, 0.55 + Math.sin(a) * 0.44, 0.35 + Math.cos(a) * 0.44, {
          rz: Math.PI / 2,
          rx: a,
          seg: 4,
        });
      }
    });
    return body.geos();
  },
  tankHull: (): BuildGeometries => {
    const hull = new Build()
      .box(2.3, 0.95, 6.4, COLOR.grey, 0, 1.0, 0)
      .box(2.34, 0.7, 1.1, COLOR.steel, 0, 0.92, -3.35, { rx: -0.5 })
      .box(2.3, 0.55, 0.9, COLOR.greyDark, 0, 1.28, 3.3, { rx: 0.35 })
      .box(2.36, 0.14, 6.5, COLOR.greyDark, 0, 1.52, 0)
      .box(0.9, 0.1, 0.7, COLOR.steel, 0.55, 1.62, -2.35)
      .box(0.7, 0.1, 0.6, COLOR.steel, -0.6, 1.62, -2.4)
      .cyl(0.09, 0.09, 0.5, COLOR.dark, -0.62, 1.18, -3.55, { rx: Math.PI / 2, seg: 6 })
      .ball(0.16, COLOR.greyDark, -0.62, 1.18, -3.32, { det: 0 });
    hull.mirror(s => {
      hull
        .box(0.72, 1.06, 6.9, COLOR.dark, s * 1.42, 0.53, 0)
        .box(0.76, 0.5, 1.0, COLOR.dark, s * 1.42, 0.72, -3.55, { rx: -0.55 })
        .box(0.76, 0.5, 1.0, COLOR.dark, s * 1.42, 0.72, 3.55, { rx: 0.55 })
        .box(0.8, 0.1, 7.1, COLOR.greyDark, s * 1.44, 1.18, 0)
        .box(0.06, 0.62, 5.6, COLOR.grey, s * 1.82, 0.92, 0)
        .box(0.07, 0.14, 5.6, COLOR.red, s * 1.83, 0.68, 0)
        .box(0.6, 0.34, 1.3, RUST, s * 1.44, 1.4, 2.2)
        .box(0.62, 0.18, 1.8, COLOR.greyDark, s * 1.44, 1.32, -0.9)
        .box(0.3, 0.24, 0.18, COLOR.greyDark, s * 1.35, 1.32, -3.62)
        .cyl(0.09, 0.09, 0.06, COLOR.warmLight, s * 1.35, 1.32, -3.73, {
          rx: Math.PI / 2,
          seg: 6,
          glow: 3,
        })
        .cyl(0.09, 0.09, 1.115, RUST, s * 0.9, 1.375, 3.15, { rx: -1.435, seg: 6 })
        .cyl(0.13, 0.13, 0.34, COLOR.greyDark, s * 0.96, 1.28, 3.78, { rx: -1.42, seg: 6 })
        .cyl(0.36, 0.36, 0.18, RUST, s * 1.8, 0.78, -3.25, { rz: Math.PI / 2, seg: 10 })
        .cyl(0.34, 0.34, 0.18, RUST, s * 1.8, 0.74, 3.3, { rz: Math.PI / 2, seg: 10 });
      for (let i = 0; i < 6; i++) {
        const z = -2.6 + i * 1.04;
        hull
          .cyl(0.42, 0.42, 0.16, COLOR.greyDark, s * 1.8, 0.46, z, { rz: Math.PI / 2, seg: 10 })
          .cyl(0.16, 0.16, 0.2, COLOR.steel, s * 1.8, 0.46, z, { rz: Math.PI / 2, seg: 5 });
      }
      for (let i = 0; i < 4; i++) {
        hull.cyl(0.15, 0.15, 0.14, COLOR.greyDark, s * 1.8, 1.0, -2.1 + i * 1.4, {
          rz: Math.PI / 2,
          seg: 6,
        });
      }
    });
    for (let i = 0; i < 7; i++) {
      hull.cyl(0.035, 0.035, 0.06, COLOR.steel, -0.9 + i * 0.3, 1.32, -3.62, {
        rx: -1.07,
        seg: 5,
      });
    }
    hull
      .cyl(0.035, 0.035, 2.2, COLOR.steel, 1.74, 1.22, -1.5, { rx: Math.PI / 2, seg: 5 })
      .cyl(0.035, 0.035, 2.2, COLOR.steel, 1.74, 1.22, 0.7, { rx: Math.PI / 2, seg: 5 });
    return hull.geos();
  },
  tankTurret: (): BuildGeometries => {
    const turret = new Build()
      .cyl(1.18, 1.3, 0.4, COLOR.greyDark, 0, -0.06, 0, { seg: 16 })
      .cyl(0.98, 1.22, 0.85, COLOR.grey, 0, 0.56, 0, { seg: 12 })
      .box(1.7, 0.72, 0.16, COLOR.steel, 0, 0.55, -1.28, { rx: 0.12 })
      .box(1.74, 0.16, 0.17, COLOR.red, 0, 0.92, -1.24, { rx: 0.12 })
      .box(1.5, 0.5, 0.7, COLOR.greyDark, 0, 0.62, 1.35)
      .box(1.54, 0.1, 0.74, RUST, 0, 0.92, 1.35)
      .cyl(0.34, 0.38, 0.3, COLOR.greyDark, 0.48, 1.12, 0.15, { seg: 8 })
      .cyl(0.36, 0.36, 0.08, COLOR.steel, 0.48, 1.3, 0.15, { seg: 8 })
      .box(0.62, 0.09, 0.62, COLOR.steel, -0.52, 1.04, -0.25)
      .cyl(0.02, 0.02, 0.94, COLOR.dark, -0.95, 1.425, 1.075, {
        rx: 0.39,
        rz: -0.21,
        seg: 5,
      })
      .ball(0.04, COLOR.red, -1.05, 1.86, 1.25, { det: 0 })
      .box(0.72, 0.62, 0.5, COLOR.greyDark, 0, 0.5, -1.35)
      .cyl(0.24, 0.3, 0.5, COLOR.grey, 0, 0.5, -1.65, { rx: -Math.PI / 2, seg: 8 })
      .cyl(0.13, 0.17, 1.4, COLOR.steel, 0, 0.5, -2.6, { rx: -Math.PI / 2, seg: 12 })
      .cyl(0.2, 0.2, 0.5, COLOR.greyDark, 0, 0.5, -3.55, { rx: -Math.PI / 2, seg: 12 })
      .cyl(0.1, 0.13, 1.0, COLOR.steel, 0, 0.5, -4.3, { rx: -Math.PI / 2, seg: 12 })
      .cyl(0.19, 0.15, 0.32, COLOR.greyDark, 0, 0.5, -4.96, { rx: -Math.PI / 2, seg: 12 })
      .cyl(0.085, 0.085, 0.06, COLOR.dark, 0, 0.5, -5.17, { rx: -Math.PI / 2, seg: 6 })
      .cyl(0.05, 0.05, 1.1, COLOR.dark, -0.42, 0.62, -2.05, { rx: -Math.PI / 2, seg: 6 });
    turret.mirror(s => {
      turret
        .box(0.14, 0.55, 1.5, COLOR.grey, s * 1.08, 0.55, 0.1, { rz: -s * 0.1 })
        .cyl(0.05, 0.05, 0.5, COLOR.steel, s * 0.75, 1.2, -0.75, { rx: -0.3, seg: 5 });
      for (let i = 0; i < 4; i++) {
        turret.box(0.08, 0.3, 0.34, COLOR.dark, s * 1.18, 0.42, 0.75 - i * 0.42);
      }
    });
    return turret.geos();
  },
};

function addPillboxShell(b: Build): void {
  b.box(9.6, 0.45, 6.6, CONCRETE_DARK, 0, 0.225, 0, { c: 0.12 });
  b.box(9.4, 2.5, 0.8, CONCRETE, 0, 1.7, 2.5, { c: 0.1 });
  b.box(9.4, 1.3, 0.8, CONCRETE, 0, 4.3, 2.5, { c: 0.1 });
  for (const side of [1, -1]) {
    b.box(1.9, 0.7, 0.8, CONCRETE, side * 3.75, 3.3, 2.5, { c: 0.08 });
    b.box(0.7, 4.5, 5.4, CONCRETE, side * 4.35, 2.7, -0.1, { c: 0.1 });
    b.box(0.12, 0.5, 1.4, COLOR.soot, side * 4.71, 3.35, 0.2, { c: 0.02 });
    b.box(0.7, 4.2, 0.6, CONCRETE_DARK, side * 4.25, 2.1, 2.72, { rx: 0.1, c: 0.08 });
    b.box(0.45, 0.28, 5.6, CONCRETE, side * 4.575, 5.84, 0, { c: 0.06 });
  }
  b.box(5.8, 0.18, 0.75, CONCRETE_DARK, 0, 2.88, 2.82, { c: 0.04 });
  b.box(5.8, 0.22, 0.75, CONCRETE_DARK, 0, 3.72, 2.84, { rx: -0.06, c: 0.04 });
  b.box(5.9, 0.9, 0.12, COLOR.soot, 0, 3.3, 2.1, { c: 0.02 });
  b.box(9.4, 4.5, 0.6, CONCRETE, 0, 2.7, -2.6, { c: 0.1 });
  b.box(1.3, 2.2, 0.08, COLOR.soot, -3.0, 1.55, -2.92, { c: 0.02 });
  b.box(1.7, 0.26, 0.5, CONCRETE_DARK, -3.0, 2.8, -3.0, { c: 0.04 });
  b.box(9.6, 0.75, 6.2, CONCRETE_LIGHT, 0, 5.325, 0, { c: 0.14 });
  b.box(9.6, 0.28, 0.35, CONCRETE, 0, 5.84, 2.98, { c: 0.05 });
  b.box(9.6, 0.28, 0.35, CONCRETE, 0, 5.84, -2.98, { c: 0.05 });
  b.box(1.3, 0.14, 1.3, CONCRETE_DARK, -3.1, 5.77, -1.5, { c: 0.05 });
  b.cyl(0.26, 0.3, 0.22, COLOR.ironDark, 3.3, 5.81, -1.7, { seg: 8 });
  b.cyl(0.36, 0.36, 0.08, COLOR.iron, 3.3, 5.95, -1.7, { seg: 8 });
}

function addPillboxDamage(b: Build, rng: Rng): void {
  for (let i = 0; i < 8; i++) {
    const x = -4.3 + rng.next() * 8.6;
    const y = 0.7 + rng.next() * 3.8;
    if (y > 2.65 && y < 3.95 && Math.abs(x) < 3.1) continue;
    const r = 0.09 + rng.next() * 0.12;
    b.box(r * 2, r * 1.6, 0.05, COLOR.soot, x, y, 2.93, { c: 0.01, rz: rng.next() * 2 });
  }
  b.box(0.9, 0.8, 0.4, COLOR.soot, 4.2, 4.5, 2.72, { ry: 0.25, rz: 0.12, c: 0.05 });
  for (let i = 0; i < 3; i++) {
    b.pipe(
      [4.05 + i * 0.12, 4.6, 2.88],
      [4.2 + i * 0.15, 4.12 + rng.next() * 0.15, 3.05 + rng.next() * 0.12],
      0.025,
      COLOR.rust,
      4,
    );
  }
  b.box(1.2, 0.5, 0.5, CONCRETE_DARK, 3.7, 0.25, 2.8, { ry: 0.35, rz: 0.08, c: 0.05 });
  b.box(0.7, 0.4, 0.45, CONCRETE, 2.8, 0.2, 2.9, { ry: -0.5, c: 0.04 });
}

function addPillboxSandbags(b: Build, rng: Rng): void {
  const colors = [COLOR.sandbag, COLOR.sandbagLight, COLOR.sandbagDark];
  for (const side of [1, -1]) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 2; i++) {
        const x = side * (3.05 + i * 0.75) + (rng.next() - 0.5) * 0.06;
        const y = 0.35 + row * 0.3;
        const z = 3.0 + (rng.next() - 0.5) * 0.04 - row * 0.03;
        b.box(0.72, 0.3, 0.44, colors[(row + i) % 3], x, y, z, {
          rx: (rng.next() - 0.5) * 0.12,
          ry: (rng.next() - 0.5) * 0.14,
          rz: (rng.next() - 0.5) * 0.12,
          c: 0.06,
        });
      }
    }
  }
}

function addPillboxGun(b: Build): void {
  for (const side of [1, -1]) {
    b.pipe([0, -0.25, 0], [side * 0.65, -1.3, -0.05], 0.05, COLOR.ironDark, 5);
    b.pipe([side * 0.14, -0.04, -0.28], [side * 0.26, -0.2, -0.42], 0.035, COLOR.wood, 5);
  }
  b.pipe([0, -0.25, 0], [0, -1.3, -0.5], 0.05, COLOR.ironDark, 5);
  b.cyl(0.16, 0.22, 0.32, COLOR.ironDark, 0, -0.22, 0, { seg: 6 });
  b.box(0.34, 0.42, 0.55, COLOR.iron, 0, 0.02, -0.02, { c: 0.05 });
  b.box(0.86, 0.8, 0.08, COLOR.ironDark, 0, 0.06, 0.28, { c: 0.04 });
  b.cyl(0.115, 0.115, 0.28, COLOR.gunmetal, 0, 0.06, 0.05, { rx: Math.PI / 2, seg: 6 });
  b.cyl(0.06, 0.06, 0.5, COLOR.iron, 0, 0.06, 0.14, { rx: Math.PI / 2, seg: 6 });
  b.cyl(0.075, 0.09, 0.08, COLOR.ironDark, 0, 0.06, 0.33, { rx: Math.PI / 2, seg: 6 });
  b.box(0.5, 0.36, 0.55, COLOR.wood, 0.52, -0.25, 0, { c: 0.04 });
  for (let i = 0; i < 4; i++) {
    b.box(0.14, 0.06, 0.1, COLOR.rust, 0.24 + i * 0.075, -0.02 - i * 0.08, -0.05 + i * 0.02, {
      rz: -0.5,
      c: 0.01,
    });
  }
  b.cyl(0.045, 0.05, 0.3, COLOR.ironDark, 0, 0.38, -0.08, { seg: 6 });
}

export function pillbox(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const rng = createRng(7);
  const bunker = new Build();
  addPillboxShell(bunker);
  addPillboxDamage(bunker, rng);
  addPillboxSandbags(bunker, rng);
  const group = new THREE.Group();
  group.add(bunker.mesh(mat, glow));
  const gunBuild = new Build();
  addPillboxGun(gunBuild);
  const gun = new THREE.Group();
  gun.position.set(0, 3.3, 2.9);
  gun.add(gunBuild.mesh(mat, glow));
  group.add(gun);
  group.userData.gun = gun;
  return group;
}

export function mortarPit(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283;
    build.box(1.5, 0.55, 0.75, i % 2 ? '#7a6d50' : '#6d6147', Math.cos(a) * 3.7, 0.3, Math.sin(a) * 3.7, {
      ry: -a + Math.PI / 2,
      c: 0.2,
    });
    if (i % 2) {
      build.box(1.4, 0.5, 0.7, '#74684c', Math.cos(a) * 3.6, 0.8, Math.sin(a) * 3.6, {
        ry: -a + Math.PI / 2,
        c: 0.2,
      });
    }
  }
  for (const x of [-1.5, 0, 1.5]) {
    build
      .cyl(0.32, 0.36, 2.6, COLOR.gunmetal, x, 1.3, 0, { rx: 0.4, seg: 10 })
      .box(1.0, 0.25, 1.0, COLOR.dark, x, 0.15, 0.3);
  }
  build
    .box(1.4, 1.0, 1.0, COLOR.red, 1.2, 0.5, -2, { c: 0.08 })
    .box(1.42, 0.16, 1.02, '#c9a227', 1.2, 0.6, -2, { c: 0.01 })
    .box(0.2, 0.2, 0.2, '#ff4422', 0, 2.9, -2.6, { glow: 5 })
    .cyl(0.05, 0.05, 2.8, COLOR.dark, 0, 1.4, -2.6, { seg: 5 });
  return build.mesh(mat, glow);
}

export { battery } from './battery.ts';
export type { BatteryLeg, BatteryModel, BatteryVent } from './battery.ts';
