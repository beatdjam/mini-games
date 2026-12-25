// Things that lie and stand about in several places: sandbags and dead trees. No two of a row are quite the same.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import type { Build } from '../geo.ts';

const BAG_COLORS = [COLOR.sandbag, COLOR.sandbagLight, COLOR.sandbagDark];
export const BAG = { long: 1.06, high: 0.36, deep: 0.56 };
// 0..1, always the same for the same place
const chance = (x: number, z: number, n: number): number => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
// a sack, or anything soft and full: a ball pressed almost into a box, sagging in the middle
export function sack(long: number, high: number, deep: number, sag: number): THREE.BufferGeometry {
  const shape = new THREE.SphereGeometry(1, 8, 4);
  const at = shape.attributes.position;
  const press = (v: number, by: number): number => Math.sign(v) * Math.abs(v) ** by;
  for (let i = 0; i < at.count; i++) {
    const x = press(at.getX(i), 0.5);
    const y = press(at.getY(i), 0.62) * (1 - sag * (1 - x * x));
    at.setXYZ(i, (x * long) / 2, (y * high) / 2, (press(at.getZ(i), 0.6) * deep) / 2);
  }
  return shape;
}
// `y`: where its middle is; `ry` 0 lays it along x
export function addSandbag(b: Build, x: number, y: number, z: number, ry: number, n: number): void {
  const long = BAG.long * (0.94 + chance(x, z, n) * 0.12);
  const deep = BAG.deep * (0.92 + chance(x, z, n + 1) * 0.16);
  const shape = sack(long, BAG.high * 1.08, deep, 0.06 + chance(x, z, n + 2) * 0.16);
  b.add(shape, BAG_COLORS[Math.floor(chance(x, z, n + 3) * 3)], x, y, z, {
    ry: ry + (chance(x, z, n + 4) - 0.5) * 0.22,
    rz: (chance(x, z, n + 5) - 0.5) * 0.1,
  });
}

const BARK = '#2c241d';
const UP = new THREE.Vector3(0, 1, 0);
// a tree the shells have stripped: a bent trunk that ends in splinters, and a few forked limbs
export function addDeadTree(b: Build, x: number, y: number, z: number, height: number): void {
  const pick = (n: number): number => chance(x, z, n);
  const limb = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number): void => {
    const way = to.clone().sub(from);
    const shape = new THREE.CylinderGeometry(r1, r0, way.length(), 5, 1, true);
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, way.normalize());
    shape.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(turn));
    b.add(shape, BARK, (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  };
  const lean = (n: number, by: number): number => (pick(n) - 0.5) * by;
  const root = new THREE.Vector3(x, y - 0.3, z);
  const bend = new THREE.Vector3(x + lean(1, 0.7), y + height * 0.55, z + lean(2, 0.7));
  const top = new THREE.Vector3(bend.x + lean(3, 1.1), y + height, bend.z + lean(4, 0.9));
  limb(root, bend, 0.27, 0.17);
  limb(bend, top, 0.17, 0.03);
  const limbs = 3 + Math.floor(pick(5) * 2);
  for (let i = 0; i < limbs; i++) {
    const up = 0.1 + (0.75 * (i + pick(6 + i))) / limbs;
    const from = bend.clone().lerp(top, up);
    const turn = i * 2.3 + pick(12 + i) * 1.6;
    const long = (1 - up * 0.6) * (0.9 + pick(18 + i) * 0.9);
    const elbow = from.clone().add(new THREE.Vector3(Math.cos(turn) * long, long * 0.45, Math.sin(turn) * long));
    limb(from, elbow, 0.085, 0.045);
    limb(
      elbow,
      elbow.clone().add(new THREE.Vector3(Math.cos(turn + 0.7) * 0.4, 0.55, Math.sin(turn + 0.7) * 0.4)),
      0.045,
      0.012,
    );
  }
}
