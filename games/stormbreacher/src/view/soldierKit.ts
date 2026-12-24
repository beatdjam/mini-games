// What the men wear and carry, built from boxes and tubes: a helmet, a plate carrier with its pack, and a rifle.
// The shapes follow a model the author made with Muse, cut down for 24 men on screen. Metres; the front is +z, and each
// piece has its origin at the bone it hangs on.
import * as THREE from 'three';
import { Build } from './geo.ts';

export interface SoldierKit {
  helmet: THREE.BufferGeometry; // at the middle of the head
  carrier: THREE.BufferGeometry; // vest and pack, at the upper spine
  rifle: THREE.BufferGeometry; // at the receiver; the muzzle is -z
}
type Point = [number, number, number];

const CLOTH = {
  vest: '#47492f',
  dark: '#2d3322',
  helmet: '#3f4a33',
  pack: '#434a35',
  pouch: '#565136',
  paleSpot: '#6f6749',
  darkSpot: '#262c1f',
  patch: '#9c9068',
  red: '#8a332a',
};
const METAL = { black: '#232527', grey: '#33373a', gun: '#3a3f42', lens: '#1d3a3a' };

const tube = (points: Point[], r: number, steps: number): THREE.BufferGeometry =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), steps, r, 5);
// a flat blot of camouflage lying on a surface
const spot = (r: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 7, 5).scale(1.25, 0.8, 0.32);

function solidOf(build: Build): THREE.BufferGeometry {
  const { solid } = build.geos();
  if (!solid) throw new Error('a part of the kit has no shape');
  return solid;
}

function helmet(): THREE.BufferGeometry {
  const b = new Build();
  b.add(
    new THREE.SphereGeometry(0.148, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(1, 0.84, 1.09),
    CLOTH.helmet,
    0,
    0,
    0,
  );
  b.add(new THREE.TorusGeometry(0.142, 0.017, 5, 18), CLOTH.dark, 0, -0.032, 0, { rx: Math.PI / 2 });
  b.box(0.055, 0.06, 0.03, METAL.black, 0, 0.015, 0.16); // night vision mount
  b.box(0.11, 0.09, 0.045, CLOTH.pouch, 0, -0.015, -0.143);
  b.mirror(s => {
    b.box(0.025, 0.045, 0.13, METAL.grey, s * 0.148, -0.015, 0.002);
    b.cyl(0.048, 0.048, 0.038, METAL.black, s * 0.125, -0.065, 0.012, { rz: Math.PI / 2, seg: 9 }); // ear cups
  });
  b.add(spot(0.042), CLOTH.paleSpot, 0.07, 0.08, 0.097);
  b.add(spot(0.038), CLOTH.darkSpot, -0.085, 0.05, 0.072);
  return solidOf(b);
}

function vest(b: Build): void {
  b.box(0.365, 0.41, 0.065, CLOTH.vest, 0, 0, 0.145, { rx: -0.04 });
  b.box(0.365, 0.41, 0.065, CLOTH.vest, 0, 0, -0.145, { rx: 0.04 });
  b.mirror(s => {
    b.box(0.065, 0.26, 0.25, CLOTH.vest, s * 0.215, -0.055, 0);
    b.box(0.1, 0.055, 0.27, CLOTH.vest, s * 0.135, 0.22, 0);
    b.box(0.115, 0.04, 0.16, CLOTH.pouch, s * 0.135, 0.25, 0.02);
  });
  for (const y of [0.17, 0.11, 0.05]) b.box(0.33, 0.024, 0.016, CLOTH.dark, 0, y, 0.183);
  b.box(0.21, 0.115, 0.045, CLOTH.pouch, -0.045, 0.14, 0.2);
  b.box(0.1, 0.055, 0.012, CLOTH.patch, -0.045, 0.145, 0.228);
  for (const x of [-0.125, 0, 0.125]) {
    b.box(0.105, 0.19, 0.065, CLOTH.pouch, x, -0.1, 0.2);
    b.box(0.105, 0.055, 0.07, CLOTH.dark, x, 0.01, 0.2);
  }
  // the radio on one side, the first-aid pouch on the other
  b.box(0.075, 0.2, 0.13, CLOTH.pouch, 0.27, -0.005, 0.07);
  b.box(0.05, 0.07, 0.09, METAL.black, 0.27, 0.125, 0.07);
  b.cyl(0.006, 0.006, 0.4, METAL.black, 0.305, 0.355, 0.015, { rz: -0.12, rx: -0.12, seg: 4 });
  b.box(0.075, 0.16, 0.15, CLOTH.pouch, -0.27, -0.045, 0.02);
  b.cyl(0.024, 0.024, 0.1, CLOTH.red, -0.195, 0.1, 0.175, { rz: 0.15, seg: 7 });
}
function pack(b: Build): void {
  b.box(0.39, 0.5, 0.21, CLOTH.pack, 0, -0.035, -0.275);
  b.box(0.37, 0.13, 0.21, CLOTH.dark, 0, 0.24, -0.275);
  b.box(0.27, 0.32, 0.065, CLOTH.pouch, 0, -0.065, -0.4);
  b.box(0.27, 0.06, 0.07, CLOTH.dark, 0, 0.115, -0.4);
  b.mirror(s => {
    b.box(0.1, 0.3, 0.17, CLOTH.pouch, s * 0.25, -0.105, -0.27);
    b.box(0.045, 0.52, 0.015, CLOTH.dark, s * 0.11, -0.035, -0.39);
    b.add(new THREE.TorusGeometry(0.078, 0.012, 4, 10), CLOTH.pouch, s * 0.13, 0.37, -0.275, { ry: Math.PI / 2 });
  });
  b.cyl(0.075, 0.075, 0.42, CLOTH.dark, 0, 0.37, -0.275, { rz: Math.PI / 2, seg: 10 }); // bedroll
  b.add(spot(0.055), CLOTH.paleSpot, 0.1, 0.055, -0.438);
  b.add(spot(0.048), CLOTH.darkSpot, -0.09, -0.165, -0.438);
  const hose: Point[] = [
    [-0.14, 0.225, -0.32],
    [-0.24, 0.295, -0.14],
    [-0.22, 0.245, 0.07],
    [-0.16, 0.095, 0.2],
  ];
  b.add(tube(hose, 0.014, 10), CLOTH.dark, 0, 0, 0);
}
const PACK_SIZE = 0.78; // smaller than the model's, so the man is seen before his load
const PACK_IN = -0.05;
function joined(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const both = [a, b].flatMap(g => Array.from(g.attributes[name].array));
    out.setAttribute(name, new THREE.Float32BufferAttribute(both, 3));
  }
  return out;
}
function carrier(): THREE.BufferGeometry {
  const worn = new Build();
  vest(worn);
  const carried = new Build();
  pack(carried);
  const load = solidOf(carried).scale(PACK_SIZE, PACK_SIZE, PACK_SIZE);
  return joined(solidOf(worn), load.translate(0, 0, PACK_IN));
}

const RIFLE_SIZE = 0.82;
function rifle(): THREE.BufferGeometry {
  const along = { rx: Math.PI / 2 };
  const b = new Build();
  b.box(0.055, 0.095, 0.34, METAL.black, 0, 0, 0);
  b.box(0.04, 0.028, 0.34, METAL.gun, 0, 0.062, 0.02);
  b.cyl(0.04, 0.04, 0.31, METAL.grey, 0, 0.005, 0.315, { ...along, seg: 8 });
  b.cyl(0.014, 0.014, 0.24, METAL.gun, 0, 0.01, 0.56, { ...along, seg: 6 });
  b.cyl(0.021, 0.021, 0.075, METAL.black, 0, 0.01, 0.7, { ...along, seg: 6 });
  b.box(0.035, 0.075, 0.04, METAL.black, 0, 0.045, 0.46);
  b.box(0.04, 0.11, 0.05, METAL.black, 0, -0.095, 0.35, { rx: 0.28 });
  b.box(0.052, 0.09, 0.095, METAL.black, 0, 0.12, 0.03); // sight
  b.cyl(0.021, 0.021, 0.012, METAL.lens, 0, 0.135, 0.082, { ...along, seg: 8 });
  b.cyl(0.02, 0.02, 0.17, METAL.gun, 0, 0.015, -0.245, { ...along, seg: 6 });
  b.box(0.052, 0.135, 0.2, METAL.grey, 0, -0.025, -0.375, { rx: -0.06 });
  b.box(0.046, 0.135, 0.062, METAL.black, 0, -0.115, -0.105, { rx: 0.38 });
  b.box(0.046, 0.2, 0.078, METAL.grey, 0, -0.165, 0.055, { rx: -0.16 });
  b.box(0.046, 0.1, 0.078, METAL.grey, 0, -0.285, 0.085, { rx: -0.34 });
  const sling: Point[] = [
    [0.035, -0.01, -0.42],
    [0.11, -0.24, -0.16],
    [0.11, -0.28, 0.14],
    [0.035, -0.03, 0.44],
  ];
  b.add(tube(sling, 0.011, 8), CLOTH.pouch, 0, 0, 0);
  return solidOf(b).rotateY(Math.PI).scale(RIFLE_SIZE, RIFLE_SIZE, RIFLE_SIZE);
}

export const createSoldierKit = (): SoldierKit => ({ helmet: helmet(), carrier: carrier(), rifle: rifle() });
