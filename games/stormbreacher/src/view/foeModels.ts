// The enemy's machines and structures, built from parts.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { Build, type BuildGeometries } from './geo.ts';

export const parts = {
  // The empire's walking infantry: a hunched iron body, one red eye.
  gruntBody: (): BuildGeometries =>
    new Build()
      .box(1.15, 0.95, 0.95, COLOR.grey, 0, 1.75, 0.02, { taper: [0.8, 0.85], c: 0.13 })
      .box(0.72, 0.36, 0.5, COLOR.greyDark, 0, 2.2, -0.28, { c: 0.08 })
      .box(0.46, 0.09, 0.08, COLOR.enemyEye, 0, 2.2, -0.55, { glow: 6, c: 0.01 })
      .box(0.8, 0.6, 0.42, COLOR.greyDark, 0, 1.75, 0.6, { c: 0.07 })
      .cyl(0.09, 0.12, 0.5, COLOR.dark, -0.25, 2.25, 0.62, { seg: 7 })
      .box(0.75, 0.3, 0.6, COLOR.dark, 0, 1.2, 0, { c: 0.05 })
      .box(0.24, 0.26, 1.7, COLOR.dark, 0.62, 1.62, -0.6, { c: 0.04 })
      .box(0.3, 0.42, 0.55, COLOR.greyDark, 0.62, 1.6, -0.1, { c: 0.05 })
      .box(0.3, 0.7, 0.36, COLOR.grey, -0.7, 1.6, -0.1, { c: 0.07 })
      .box(1.18, 0.1, 0.98, COLOR.red, 0, 1.96, 0.02, { c: 0.01 })
      .geos(),
  gruntLeg: (): BuildGeometries =>
    new Build()
      .box(0.26, 0.72, 0.34, COLOR.greyDark, 0, -0.32, 0.04, { c: 0.05 })
      .box(0.24, 0.62, 0.28, COLOR.grey, 0, -0.86, 0.02, { c: 0.05 })
      .box(0.36, 0.15, 0.6, COLOR.dark, 0, -1.17, -0.1, { c: 0.04 })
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
      .box(3.6, 0.85, 5.6, COLOR.grey, 0, 1.15, 0, { c: 0.18 })
      .box(3.4, 0.6, 1.3, COLOR.greyDark, 0, 1.3, -2.6, { rx: -0.5, c: 0.1 })
      .box(2.4, 0.4, 1.2, COLOR.dark, 0, 1.6, 2.2, { c: 0.08 });
    hull.mirror(s => {
      hull
        .box(0.85, 1.15, 6.1, COLOR.dark, s * 1.95, 0.66, 0, { c: 0.28 })
        .box(1.0, 0.14, 6.0, COLOR.grey, s * 1.95, 1.35, 0, { c: 0.04 });
      for (let i = 0; i < 5; i++) {
        hull.cyl(0.42, 0.42, 0.9, COLOR.greyDark, s * 1.98, 0.55, -2.2 + i * 1.1, {
          rz: Math.PI / 2,
          seg: 12,
        });
      }
      hull.box(0.2, 0.2, 0.1, '#ff5a30', s * 1.2, 1.5, -2.95, { glow: 4 });
      hull.box(0.34, 0.3, 0.12, '#ff8a3a', s * 0.6, 1.35, 2.85, { glow: 2.5 });
    });
    return hull.geos();
  },
  tankTurret: (): BuildGeometries =>
    new Build()
      .box(2.3, 0.9, 2.7, COLOR.grey, 0, 0.45, 0.1, { taper: [0.78, 0.8], c: 0.2 })
      .box(0.8, 0.6, 0.6, COLOR.greyDark, 0, 0.45, -1.45, { c: 0.1 })
      .cyl(0.15, 0.19, 3.6, COLOR.dark, 0, 0.48, -3.2, { rx: Math.PI / 2, seg: 10 })
      .cyl(0.25, 0.25, 0.5, COLOR.dark, 0, 0.48, -4.9, { rx: Math.PI / 2, seg: 10 })
      .cyl(0.42, 0.45, 0.35, COLOR.greyDark, 0.5, 1.0, 0.4, { seg: 12 })
      .box(2.32, 0.12, 0.5, COLOR.red, 0, 0.6, 0.7, { c: 0.01 })
      .geos(),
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
