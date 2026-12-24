// The fortress over the gate, the great gun and the country behind them.
import * as THREE from 'three';
import { createRng } from '@engine/core/index.ts';
import { GATE_Z } from '../../data/field.ts';
import { battery as gunBattery } from '../foeModels.ts';
import { Build } from '../geo.ts';
import { put } from './put.ts';
import type { WorldGun, WorldMaterials } from './types.ts';

const STONE_LIGHT = '#55564f';
const STONE_MID = '#44453f';
const STONE_DARK = '#33342f';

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

export function makeGateGun(scene: THREE.Scene, mats: WorldMaterials): WorldGun {
  const battery = gunBattery(mats.steelMat, mats.glow);
  const turret = battery.turret;
  const parent = turret.parent;
  if (parent) parent.remove(turret);
  turret.position.set(0, 20.6, GATE_Z - 5);
  turret.scale.setScalar(1.25);
  turret.rotation.y = Math.PI;
  battery.gun.rotation.x = 0;
  scene.add(turret);
  return { turret, barrel: battery.gun, maw: battery.maw };
}

export function makeFarTown(scene: THREE.Scene, mats: WorldMaterials): THREE.Group {
  const build = new Build();
  const rng = createRng(21);
  const next = (): number => rng.next();
  for (let i = 0; i < 46; i++) {
    const x = (next() - 0.5) * 260;
    const height = 4 + next() * 9;
    const z = -next() * 40;
    const width = 5 + next() * 8;
    build.box(width, height, 6, '#2b2a2c', x, height / 2, z, { c: 0.05 });
    const topWidth = 4 + next() * 6;
    build.box(topWidth, 2.6, 5, '#262527', x, height + 1, z, { taper: [0.15, 1], c: 0.02 });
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
