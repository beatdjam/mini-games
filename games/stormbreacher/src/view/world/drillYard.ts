// The drill yard behind the lines: a practice wall with a crack, an old field gun, lamps and tents.
import { COLOR } from '../../data/colors.ts';
import * as THREE from 'three';
import { DRILL } from '../../data/field.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build } from '../geo.ts';
import { put } from './put.ts';
import type { DrillYard, WorldMaterials } from './types.ts';

const WOOD = COLOR.wood;
const CANVAS = COLOR.canvas;

function addLamps(b: Build): void {
  for (const z of [6, -14, -52, -78])
    b.mirror(s => {
      const x = s * 19;
      const y = groundY(x, DRILL.mechZ + z);
      b.cyl(0.09, 0.12, 6, COLOR.ironDark, x, y + 3, DRILL.mechZ + z, { seg: 6 });
      b.box(1.1, 0.5, 0.4, '#ffdca0', x - s * 0.3, y + 5.9, DRILL.mechZ + z, {
        ry: s * 0.6,
        rx: 0.4,
        glow: 3.4,
        c: 0.05,
      });
    });
}
function addTents(b: Build): void {
  for (let i = 0; i < 5; i++) {
    const x = (i % 2 ? 1 : -1) * (27 + (i % 3));
    const z = DRILL.mechZ + 8 - i * 9;
    const y = groundY(x, z);
    b.box(5, 2.6, 6.5, CANVAS, x, y + 1.1, z, { taper: [0.12, 0.96], c: 0.05 });
    b.box(1.1, 1.8, 0.1, COLOR.candle, x, y + 0.8, z + 3.3, { taper: [0.3, 1], glow: 0.9, c: 0.01 });
  }
}
function addStores(b: Build): void {
  for (let i = 0; i < 14; i++) {
    const x = (i % 2 ? 1 : -1) * (13 + ((i * 7) % 5));
    const z = DRILL.mechZ + 9 - ((i * 5) % 26);
    b.box(1.5, 0.9, 1, i % 3 ? WOOD : '#4c5340', x, groundY(x, z) + 0.45, z, { ry: i * 0.7, c: 0.05 });
  }
}
function fieldGun(mats: WorldMaterials): { root: THREE.Group; barrel: THREE.Group; maw: DrillYard['maw'] } {
  const root = new THREE.Group();
  const carriage = new Build()
    .box(3, 2.2, 0.25, '#4b5241', 0, 1.7, 0.9, { rx: -0.15, c: 0.05 })
    .box(0.5, 0.45, 4.6, '#3a4034', 0.7, 0.8, -1.8, { rx: 0.18, ry: 0.1 })
    .box(0.5, 0.45, 4.6, '#3a4034', -0.7, 0.8, -1.8, { rx: 0.18, ry: -0.1 })
    .box(1.2, 0.6, 1.2, '#3a4034', 0, 1.3, 0);
  carriage.mirror(s => carriage.cyl(1.05, 1.05, 0.3, '#2a2d2b', s * 1.7, 1.05, 0, { rz: Math.PI / 2, seg: 14 }));
  root.add(carriage.mesh(mats.steelMat, mats.glow));
  const barrel = new THREE.Group();
  barrel.position.set(0, 2, 0.4);
  barrel.add(
    new Build()
      .cyl(0.3, 0.42, 5.4, '#33383c', 0, 0, 2.6, { rx: Math.PI / 2, seg: 14 })
      .cyl(0.46, 0.46, 0.7, '#2a2d30', 0, 0, 5.2, { rx: Math.PI / 2, seg: 14 })
      .mesh(mats.steelMat, mats.glow),
  );
  const maw = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  maw.position.z = 5.6;
  barrel.add(maw);
  root.add(barrel);
  return { root, barrel, maw };
}
export function makeDrillYard(scene: THREE.Scene, mats: WorldMaterials): DrillYard {
  const b = new Build();
  addLamps(b);
  addTents(b);
  addStores(b);
  put(scene, b.mesh(mats.steelMat, mats.glow), 0, 0, 0);
  const { root, barrel, maw } = fieldGun(mats);
  root.scale.setScalar(1.7);
  put(scene, root, 0, DRILL.cannonZ);
  return { barrel, maw };
}
