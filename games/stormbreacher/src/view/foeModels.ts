// The enemy's machines and structures, built from parts.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { Build, type BuildGeometries } from './geo.ts';

const IRON_LIGHT = '#565d66'; // lighter iron on shoulder pads and helmet crowns
const RUST = '#6e4a33'; // rust on tanks, exhausts and patch plates
const FURNACE = '#ff5a30'; // glowing furnace slits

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
  // A walking bomb on four short legs.
  houndBody: (): BuildGeometries =>
    new Build()
      .box(0.85, 0.62, 1.5, COLOR.greyDark, 0, 0.92, 0, { taper: [0.75, 0.85], c: 0.12 })
      .cyl(0.36, 0.36, 0.95, COLOR.red, 0, 1.25, 0.12, { rx: Math.PI / 2, seg: 12 })
      .ball(0.2, '#ff2a10', 0, 1.0, -0.8, { glow: 6 })
      .box(0.9, 0.12, 0.3, '#c9a227', 0, 1.05, 0.5, { c: 0.02 })
      .geos(),
  houndLeg: (): BuildGeometries => new Build().box(0.17, 0.85, 0.22, COLOR.dark, 0, -0.38, 0, { c: 0.04 }).geos(),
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
    const body = new Build()
      .box(4.3, 3.1, 0.34, COLOR.grey, 0, 1.95, -0.7, { c: 0.1 })
      .box(4.5, 0.34, 0.5, COLOR.greyDark, 0, 0.62, -0.72, { c: 0.05 })
      .box(4.5, 0.3, 0.46, COLOR.greyDark, 0, 3.38, -0.72, { c: 0.05 })
      .box(1.5, 0.2, 0.12, COLOR.enemyEye, 0, 2.75, -0.92, { glow: 5, c: 0.02 })
      .box(0.9, 0.9, 1.1, COLOR.red, 0, 1.35, 0.25, { c: 0.1 })
      .box(3.4, 0.24, 1.7, COLOR.dark, 0, 0.72, 0.3, { c: 0.05 });
    body.mirror(s => {
      body
        .box(0.3, 2.9, 0.5, COLOR.greyDark, s * 1.55, 1.95, -0.78, { c: 0.05 })
        .cyl(0.55, 0.55, 0.3, COLOR.dark, s * 1.75, 0.55, 0.35, { rz: Math.PI / 2, seg: 14 })
        .box(0.16, 0.16, 2.2, COLOR.dark, s * 1.2, 1.9, 0.3, { rx: -0.75, c: 0.03 });
      for (let i = 0; i < 4; i++) {
        body.box(0.62, 0.16, 0.08, i % 2 ? '#c9a227' : COLOR.dark, s * 0.9, 1.05 + i * 0.3, -0.9, {
          rz: s * 0.5,
          c: 0.01,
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

export function pillbox(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const group = new Build()
    .box(9, 5.2, 6, '#75756e', 0, 2.6, 0, { taper: [0.9, 0.86], c: 0.35 })
    .box(9.6, 0.9, 6.6, '#5e5e58', 0, 5.4, 0, { c: 0.2 })
    .box(5.4, 0.8, 0.8, '#0c0d0e', 0, 3.3, 2.65, { c: 0.02 })
    .box(5.8, 0.24, 1.1, '#5e5e58', 0, 3.86, 2.9, { c: 0.05 })
    .mirror(() => {})
    .mesh(mat, glow);
  const gun = new THREE.Group();
  gun.position.set(0, 3.3, 2.9);
  gun.add(
    new Build()
      .cyl(0.12, 0.14, 2.4, COLOR.dark, 0, 0, 1.2, { rx: Math.PI / 2, seg: 8 })
      .box(0.6, 0.6, 0.9, COLOR.greyDark, 0, 0, 0, { c: 0.06 })
      .box(0.5, 0.12, 0.1, '#ff4422', 0, 0.36, 0.45, { glow: 5 })
      .mesh(mat, glow),
  );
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

export interface BatteryVent {
  core: THREE.Mesh;
  flap: THREE.Group;
  s: number;
}

export interface BatteryLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  foot: THREE.Group;
  sx: number;
  sz: number;
  L1: number;
  L2: number;
  fx: number;
  fz: number;
  tx: number;
  tz: number;
  t: number;
  lift: number;
  set: boolean;
  ox: number;
  oz: number;
}

export interface BatteryModel {
  root: THREE.Group;
  body: THREE.Group;
  turret: THREE.Group;
  gun: THREE.Group;
  maw: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  vents: BatteryVent[];
  legs: BatteryLeg[];
}

// The coastal siege walker: a gun battery on four legs. Its heat vents are the way in.
export function battery(mat: THREE.Material, glow: THREE.Material): BatteryModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const turret = new THREE.Group();
  const legs: BatteryLeg[] = [];
  root.add(body);
  body.position.y = 7.2;
  body.add(turret);
  turret.position.y = 1.6;
  const hull = new Build()
    .box(8.5, 2.6, 9.5, COLOR.grey, 0, 0, 0, { taper: [0.86, 0.88], c: 0.4 })
    .box(6.6, 1.3, 2.0, COLOR.greyDark, 0, -0.5, -4.8, { rx: 0.35, c: 0.2 })
    .cyl(2.9, 3.2, 0.7, COLOR.dark, 0, 1.4, 0, { seg: 20 })
    .box(5, 1.6, 5, COLOR.dark, 0, -1.7, 0, { c: 0.3 });
  hull.mirror(s => {
    hull.box(0.5, 1.6, 7.5, COLOR.red, s * 4.2, 0.1, 0, { c: 0.1 });
    for (let i = 0; i < 4; i++) {
      hull.box(0.3, 0.3, 0.14, COLOR.warmLight, s * (0.9 + i * 0.6), -0.1, -5.8, { glow: 2.5 });
    }
    hull
      .cyl(0.6, 0.6, 1.8, COLOR.gunmetal, s * 3.2, 2.2, 3.8, { seg: 12 })
      .cyl(0.45, 0.6, 1.2, COLOR.dark, s * 3.2, 3.5, 3.8, { seg: 12 });
  });
  body.add(hull.mesh(mat, glow));
  const turretMesh = new Build()
    .box(5.4, 2.4, 6.2, COLOR.grey, 0, 1.0, 0.2, { taper: [0.75, 0.8], c: 0.4 })
    .box(2.4, 1.7, 1.6, COLOR.greyDark, 0, 1.0, -3.3, { c: 0.2 })
    .box(2.0, 0.24, 0.2, '#ff2a12', 0, 1.95, -2.75, { glow: 7 })
    .box(1.6, 0.9, 1.8, COLOR.greyDark, 0, 2.5, 0.4, { taper: [0.8, 0.8], c: 0.15 })
    .cyl(0.05, 0.08, 4, COLOR.dark, 1.6, 4, 1.4, { seg: 5 });
  turretMesh.mirror(s => {
    turretMesh
      .box(1.1, 1.3, 2.4, COLOR.greyDark, s * 3.1, 1.1, 0.2, { c: 0.15 })
      .cyl(0.16, 0.16, 2.2, COLOR.dark, s * 3.1, 1.1, -1.9, { rx: Math.PI / 2 })
      .cyl(0.16, 0.16, 2.2, COLOR.dark, s * 3.4, 1.1, -1.9, { rx: Math.PI / 2 });
  });
  turret.add(turretMesh.mesh(mat, glow));
  const gun = new THREE.Group();
  gun.position.set(0, 1.0, -3.6);
  turret.add(gun);
  const barrel = new Build()
    .cyl(0.62, 0.85, 9, COLOR.gunmetal, 0, 0, -4.4, { rx: Math.PI / 2, seg: 16 })
    .cyl(0.95, 0.95, 1.4, COLOR.dark, 0, 0, -8.7, { rx: Math.PI / 2, seg: 16 });
  for (let i = 0; i < 4; i++) {
    barrel.cyl(0.95, 0.95, 0.3, COLOR.greyDark, 0, 0, -1.6 - i * 0.9, { rx: Math.PI / 2, seg: 16 });
  }
  gun.add(barrel.mesh(mat, glow));
  const maw = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  maw.position.z = -9.2;
  gun.add(maw);
  const vents: BatteryVent[] = [];
  for (const s of [-1, 1]) {
    const vent = new THREE.Group();
    vent.position.set(s * 2.45, 2.0, 0.9);
    vent.rotation.z = -s * 0.32;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 1.1, 2.6),
      new THREE.MeshBasicMaterial({ color: COLOR.ventCold }),
    );
    vent.add(core);
    const flap = new THREE.Group();
    flap.position.set(s * 0.3, 0.75, 0);
    flap.add(new Build().box(0.24, 1.5, 3.0, COLOR.greyDark, 0, -0.75, 0, { c: 0.07 }).mesh(mat, glow));
    vent.add(flap);
    turret.add(vent);
    vents.push({ core, flap, s });
  }
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [sx, sz] of corners) {
    const hip = new THREE.Group();
    const knee = new THREE.Group();
    hip.position.set(sx * 3.9, -0.4, sz * 3.2);
    hip.rotation.order = 'YXZ';
    const L1 = 5.2;
    const L2 = 7.8;
    knee.position.x = L1;
    hip.add(
      new Build()
        .ball(1.15, COLOR.gunmetal, 0, 0, 0, { det: 2 })
        .box(L1, 1.35, 1.5, COLOR.grey, L1 / 2, 0.1, 0, { c: 0.25 })
        .box(L1 * 0.6, 0.35, 1.7, COLOR.red, L1 / 2, 0.75, 0, { c: 0.08 })
        .cyl(0.2, 0.2, L1 * 0.8, COLOR.steel, L1 / 2, -0.75, 0, { rz: Math.PI / 2 })
        .mesh(mat, glow),
    );
    knee.add(
      new Build()
        .cyl(0.95, 0.95, 1.7, COLOR.gunmetal, 0, 0, 0, { rx: Math.PI / 2, seg: 14 })
        .box(L2, 1.1, 1.25, COLOR.greyDark, L2 / 2, 0, 0, { c: 0.2 })
        .box(L2 * 0.5, 1.4, 1.5, COLOR.grey, L2 * 0.42, 0.1, 0, { c: 0.2 })
        .ball(0.9, COLOR.dark, L2 - 0.1, 0, 0)
        .mesh(mat, glow),
    );
    const foot = new THREE.Group();
    foot.add(
      new Build()
        .cyl(1.5, 2.0, 0.8, COLOR.dark, 0, 0.4, 0, { seg: 8 })
        .cyl(0.7, 1.2, 1.0, COLOR.greyDark, 0, 1.1, 0, { seg: 8 })
        .mesh(mat, glow),
    );
    hip.add(knee);
    body.add(hip);
    root.add(foot);
    legs.push({
      hip,
      knee,
      foot,
      sx,
      sz,
      L1,
      L2,
      fx: 0,
      fz: 0,
      tx: 0,
      tz: 0,
      t: 1,
      lift: 0,
      set: false,
      ox: 0,
      oz: 0,
    });
  }
  return { root, body, turret, gun, maw, vents, legs };
}
