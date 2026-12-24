// The walking artillery battery: a long-hulled torso, turret, 9 m gun and four long legs.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { Build, type ColorValue } from './geo.ts';

type Point = [number, number, number];

const BODY_SCALE_X = 1.42;
const BODY_DROP = 5.5;
const UP = new THREE.Vector3(0, 1, 0);

function addTube(build: Build, a: Point, b: Point, radius: number, color: ColorValue, seg = 5): void {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const length = dir.length();
  if (length <= 0) return;
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  const euler = new THREE.Euler().setFromQuaternion(quat, 'XYZ');
  const x = (a[0] + b[0]) / 2;
  const y = (a[1] + b[1]) / 2;
  const z = (a[2] + b[2]) / 2;
  build.cyl(radius, radius, length, color, x, y, z, { rx: euler.x, ry: euler.y, rz: euler.z, seg });
}

function addTorsoFrame(build: Build): void {
  const S = BODY_SCALE_X;
  build
    .box(5.2 * S, 3.2, 9.5, COLOR.iron, 0, 5.3 - BODY_DROP, 0, { c: 0.22 })
    .box(5.5 * S, 0.5, 9.5, COLOR.greyDark, 0, 3.85 - BODY_DROP, 0, { c: 0.12 })
    .box(5.5 * S, 0.35, 9.5, COLOR.greyDark, 0, 6.95 - BODY_DROP, 0, { c: 0.1 })
    .box(4.6 * S, 2.4, 0.5, COLOR.ironLight, 0, 5.5 - BODY_DROP, -4.6, { rx: 0.28, c: 0.1 })
    .box(4.7 * S, 0.5, 0.55, COLOR.red, 0, 6.45 - BODY_DROP, -4.53, { rx: 0.28, c: 0.06 })
    .box(4.8 * S, 2.2, 0.45, COLOR.greyDark, 0, 5.4 - BODY_DROP, 4.6, { rx: -0.22, c: 0.1 });
  for (const s of [-1, 1]) {
    const x = s * 1.7 * S;
    build
      .ball(0.42, COLOR.greyDark, x, 4.9 - BODY_DROP, -4.7, { det: 0 })
      .box(0.7, 0.34, 0.3, COLOR.greyDark, s * 0.85 * S, 6.15 - BODY_DROP, -4.8, { c: 0.05 })
      .ball(0.13, COLOR.enemyEye, s * 0.85 * S, 6.15 - BODY_DROP, -4.97, { det: 0, glow: 6 });
    addTube(build, [x, 4.95 - BODY_DROP, -4.85], [x, 4.95 - BODY_DROP, -6.1], 0.12, COLOR.dark, 6);
  }
}

function addTorsoSide(build: Build, s: number): void {
  const S = BODY_SCALE_X;
  for (let i = 0; i < 3; i++) {
    const color = i % 2 ? COLOR.ironLight : COLOR.iron;
    build.box(0.28, 2.2, 2.7, color, s * 2.68 * S, 5.35 - BODY_DROP, 3.1 - i * 3.1, { c: 0.08 });
  }
  build
    .box(0.3, 0.45, 9.2, COLOR.red, s * 2.7 * S, 4.35 - BODY_DROP, 0, { c: 0.05 })
    .cyl(0.3, 0.36, 1.5, COLOR.rust, s * 2.45 * S, 7.55 - BODY_DROP, 2.2, { seg: 10 })
    .cyl(0.38, 0.38, 0.22, COLOR.greyDark, s * 2.45 * S, 8.32 - BODY_DROP, 2.2, { seg: 10 });
  const px = s * 2.85 * S;
  addTube(build, [px, 6.3 - BODY_DROP, 3.6], [px, 4.6 - BODY_DROP, 1.2], 0.11, COLOR.ironLight);
  addTube(build, [px, 4.6 - BODY_DROP, 1.2], [px, 4.6 - BODY_DROP, -2.2], 0.11, COLOR.ironLight);
  for (let i = 0; i < 6; i++) {
    const z = 4 - i * 1.6;
    build.cyl(0.07, 0.07, 0.1, COLOR.ironLight, s * 2.82 * S, 6.25 - BODY_DROP, z, { rz: Math.PI / 2, seg: 5 });
  }
}

function addTorsoDeck(build: Build): void {
  const S = BODY_SCALE_X;
  for (const s of [-1, 1]) {
    build.box(1.5, 0.8, 1.8, s > 0 ? COLOR.greyDark : COLOR.rust, s * 1.6 * S, 7.52 - BODY_DROP, 3.6, {
      c: 0.08,
    });
    addTube(
      build,
      [s * 2.55 * S, 7.15 - BODY_DROP, 4.4],
      [s * 2.55 * S, 7.15 - BODY_DROP, -4.4],
      0.045,
      COLOR.ironLight,
      4,
    );
    for (let i = 0; i < 7; i++) {
      const z = 4.4 - i * 1.47;
      addTube(
        build,
        [s * 2.55 * S, 7.12 - BODY_DROP, z],
        [s * 2.55 * S, 7.62 - BODY_DROP, z],
        0.035,
        COLOR.ironLight,
        4,
      );
    }
  }
  build.box(1.2, 0.65, 1.4, COLOR.red, 1.8 * S, 7.45 - BODY_DROP, -3.6, { c: 0.06 });
}

function torsoMesh(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build();
  addTorsoFrame(build);
  build.mirror(s => addTorsoSide(build, s));
  addTorsoDeck(build);
  return build.mesh(mat, glow);
}

function addTurretParts(build: Build): void {
  build
    .cyl(2.05, 2.3, 0.5, COLOR.greyDark, 0, 0.22, 0, { seg: 18 })
    .cyl(1.75, 2.05, 1.7, COLOR.iron, 0, 1.28, 0, { seg: 14 })
    .box(2.7, 1.35, 0.4, COLOR.ironLight, 0, 1.25, -2.28, { rx: 0.14, c: 0.08 })
    .box(2.75, 0.34, 0.42, COLOR.red, 0, 1.82, -2.22, { rx: 0.14, c: 0.05 })
    .box(2.5, 1.1, 1.0, COLOR.greyDark, 0, 1.3, 2.45, { c: 0.08 })
    .box(2.2, 1.5, 1.3, COLOR.greyDark, 0, 1.0, -2.95, { c: 0.1 })
    .cyl(0.55, 0.62, 0.5, COLOR.greyDark, -0.95, 2.32, 0.5, { seg: 12 })
    .cyl(0.58, 0.58, 0.14, COLOR.ironLight, -0.95, 2.62, 0.5, { seg: 12 })
    .box(1.0, 0.16, 1.0, COLOR.ironLight, 0.85, 2.18, -0.5, { c: 0.04 })
    .ball(0.07, COLOR.red, 1.85, 3.52, 2.0, { det: 0 });
  addTube(build, [1.55, 2.1, 1.5], [1.85, 3.5, 2.0], 0.03, COLOR.ironLight, 5);
  for (const s of [-1, 1]) {
    build
      .box(0.5, 0.4, 0.7, COLOR.greyDark, s * 1.35, 2.05, -1.15, { c: 0.05 })
      .cyl(0.16, 0.16, 0.5, COLOR.dark, s * 1.35, 2.32, -1.15, { rz: Math.PI / 2, seg: 8 })
      .box(1.2, 1.9, 3.4, COLOR.greyDark, s * 2.05, 1.55, 0.9, { c: 0.18 });
  }
  addTube(build, [-1.35, 2.32, -1.15], [1.35, 2.32, -1.15], 0.13, COLOR.greyDark, 6);
}

function turretMesh(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build();
  addTurretParts(build);
  return build.mesh(mat, glow);
}

function gunMesh(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build();
  build
    .box(1.5, 1.3, 0.8, COLOR.greyDark, 0, 0, -0.1, { c: 0.08 })
    .cyl(0.52, 0.66, 1.6, COLOR.iron, 0, 0, -1.1, { rx: -Math.PI / 2, seg: 12 })
    .cyl(0.34, 0.44, 3.6, COLOR.ironLight, 0, 0, -3.6, { rx: -Math.PI / 2, seg: 12 })
    .cyl(0.5, 0.5, 1.5, COLOR.greyDark, 0, 0, -5.2, { rx: -Math.PI / 2, seg: 12 })
    .cyl(0.27, 0.34, 2.9, COLOR.ironLight, 0, 0, -7.15, { rx: -Math.PI / 2, seg: 12 })
    .cyl(0.46, 0.36, 0.85, COLOR.greyDark, 0, 0, -8.85, { rx: -Math.PI / 2, seg: 12 })
    .cyl(0.24, 0.24, 0.1, COLOR.dark, 0, 0, -9.25, { rx: -Math.PI / 2, seg: 12 });
  for (const s of [-1, 1]) {
    addTube(build, [s * 0.62, -0.42, -0.3], [s * 0.5, -0.3, -2.6], 0.13, COLOR.rust, 5);
  }
  return build.mesh(mat, glow);
}

function legHipMesh(L1: number, mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build()
    .cyl(0.52, 0.52, 1.3, COLOR.greyDark, 0, 0, 0, { rx: Math.PI / 2, seg: 12 })
    .box(L1 - 0.6, 0.85, 1.05, COLOR.iron, L1 / 2, 0, 0, { c: 0.12 })
    .box(0.42, 0.9, 1.1, COLOR.red, 0.55, 0, 0, { c: 0.04 });
  addTube(build, [0.15, 0, 0], [L1 - 0.25, 0, 0], 0.42, COLOR.iron, 6);
  addTube(build, [0.35, -0.35, -0.3], [L1 - 0.45, -0.25, -0.25], 0.13, COLOR.rust, 5);
  return build.mesh(mat, glow);
}

function legKneeMesh(L2: number, mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build()
    .ball(0.52, COLOR.iron, 0, 0, 0, { det: 1 })
    .cyl(0.32, 0.32, 1.35, COLOR.ironLight, 0, 0, 0, { rx: Math.PI / 2, seg: 12 })
    .box(L2 - 0.55, 0.62, 0.8, COLOR.greyDark, L2 / 2, 0, 0, { c: 0.1 })
    .box(0.34, 0.66, 0.84, COLOR.red, 0.55, 0, 0, { c: 0.04 })
    .ball(0.4, COLOR.dark, L2 - 0.05, 0, 0, { det: 0 });
  addTube(build, [0.2, 0, 0], [L2 - 0.2, 0, 0], 0.3, COLOR.iron, 6);
  addTube(build, [0.35, 0.3, 0.35], [L2 - 0.35, 0.2, 0.28], 0.1, COLOR.rust, 5);
  return build.mesh(mat, glow);
}

function footMesh(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const build = new Build()
    .cyl(0.34, 0.34, 0.8, COLOR.greyDark, 0, 0.62, 0, { rz: Math.PI / 2, seg: 10 })
    .box(1.25, 0.34, 1.9, COLOR.greyDark, 0, 0.28, -0.18, { c: 0.08 })
    .box(1.34, 0.14, 2.0, COLOR.dark, 0, 0.07, -0.18, { c: 0.05 });
  for (let i = 0; i < 3; i++) {
    build.box(0.26, 0.2, 0.55, COLOR.ironLight, -0.42 + i * 0.42, 0.18, -1.18, { rx: -0.25, c: 0.03 });
  }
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

function addVents(turret: THREE.Group, mat: THREE.Material, glow: THREE.Material): BatteryVent[] {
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
  return vents;
}

function addLegs(body: THREE.Group, root: THREE.Group, mat: THREE.Material, glow: THREE.Material): BatteryLeg[] {
  const legs: BatteryLeg[] = [];
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [sx, sz] of corners) {
    const hip = new THREE.Group();
    const knee = new THREE.Group();
    const foot = new THREE.Group();
    hip.position.set(sx * 3.9, -0.4, sz * 3.2);
    hip.rotation.order = 'YXZ';
    const L1 = 5.2;
    const L2 = 7.8;
    knee.position.x = L1;
    hip.add(legHipMesh(L1, mat, glow));
    knee.add(legKneeMesh(L2, mat, glow));
    foot.add(footMesh(mat, glow));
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
  return legs;
}

// The coastal siege walker: a gun battery on four legs. Its heat vents are the way in.
export function battery(mat: THREE.Material, glow: THREE.Material): BatteryModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const turret = new THREE.Group();
  const gun = new THREE.Group();
  body.position.y = 7.2;
  body.add(torsoMesh(mat, glow));
  root.add(body);
  turret.position.y = 1.6;
  turret.add(turretMesh(mat, glow));
  body.add(turret);
  gun.position.set(0, 1.0, -3.6);
  gun.add(gunMesh(mat, glow));
  turret.add(gun);
  const maw = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  maw.position.z = -9.2;
  gun.add(maw);
  const vents = addVents(turret, mat, glow);
  const legs = addLegs(body, root, mat, glow);
  return { root, body, turret, gun, maw, vents, legs };
}
