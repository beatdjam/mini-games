// The Type 4 short rifle, modified: black steel and old wood, a lamp under the barrel, a paper charm on the receiver and
// a sacred rope around the fore-end. The joint `gun` is at the top of the grip; the barrel looks to -z, its sights are up.
import * as THREE from 'three';
import { TAG_RECT } from './atlas.ts';
import type { P3 } from './maths.ts';
import { GEAR } from './palette.ts';
import type { Rig } from './rig.ts';
import { KIND, type Look, type Sew } from './sew.ts';

export const MUZZLE_AT: P3 = [0, 0.047, -0.5];
export const TORCH_AT: P3 = [0, 0.002, -0.425];
export const SIGHT_Y = 0.118; // the line of sight above the joint
export const GRIP_AT: P3 = [0, -0.045, 0.012];
export const FORE_AT: P3 = [0, 0.012, -0.275];
export const MAG_AT: P3 = [0, 0.004, -0.105]; // where the top of the magazine sits
export const BUTT_AT: P3 = [0, 0.03, 0.235];
export const BOLT_AT: P3 = [-0.03, 0.062, -0.12];
export const SHIDE_AT: P3 = [-0.026, 0.02, -0.352];

const steel: Look = { color: GEAR.steel, rough: 0.38, metal: 0.75 };
const worn: Look = { color: GEAR.worn, rough: 0.32, metal: 0.85 };
const wood: Look = { color: GEAR.wood, rough: 0.45 };
const woodDark: Look = { color: GEAR.woodDark, rough: 0.5 };
const rubber: Look = { color: GEAR.rubber, rough: 0.7 };
const brass: Look = { color: GEAR.brass, rough: 0.35, metal: 0.9 };
const straw: Look = { color: GEAR.straw, rough: 0.95 };
const paper: Look = { color: GEAR.paper, rough: 0.8 };
const ALONG = Math.PI / 2;

export function sewRifle(sew: Sew, rig: Rig): void {
  const { gun, mag, shide } = rig;
  // receiver
  sew.box(gun, 0.04, 0.062, 0.215, steel, { y: 0.045, z: -0.065, r: 0.007 });
  sew.box(gun, 0.032, 0.03, 0.2, steel, { y: 0.006, z: -0.06, r: 0.006 });
  sew.box(gun, 0.022, 0.012, 0.34, worn, { y: 0.082, z: -0.12, r: 0.003 });
  for (let k = 0; k < 11; k++) sew.box(gun, 0.025, 0.007, 0.012, steel, { y: 0.09, z: -0.27 + k * 0.026, r: 0.002 });
  sew.box(gun, 0.006, 0.02, 0.06, worn, { x: 0.0205, y: 0.055, z: -0.1, r: 0.002 }); // ejection port
  sew.cyl(gun, 0.006, 0.006, 0.026, worn, { x: -0.03, y: 0.062, z: -0.12, rz: ALONG }); // bolt handle
  sew.ball(gun, 0.0085, steel, { x: -0.043, y: 0.062, z: -0.12 });
  // the well, the guard and the trigger
  sew.box(gun, 0.034, 0.03, 0.074, steel, { y: -0.012, z: -0.105, r: 0.005 });
  sew.tube(
    gun,
    [
      [0, -0.01, -0.062],
      [0, -0.036, -0.055],
      [0, -0.038, -0.022],
      [0, -0.012, -0.008],
    ],
    0.0035,
    steel,
  );
  sew.box(gun, 0.006, 0.022, 0.006, worn, { y: -0.018, z: -0.034, rx: 0.3, r: 0.002 });
  // the wooden grip and butt: one flowing piece
  const piece = (points: [number, number, number, number][], look: Look, nose = false) => {
    // y, z, half height, half width along the piece
    const curve = new THREE.CatmullRomCurve3(points.map(([y, z]) => new THREE.Vector3(0, y, z)));
    const size = new THREE.CatmullRomCurve3(points.map(([, , h, w]) => new THREE.Vector3(h, w, 0)));
    const at = new THREE.Vector3();
    const along = new THREE.Vector3();
    sew.surface(14, 18, true, look, (s, t, out) => {
      const a = s * Math.PI * 2;
      curve.getPoint(t, at);
      curve.getTangent(t, along);
      const [h, w] = size.getPoint(t).toArray();
      const end = t === 0 || t === 1 ? (nose ? 0.6 : 0.85) : 1;
      const sy = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.7) * h * end;
      const sx = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.7) * w * end;
      out.p.set(sx, at.y - along.z * -sy, at.z - along.y * sy);
      out.shade = 0.86 + 0.14 * Math.cos(a * 2);
      out.weights = [[gun, 1]];
    });
  };
  piece(
    [
      [0.046, 0.03, 0.026, 0.017],
      [0.045, 0.07, 0.02, 0.0165],
      [0.032, 0.13, 0.027, 0.018],
      [0.018, 0.19, 0.041, 0.0195],
      [0.01, 0.232, 0.05, 0.02],
    ],
    wood,
  );
  sew.box(gun, 0.04, 0.108, 0.014, rubber, { y: 0.009, z: 0.239, rx: -0.03 });
  sew.box(gun, 0.041, 0.018, 0.02, brass, { y: 0.03, z: 0.05, r: 0.004 });
  piece(
    [
      [0.0, -0.002, 0.018, 0.0165],
      [-0.035, 0.012, 0.0185, 0.0165],
      [-0.075, 0.028, 0.019, 0.0165],
      [-0.108, 0.04, 0.021, 0.018],
    ],
    woodDark,
  );
  // the wooden fore-end, held by two steel bands
  piece(
    [
      [0.036, -0.168, 0.026, 0.0215],
      [0.034, -0.23, 0.028, 0.0235],
      [0.036, -0.32, 0.026, 0.022],
      [0.04, -0.375, 0.022, 0.019],
    ],
    wood,
    true,
  );
  for (const z of [-0.176, -0.368]) sew.box(gun, 0.046, 0.055, 0.012, steel, { y: 0.037, z, r: 0.006 });
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++)
      sew.box(gun, 0.004, 0.007, 0.024, rubber, { x: s * 0.0222, y: 0.05, z: -0.215 - k * 0.034, r: 0.0015 });
  // barrel and brake
  sew.cyl(gun, 0.0095, 0.0105, 0.12, worn, { y: 0.047, z: -0.42, rx: ALONG });
  sew.cyl(gun, 0.0145, 0.0145, 0.052, steel, { y: 0.047, z: -0.474, rx: ALONG });
  for (const z of [-0.464, -0.482]) sew.cyl(gun, 0.0152, 0.0152, 0.006, rubber, { y: 0.047, z, rx: ALONG });
  // a small tube sight, and an iron post in front
  sew.box(gun, 0.026, 0.016, 0.05, steel, { y: 0.095, z: -0.09, r: 0.004 });
  sew.add(gun, new THREE.CylinderGeometry(0.0165, 0.0165, 0.062, 16, 1, true), steel, {
    y: SIGHT_Y,
    z: -0.09,
    rx: ALONG,
  });
  sew.add(gun, new THREE.TorusGeometry(0.0165, 0.0022, 6, 18), rubber, { y: SIGHT_Y, z: -0.121 });
  sew.add(gun, new THREE.TorusGeometry(0.0165, 0.0022, 6, 18), rubber, { y: SIGHT_Y, z: -0.059 });
  sew.box(gun, 0.006, 0.03, 0.01, steel, { y: 0.082, z: -0.385, r: 0.002 });
  // the lamp under the barrel
  sew.cyl(gun, 0.0125, 0.0125, 0.072, steel, { y: TORCH_AT[1], z: -0.385, rx: ALONG });
  sew.cyl(gun, 0.0175, 0.0135, 0.026, rubber, { y: TORCH_AT[1], z: -0.42, rx: -ALONG });
  sew.box(gun, 0.014, 0.024, 0.03, steel, { y: 0.02, z: -0.39, r: 0.004 });
  sew.cyl(
    gun,
    0.0145,
    0.0145,
    0.002,
    { color: GEAR.lens, rough: 0.15, kind: KIND.lens },
    { y: TORCH_AT[1], z: -0.4335, rx: ALONG },
  );
  // charms on both flanks of the receiver
  for (const s of [-1, 1])
    sew.sheet(
      gun,
      0.026,
      0.072,
      { color: '#ffffff', rough: 0.8 },
      { x: s * 0.0212, y: 0.043, z: -0.02, rx: s * ALONG, ry: s * ALONG, rz: 0 },
      TAG_RECT,
    );
  // the sacred rope: two strands twisted around the fore-end
  for (const strand of [0, Math.PI]) {
    const points: [number, number, number][] = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const w = a * 7 + strand;
      const r = 0.0275 + Math.cos(w) * 0.0032;
      points.push([Math.sin(a) * r * 0.92, 0.037 + Math.cos(a) * (r + 0.003), -0.35 + Math.sin(w) * 0.0032]);
    }
    sew.tube(gun, points, 0.0038, straw, 70, 5);
  }
  sew.ball(gun, 0.0085, straw, { x: -0.027, y: 0.026, z: -0.35 });
  let y = -0.014;
  for (let k = 0; k < 3; k++) {
    sew.sheet(shide, 0.018, 0.03, paper, {
      x: 0,
      y,
      z: k * 0.0085 - 0.008,
      ry: -Math.PI / 2 + (k % 2 ? 0.25 : -0.25),
      shade: k % 2 ? 0.85 : 1,
    });
    y -= 0.026;
  }
  // the magazine, with the colour of its rounds in two bands
  const curved = (k: number) => ({ y: -0.03 - k * 0.032, z: -0.0008 * k * k * 3 });
  for (let k = 0; k < 5; k++) sew.box(mag, 0.026, 0.037, 0.058, steel, { ...curved(k), rx: k * 0.035, r: 0.005 });
  sew.box(mag, 0.0285, 0.012, 0.0605, { color: '#ffffff', rough: 0.5, kind: KIND.ammo }, { ...curved(2.6), rx: 0.09 });
  sew.box(mag, 0.0285, 0.012, 0.0605, { color: '#ffffff', rough: 0.5, kind: KIND.ammo }, { ...curved(3.3), rx: 0.115 });
  sew.box(mag, 0.031, 0.01, 0.064, rubber, { ...curved(4.55), rx: 0.16, r: 0.003 });
}
