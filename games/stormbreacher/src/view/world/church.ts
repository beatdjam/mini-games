// The church of the second mission: broken walls, sandbags, dead trees and a village on fire.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { CHURCH_Z } from '../../data/field.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build } from '../geo.ts';
import { put } from './put.ts';
import type { WorldMaterials } from './types.ts';

const STONE = '#7b7264';
const STONE_DARK = '#5f574c';
const SAND_BAG_COLORS = [COLOR.sandbag, COLOR.sandbagLight, COLOR.sandbagDark];
const PIER_HEIGHTS = [3.4, 5.2, 7.8, 9.6, 10.4, 9.2, 6.6, 4.2, 2.6];
const CANDLES: [number, number][] = [
  [-6.2, 7.5],
  [6.2, 7.5],
  [0, 13],
];

function groundAt(x: number, z: number): number {
  return groundY(x, CHURCH_Z + z);
}

function addPier(build: Build, random: () => number, x: number, z: number, height: number, ry: number): void {
  build.box(1.3, height, 1.1, STONE, x, groundAt(x, z) + height / 2 - 0.3, CHURCH_Z + z, { ry, c: 0.08 });
  build.box(1.6, 0.5, 1.4, STONE_DARK, x, groundAt(x, z) + 0.2, CHURCH_Z + z, { ry, c: 0.06 });
  const capX = x + (random() - 0.5) * 0.3;
  build.box(1.0, 0.6, 0.8, STONE_DARK, capX, groundAt(x, z) + height - 0.2, CHURCH_Z + z, {
    ry: ry + 0.2,
    rz: 0.14,
    c: 0.05,
  });
}

function addChurchArc(build: Build, random: () => number): void {
  for (let i = 0; i < 9; i++) {
    const angle = -1.75 + i * 0.4375;
    const x = Math.sin(angle) * 9.5;
    const z = 9 + Math.cos(angle) * 7.5;
    const height = PIER_HEIGHTS[i];
    addPier(build, random, x, z, height, angle);
    if (i < 8 && i > 0) {
      const angle2 = angle + 0.219;
      const x2 = Math.sin(angle2) * 9.5;
      const z2 = 9 + Math.cos(angle2) * 7.5;
      build.box(3.1, 1.5, 0.7, STONE, x2, groundAt(x2, z2) + 0.5, CHURCH_Z + z2, {
        ry: angle2,
        c: 0.05,
      });
      if (i > 1 && i < 6) {
        for (const side of [-1, 1]) {
          build.box(
            0.35,
            2.9,
            0.4,
            STONE_DARK,
            x2 + Math.cos(angle2) * side * 0.62,
            groundAt(x2, z2) + height * 0.62,
            CHURCH_Z + z2 - Math.sin(angle2) * side * 0.62,
            { ry: angle2, rz: -side * 0.42, c: 0.04 },
          );
        }
      }
    }
  }
}

function addChurchCrossAndRubble(build: Build, random: () => number): void {
  build.box(0.35, 4.2, 0.35, '#3b2c20', 0, groundAt(0, 14) + 3.2, CHURCH_Z + 14.6, { c: 0.03 });
  build.box(2.1, 0.32, 0.32, '#3b2c20', 0, groundAt(0, 14) + 4.3, CHURCH_Z + 14.6, { c: 0.03 });
  for (let i = 0; i < 26; i++) {
    const x = (random() - 0.5) * 24;
    const z = 3 + random() * 13;
    if (Math.abs(x) < 6.5 && z < 12) continue;
    const width = 0.5 + random();
    const height = 0.4 + random() * 0.6;
    const depth = 0.5 + random();
    const boxRy = random() * 3;
    const boxRz = random() * 0.5;
    build.box(width, height, depth, STONE_DARK, x, groundAt(x, z) + 0.15, CHURCH_Z + z, {
      ry: boxRy,
      rz: boxRz,
      c: 0.06,
    });
  }
}

function addChurchSlabsAndCandles(build: Build): void {
  for (let i = 0; i < 8; i++) {
    const x = -4.4 + (i % 4) * 2.4 + 0.8;
    const z = 9 + (i % 2) * 1.6 + (i > 3 ? 3 : 0);
    build.box(0.75, 0.1, 2.0, '#8a8468', x - 0.8, groundAt(x, z) + 0.1, CHURCH_Z + z, { c: 0.03 });
  }
  for (const [x, z] of CANDLES) {
    build.cyl(0.05, 0.05, 2.1, COLOR.ironDark, x, groundAt(x, z) + 1, CHURCH_Z + z, { seg: 5 });
    build.box(0.3, 0.4, 0.3, COLOR.candle, x, groundAt(x, z) + 2.2, CHURCH_Z + z, { glow: 3.2, c: 0.04 });
    build.box(0.42, 0.08, 0.42, COLOR.ironDark, x, groundAt(x, z) + 2.46, CHURCH_Z + z, { c: 0.01 });
  }
}

function addChurchSandBags(build: Build): void {
  for (let i = 0; i < 15; i++) {
    const angle = -1.3 + i * 0.186;
    const x = Math.sin(angle) * 10.6;
    const z = 4.6 - Math.cos(angle) * 8.8;
    for (let k = 0; k < 2; k++) {
      for (const side of [-0.48, 0.48]) {
        build.box(
          0.95,
          0.36,
          0.55,
          SAND_BAG_COLORS[(i + k) % 3],
          x + Math.cos(angle) * side,
          groundAt(x, z) + 0.16 + k * 0.32,
          CHURCH_Z + z + Math.sin(angle) * side,
          { ry: -angle, c: 0.13 },
        );
      }
    }
  }
}

function addDeadTrees(build: Build, random: () => number): void {
  for (let i = 0; i < 24; i++) {
    const angle = (random() - 0.5) * 3;
    const dist = 21 + random() * 34;
    const x = Math.sin(angle) * dist;
    const z = -Math.cos(angle) * dist;
    const height = 2.5 + random() * 4;
    const leanX = (random() - 0.5) * 0.3;
    const leanZ = (random() - 0.5) * 0.4;
    build.cyl(0.1, 0.26, height, '#2c241d', x, groundAt(x, z) + height / 2 - 0.2, CHURCH_Z + z, {
      rx: leanX,
      rz: leanZ,
      seg: 6,
    });
    build.cyl(0.04, 0.1, 1.5, '#2c241d', x + 0.5, groundAt(x, z) + height * 0.7, CHURCH_Z + z, {
      rz: -0.9,
      seg: 5,
    });
  }
}

function addBurningVillage(scene: THREE.Scene, mats: WorldMaterials, random: () => number): void {
  const build = new Build();
  for (let i = 0; i < 26; i++) {
    const x = -95 + i * 7.6 + random() * 3;
    const height = 4 + random() * 7;
    const z = -78 - random() * 24;
    const width = 5 + random() * 4;
    build.box(width, height, 6, '#1d1b1c', x, height / 2, CHURCH_Z + z, { c: 0.05 });
    if (random() < 0.6) {
      const roofWidth = 4 + random() * 3;
      build.box(roofWidth, 2.4, 5, '#191718', x, height + 0.9, CHURCH_Z + z, {
        taper: [0.1, 1],
        c: 0.02,
      });
    }
    if (random() < 0.4) {
      build.box(1, 1.3, 0.2, '#ff7a30', x, height * 0.55, CHURCH_Z + z + 3.05, {
        glow: 2.2,
        c: 0.01,
      });
    }
  }
  put(scene, build.mesh(mats.conc, mats.glow, false), 0, 0, 0);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 420).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x14120e, roughness: 1, envMapIntensity: 0.3 }),
  );
  plane.position.set(0, -1.4, -800);
  scene.add(plane);
}

export function makeChurch(scene: THREE.Scene, mats: WorldMaterials, random: () => number): void {
  const build = new Build();
  addChurchArc(build, random);
  addChurchCrossAndRubble(build, random);
  addChurchSlabsAndCandles(build);
  addChurchSandBags(build);
  addDeadTrees(build, random);
  put(scene, build.mesh(mats.conc, mats.glow), 0, 0, 0);
  addBurningVillage(scene, mats, random);
}
