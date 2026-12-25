// The fortress over the gate, the great gun and the country behind them.
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import { COLOR } from '../../data/colors.ts';
import { GATE_Z } from '../../data/field.ts';
import { Build, type ColorValue } from '../geo.ts';
import { addHouse } from './house.ts';
import { put } from './put.ts';
import type { WorldGun, WorldMaterials } from './types.ts';

const STONE_LIGHT = '#55564f';
const STONE_MID = '#44453f';
const STONE_DARK = '#33342f';

type Point = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);

function addCannonTube(build: Build, a: Point, b: Point, radius: number, color: ColorValue, seg = 5): void {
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

function addFortressSide(build: Build, side: number): void {
  build.box(26, 19, 14, STONE_LIGHT, side * 21.5, 9, -7, { taper: [0.94, 0.86], c: 0.6 });
  build.box(15, 30, 13, STONE_MID, side * 25, 15, -14, { taper: [0.86, 0.86], c: 0.6 });
  build.box(17, 2, 15, STONE_DARK, side * 25, 30, -14, { c: 0.3 });
  build.box(40, 14, 12, STONE_LIGHT, side * 56, 6, -9, { c: 0.6 });
  for (let i = 0; i < 4; i++) {
    build.box(4, 0.9, 0.5, '#08090a', side * (13.5 + i * 5.2), 8.2, 0.05);
    build.box(4.4, 0.4, 1.2, STONE_DARK, side * (13.5 + i * 5.2), 8.9, 0.2);
  }
  build.box(1.6, 1.1, 0.4, '#ffb45a', side * 22, 22, -7.1, { glow: 1.6 });
  build.box(1.6, 1.1, 0.4, '#ffb45a', side * 27, 25, -7.1, { glow: 1.6 });
  build.box(1.0, 19, 1.6, STONE_DARK, side * 9.2, 9.2, 0.4, { c: 0.1 });
  build.box(5, 9, 0.12, '#6d211b', side * 17.5, 13.5, 0.55, { c: 0.01 });
}

export function makeFortress(scene: THREE.Scene, mats: WorldMaterials): void {
  const build = new Build();
  build.mirror(side => addFortressSide(build, side));
  build.box(19, 6, 14, STONE_MID, 0, 17, -7, { c: 0.5 });
  build.box(20, 1.2, 15, STONE_DARK, 0, 20.2, -7, { c: 0.3 });
  put(scene, build.mesh(mats.conc, mats.glow), 0, GATE_Z, -0.4);
}

function addCannonHull(build: Build): void {
  build
    .cyl(4.8, 5.0, 0.9, COLOR.greyDark, 0, 0.45, 0, { seg: 24 })
    .cyl(4.5, 4.7, 0.5, COLOR.rust, 0, 1.1, 0, { seg: 24 })
    .cyl(3.9, 4.6, 3.1, COLOR.iron, 0, 2.9, 0.3, { seg: 18 })
    .box(6.4, 2.6, 0.7, COLOR.ironLight, 0, 2.95, -3.55, { rx: 0.16, c: 0.12 })
    .box(6.5, 0.55, 0.72, COLOR.red, 0, 4.05, -3.42, { rx: 0.16, c: 0.08 })
    .box(5.6, 2.0, 0.6, COLOR.greyDark, 0, 2.8, 4.15, { rx: -0.14, c: 0.1 })
    .cyl(4.05, 4.05, 0.4, COLOR.greyDark, 0, 4.6, 0.3, { seg: 18 })
    .cyl(0.85, 0.95, 0.7, COLOR.greyDark, -2.2, 5.1, 1.2, { seg: 12 })
    .cyl(0.88, 0.88, 0.18, COLOR.ironLight, -2.2, 5.52, 1.2, { seg: 12 })
    .box(1.4, 0.2, 1.4, COLOR.ironLight, 1.9, 4.88, 1.4, { c: 0.04 })
    .ball(0.09, COLOR.red, 4.1, 7.32, 3.5, { det: 0 });
  addCannonTube(build, [3.6, 4.8, 2.8], [4.1, 7.3, 3.5], 0.04, COLOR.ironLight, 5);
}

function addCannonSides(build: Build, s: number): void {
  build
    .box(0.5, 2.2, 4.6, COLOR.ironLight, s * 4.35, 2.85, 0.4, { rz: -s * 0.1, c: 0.08 })
    .box(0.52, 0.5, 4.6, COLOR.red, s * 4.42, 1.95, 0.4, { rz: -s * 0.1, c: 0.05 })
    .cyl(0.42, 0.5, 1.9, COLOR.rust, s * 3.1, 5.35, 3.2, { seg: 12 })
    .cyl(0.54, 0.54, 0.3, COLOR.greyDark, s * 3.1, 6.35, 3.2, { seg: 12 })
    .box(0.7, 0.7, 0.6, COLOR.greyDark, s * 3.4, 5.05, -2.3, { c: 0.06 })
    .cyl(0.26, 0.26, 0.1, COLOR.warmLight, s * 3.4, 5.05, -2.64, { rx: Math.PI / 2, seg: 10, glow: 2.2 });
  for (let i = 0; i < 6; i++) {
    const z = 2.3 - i * 0.8;
    build.cyl(0.09, 0.09, 0.12, COLOR.ironLight, s * 4.66, 3.7, z, { rz: Math.PI / 2, seg: 6 });
  }
  addCannonTube(build, [s * 4.55, 4.3, 2.6], [s * 4.65, 2.6, 0.6], 0.14, COLOR.ironLight);
  addCannonTube(build, [s * 4.65, 2.6, 0.6], [s * 4.55, 2.6, -1.8], 0.14, COLOR.ironLight);
}

function addCannonRangefinder(build: Build): void {
  for (const s of [-1, 1]) {
    build
      .box(0.8, 0.9, 0.9, COLOR.greyDark, s * 2.6, 5.2, -1.5, { c: 0.08 })
      .cyl(0.3, 0.3, 0.7, COLOR.dark, s * 2.6, 5.55, -1.5, { rz: Math.PI / 2, seg: 12 })
      .cyl(0.18, 0.18, 0.1, COLOR.warmLight, s * 2.98, 5.55, -1.5, {
        rz: Math.PI / 2,
        seg: 8,
        glow: 2.2,
      });
  }
  addCannonTube(build, [-2.6, 5.55, -1.5], [2.6, 5.55, -1.5], 0.22, COLOR.greyDark, 6);
  build.box(1.1, 0.7, 1.1, COLOR.greyDark, 0, 5.15, -1.5, { c: 0.08 });
}

function addCannonRailings(build: Build): void {
  const R = 3.85;
  const yTop = 5.75;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.2 && Math.cos(a) > 0) continue;
    const x = Math.sin(a) * R;
    const z = 0.3 - Math.cos(a) * R * 0.92;
    addCannonTube(build, [x, 4.8, z], [x, yTop, z], 0.045, COLOR.ironLight, 4);
  }
  for (let i = 0; i < 16; i++) {
    const a1 = (i / 16) * Math.PI * 2;
    const a2 = ((i + 1) / 16) * Math.PI * 2;
    if (Math.cos(a1) > 0.85 || Math.cos(a2) > 0.85) continue;
    const p1 = [Math.sin(a1) * R, 0.3 - Math.cos(a1) * R * 0.92] as const;
    const p2 = [Math.sin(a2) * R, 0.3 - Math.cos(a2) * R * 0.92] as const;
    addCannonTube(build, [p1[0], yTop, p1[1]], [p2[0], yTop, p2[1]], 0.04, COLOR.ironLight, 4);
    addCannonTube(build, [p1[0], 5.3, p1[1]], [p2[0], 5.3, p2[1]], 0.03, COLOR.ironLight, 4);
  }
}

function addCannonLadder(build: Build): void {
  for (const s of [-1, 1]) {
    addCannonTube(build, [s * 0.45, 0.9, 4.75], [s * 0.45, 4.7, 4.45], 0.05, COLOR.ironLight, 5);
  }
  for (let i = 0; i < 8; i++) {
    const y = 1.25 + i * 0.46;
    const z = 4.72 - i * 0.037;
    addCannonTube(build, [-0.45, y, z], [0.45, y, z], 0.035, COLOR.ironLight, 4);
  }
}

function addCannonBarrel(build: Build): void {
  build
    .box(2.6, 2.3, 1.2, COLOR.greyDark, 0, 0, -0.1, { c: 0.12 })
    .cyl(0.95, 1.2, 2.2, COLOR.iron, 0, 0, -1.5, { rx: -Math.PI / 2, seg: 16 })
    .cyl(0.62, 0.82, 4.6, COLOR.ironLight, 0, 0, -4.7, { rx: -Math.PI / 2, seg: 16 })
    .cyl(0.92, 0.92, 1.9, COLOR.greyDark, 0, 0, -7.2, { rx: -Math.PI / 2, seg: 16 })
    .cyl(0.5, 0.62, 3.4, COLOR.ironLight, 0, 0, -9.7, { rx: -Math.PI / 2, seg: 16 })
    .cyl(0.85, 0.64, 1.1, COLOR.greyDark, 0, 0, -11.4, { rx: -Math.PI / 2, seg: 16 })
    .cyl(0.88, 0.88, 0.22, COLOR.red, 0, 0, -10.78, { rx: -Math.PI / 2, seg: 16 })
    .cyl(0.52, 0.52, 0.3, COLOR.dark, 0, 0, -11.85, { rx: -Math.PI / 2, seg: 16 });
  for (const s of [-1, 1]) {
    addCannonTube(build, [s * 1.15, -0.8, -0.2], [s * 0.85, -0.55, -3.4], 0.24, COLOR.rust, 6);
  }
}

export function makeGateGun(scene: THREE.Scene, mats: WorldMaterials): WorldGun {
  const turret = new THREE.Group();
  const build = new Build();
  addCannonHull(build);
  build.mirror(side => addCannonSides(build, side));
  addCannonRangefinder(build);
  addCannonRailings(build);
  addCannonLadder(build);
  turret.add(build.mesh(mats.steelMat, mats.glow));
  const barrel = new THREE.Group();
  barrel.position.set(0, 3.35, -3.4);
  turret.add(barrel);
  const barrelBuild = new Build();
  addCannonBarrel(barrelBuild);
  barrel.add(barrelBuild.mesh(mats.steelMat, mats.glow));
  const maw = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 10), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  maw.position.z = -11.9;
  barrel.add(maw);
  turret.position.set(0, 20.6, GATE_Z - 5);
  turret.scale.setScalar(1.25);
  turret.rotation.y = Math.PI;
  scene.add(turret);
  return { turret, barrel, maw };
}

export function makeFarTown(scene: THREE.Scene, mats: WorldMaterials): THREE.Group {
  const build = new Build();
  const rng = createRng(21);
  const next = (): number => rng.next();
  for (let i = 0; i < 46; i++) {
    const x = (next() - 0.5) * 260;
    const height = 4 + next() * 9;
    const z = -next() * 40;
    const width = 5 + next() * 5;
    next();
    addHouse(build, {
      x,
      y: 0,
      z,
      w: width,
      d: 7,
      h: height,
      ry: (i % 7) * 0.12 - 0.36,
      wall: '#2b2a2c',
      roof: '#201f21',
      seed: i,
      faces: z > -14 ? 'front' : 'none',
    });
  }
  build.box(5, 26, 5, '#29282a', -26, 13, 4, { c: 0.05 });
  build.box(5.4, 14, 5.4, '#242325', -26, 32, 4, { taper: [0.03, 0.03], c: 0.02 });
  const town = build.mesh(mats.conc, mats.glow, false);
  town.position.set(0, -1, -395);
  scene.add(town);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 320).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1b1a14, roughness: 1, envMapIntensity: 0.4 }),
  );
  plane.position.set(0, -0.9, -425);
  scene.add(plane);
  return town;
}
