// Small helpers for turning joints. A limb's joint has its local -y along the limb and its local -z at the front.
import * as THREE from 'three';

export type P3 = readonly [number, number, number];
export const v3 = (p: P3): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
export const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
// 0 at a, 1 at b, soft at both ends; a may be the larger one
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
// 0 before a, 1 between b and c, 0 after d
export const plateau = (a: number, b: number, c: number, d: number, v: number): number =>
  smooth(a, b, v) * (1 - smooth(c, d, v));
// how far to go towards a target in this frame, at `rate` per second
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
export const wrapAngle = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

const bx = new THREE.Vector3();
const by = new THREE.Vector3();
const bz = new THREE.Vector3();
const basis = new THREE.Matrix4();
// The turn of a joint whose limb points along `down`, with its back (+z) as near to `back` as it can be.
export function limbTurn(down: THREE.Vector3, back: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  by.copy(down).normalize().negate();
  bz.copy(back).addScaledVector(by, -back.dot(by));
  if (bz.lengthSq() < 1e-8) bz.set(by.y, -by.x, 0.01).addScaledVector(by, -(0.01 * by.z));
  bz.normalize();
  bx.crossVectors(by, bz);
  return out.setFromRotationMatrix(basis.makeBasis(bx, by, bz));
}

const euler = new THREE.Euler();
export function turnOf(rx: number, ry: number, rz: number, out: THREE.Quaternion): THREE.Quaternion {
  return out.setFromEuler(euler.set(rx, ry, rz, 'YXZ'));
}

const MOST = 0.992; // of the full length: a limb never locks straight
const LEAST = 0.3; // and never folds closer than this
const toTarget = new THREE.Vector3();
const pole = new THREE.Vector3();
// An arm or a leg reaching for a point: the ways its two bones have to point, the joint between them towards `bend`.
export function bendTwoBones(
  from: THREE.Vector3,
  target: THREE.Vector3,
  upperLength: number,
  lowerLength: number,
  bend: THREE.Vector3,
  upperOut: THREE.Vector3,
  lowerOut: THREE.Vector3,
): void {
  const full = upperLength + lowerLength;
  toTarget.copy(target).sub(from);
  const reach = clamp(toTarget.length(), full * LEAST, full * MOST);
  toTarget.normalize();
  const along = (upperLength * upperLength + reach * reach - lowerLength * lowerLength) / (2 * reach);
  const aside = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
  pole.copy(bend).addScaledVector(toTarget, -bend.dot(toTarget)).normalize();
  upperOut.copy(toTarget).multiplyScalar(along).addScaledVector(pole, aside);
  lowerOut.copy(toTarget).multiplyScalar(reach).sub(upperOut).normalize();
  upperOut.normalize();
}
