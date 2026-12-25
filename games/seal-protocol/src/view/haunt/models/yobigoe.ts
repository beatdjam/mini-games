// Yobigoe, "the calling voice": a stooping thing without eyes. Its ears are as large as shields, its face is split from
// the brow to the breast by the mouth it calls with, and a cape of telephone cords drags behind it, receivers and all.
// Only its shape is here; what it does is in ../yobigoe.ts.
import * as THREE from 'three';
import { lerp, SIDES } from '../look.ts';
import { Rig, type BoneDef } from '../rig.ts';
import {
  box,
  carved,
  Clay,
  egg,
  limb,
  noise3,
  paint,
  ring,
  Sculpt,
  smooth,
  turned,
  type Shape,
  type V3,
} from '../sculpt.ts';
import type { Model } from '../body.ts';

const TALL = 2.05;
const HIDE = paint([0.034, 0.031, 0.031], 0.5);
const PALE = paint([0.17, 0.15, 0.135], 0.42);
const EAR = paint([0.15, 0.115, 0.1], 0.48, 0, 1);
const HOLLOW = paint([0.012, 0.007, 0.007], 0.5, 0, 0.2);
const LIP = paint([0.095, 0.048, 0.044], 0.32);
const THROAT = paint([0.02, 0.004, 0.004], 0.3, 0, 0, 1);
const NAIL = paint([0.03, 0.028, 0.026], 0.3);
const PHONE = paint([0.012, 0.012, 0.013], 0.22);

const PHONES = 5;
const BONES: BoneDef[] = [
  { name: 'hips', parent: null, at: [0, 0.86, 0.36] },
  { name: 'spine', parent: 'hips', at: [0, 1.04, 0.14] },
  { name: 'chest', parent: 'spine', at: [0, 1.17, -0.12] },
  { name: 'neck1', parent: 'chest', at: [0, 1.24, -0.36] },
  { name: 'neck2', parent: 'neck1', at: [0, 1.42, -0.5] },
  { name: 'head', parent: 'neck2', at: [0, 1.58, -0.58] },
];
for (const [s, k] of SIDES) {
  BONES.push(
    { name: `ear${s}`, parent: 'head', at: [0.075 * k, 1.66, -0.58] },
    { name: `lipA${s}`, parent: 'head', at: [0.03 * k, 1.62, -0.7] },
    { name: `lipB${s}`, parent: 'neck2', at: [0.03 * k, 1.4, -0.58] },
    { name: `arm${s}`, parent: 'chest', at: [0.19 * k, 1.17, -0.2] },
    { name: `fore${s}`, parent: `arm${s}`, at: [0.44 * k, 0.72, -0.06] },
    { name: `hand${s}`, parent: `fore${s}`, at: [0.4 * k, 0.07, -0.42] },
    { name: `leg${s}`, parent: 'hips', at: [0.11 * k, 0.84, 0.36] },
    { name: `shin${s}`, parent: `leg${s}`, at: [0.25 * k, 0.5, 0.04] },
    { name: `foot${s}`, parent: `shin${s}`, at: [0.2 * k, 0.07, 0.42] },
  );
}
for (let i = 0; i < PHONES; i++) BONES.push({ name: `phone${i}`, parent: null, at: [0, 0, 1 + i * 0.3] });
const rig0 = new Rig(BONES);
const b = (name: string): number => rig0.bone(name);

// the split, from the brow down to the breast
const SPLIT: V3[] = [
  [0, 1.735, -0.655],
  [0, 1.64, -0.705],
  [0, 1.53, -0.68],
  [0, 1.4, -0.6],
  [0, 1.24, -0.475],
  [0, 1.1, -0.375],
];

function body(clay: Clay): void {
  const s = new Sculpt();
  const ribs = (_x: number, y: number, z: number): number => Math.sin((z * 0.9 + y * 0.45) * 62) * 0.0045;
  s.add(egg([0, 0.87, 0.36], [0.135, 0.12, 0.15]), HIDE, b('hips'), 0.05);
  s.add(limb([0, 0.92, 0.3], [0, 1.1, 0.06], 0.095, 0.11), HIDE, b('spine'), 0.09);
  s.add(carved(turned(egg([0, 1.12, -0.12], [0.175, 0.15, 0.24]), 0.42, 0, 0), ribs, 0.01), HIDE, b('chest'), 0.07);
  // the knuckles of the back
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const at: V3 = [0, lerp(1.0, 1.31, smooth(0, 0.75, t)), lerp(0.42, -0.3, t)];
    s.add(egg(at, [0.02, 0.022, 0.026]), HIDE, t < 0.3 ? b('hips') : t < 0.55 ? b('spine') : b('chest'), 0.03);
  }
  for (const [side, k] of SIDES) {
    const shoulder: V3 = [0.19 * k, 1.17, -0.2];
    const elbow: V3 = [0.44 * k, 0.72, -0.06];
    const wrist: V3 = [0.4 * k, 0.09, -0.4];
    s.add(egg(shoulder, [0.075, 0.07, 0.08]), HIDE, b(`arm${side}`), 0.06);
    s.add(limb(shoulder, elbow, 0.04, 0.027), HIDE, b(`arm${side}`), 0.03);
    s.add(egg(elbow, [0.034, 0.046, 0.036]), HIDE, b(`fore${side}`), 0.05);
    s.add(limb([0.24 * k, 1.05, -0.17], [0.38 * k, 0.84, -0.08], 0.05, 0.02), HIDE, b(`arm${side}`), 0.06);
    s.add(limb([0.435 * k, 0.62, -0.1], [0.415 * k, 0.32, -0.26], 0.04, 0.012), HIDE, b(`fore${side}`), 0.05);
    s.add(limb(elbow, wrist, 0.028, 0.019), HIDE, b(`fore${side}`), 0.03);
    const hip: V3 = [0.11 * k, 0.84, 0.36];
    const knee: V3 = [0.25 * k, 0.5, 0.04];
    const ankle: V3 = [0.2 * k, 0.09, 0.42];
    s.add(limb(hip, knee, 0.075, 0.044), HIDE, b(`leg${side}`), 0.05);
    s.add(egg(knee, [0.042, 0.055, 0.05]), HIDE, b(`shin${side}`), 0.03);
    s.add(limb(knee, ankle, 0.043, 0.024), HIDE, b(`shin${side}`), 0.03);
    s.add(limb(ankle, [0.21 * k, 0.025, 0.22], 0.03, 0.022), HIDE, b(`foot${side}`), 0.03);
  }
  clay.press(s, { min: [-0.56, -0.01, -0.55], max: [0.56, 1.45, 0.58], cell: 0.017 });
  for (const [side, k] of SIDES) {
    const h = new Sculpt();
    h.add(limb([0.405 * k, 0.16, -0.36], [0.4 * k, 0.06, -0.43], 0.0225, 0.026), HIDE, b(`hand${side}`), 0.02);
    h.add(egg([0.4 * k, 0.04, -0.47], [0.052, 0.024, 0.06]), HIDE, b(`hand${side}`), 0.03);
    for (let i = 0; i < 5; i++) {
      const w = (i - 2) * 0.42 + (i === 0 ? -0.35 : 0);
      const long = [0.13, 0.2, 0.22, 0.2, 0.15][i];
      const from: V3 = [(0.4 + Math.sin(w) * 0.04) * k, 0.035, -0.49 - Math.cos(w) * 0.02];
      const mid: V3 = [(0.4 + Math.sin(w) * (0.04 + long * 0.5)) * k, 0.052, -0.48 - Math.cos(w) * (0.02 + long * 0.5)];
      const tip: V3 = [(0.4 + Math.sin(w) * (0.04 + long)) * k, 0.008, -0.48 - Math.cos(w) * (0.02 + long)];
      h.add(limb(from, mid, 0.0125, 0.0105), HIDE, b(`hand${side}`), 0.014);
      h.add(limb(mid, tip, 0.0115, 0.0065), i % 2 ? HIDE : HIDE, b(`hand${side}`), 0.006);
      h.add(egg(tip, [0.007, 0.006, 0.014]), NAIL, b(`hand${side}`), 0.004);
    }
    clay.press(h, { min: [0.4 * k - 0.27, -0.005, -0.74], max: [0.4 * k + 0.27, 0.2, -0.33], cell: 0.0068 }, 0.01);
  }
}

function headAndThroat(clay: Clay): void {
  const s = new Sculpt();
  const rings = (_x: number, y: number, z: number): number => Math.sin((y * 0.75 - z * 0.62) * 190) * 0.003;
  s.add(carved(limb([0, 1.17, -0.28], [0, 1.42, -0.5], 0.088, 0.066), rings, 0.006), HIDE, b('neck1'), 0.04);
  s.add(carved(limb([0, 1.42, -0.5], [0, 1.58, -0.57], 0.066, 0.064), rings, 0.006), HIDE, b('neck2'), 0.03);
  s.add(egg([0, 1.665, -0.59], [0.083, 0.112, 0.108]), PALE, b('head'), 0.05);
  s.add(limb([0, 1.6, -0.62], [0, 1.52, -0.625], 0.062, 0.048), PALE, b('head'), 0.04);
  // where the eyes would be there is only a dent, grown over
  for (const [, k] of SIDES) s.carve(egg([0.05 * k, 1.688, -0.705], [0.026, 0.02, 0.026]), 0.03);
  for (let i = 0; i < SPLIT.length - 1; i++) {
    const wide = [0.02, 0.034, 0.042, 0.042, 0.024, 0.008];
    const [p, q] = [SPLIT[i], SPLIT[i + 1]];
    s.carve(
      carved(limb(p, q, wide[i], wide[i + 1]), (_x, y, z) => Math.sin((y - z) * 170) * 0.003, 0.004),
      0.008,
      THROAT,
    );
  }
  // the lips lie wide open in the clay; the bones close them
  for (const [side, k] of SIDES) {
    for (let i = 0; i < SPLIT.length - 1; i++) {
      const wide = [0.012, 0.038, 0.046, 0.046, 0.03, 0.006];
      const [p, q] = [SPLIT[i], SPLIT[i + 1]];
      const lump: Shape = carved(
        limb([wide[i] * k, p[1], p[2] - 0.004], [wide[i + 1] * k, q[1], q[2] - 0.004], 0.0125, 0.0125),
        (_x, y, z) => Math.sin((y * 1.3 - z) * 240) * 0.0014,
        0.002,
      );
      s.add(
        lump,
        LIP,
        (_x, y, _z, add) => {
          const t = smooth(1.56, 1.46, y);
          const low = smooth(1.32, 1.16, y);
          add(b(`lipA${side}`), 1 - t);
          add(b(`lipB${side}`), t * (1 - low));
          add(b('neck1'), low);
        },
        0.01,
      );
    }
  }
  clay.press(s, { min: [-0.14, 1.04, -0.78], max: [0.14, 1.8, -0.22], cell: 0.0074 }, 0.01);

  for (const [side, k] of SIDES) {
    const e = new Sculpt();
    const c: V3 = [0.27 * k, 1.72, -0.6];
    const tilt = (shape: Shape): Shape => turned(shape, 0, 0.72 * k, -0.3 * k);
    const fold = (x: number, y: number, z: number): number => (noise3(x * 13, y * 13, z * 13) - 0.5) * 0.012;
    e.add(limb([0.06 * k, 1.665, -0.575], [0.17 * k, 1.68, -0.58], 0.042, 0.04), HIDE, b('head'), 0.05);
    e.add(carved(tilt(egg(c, [0.185, 0.275, 0.07])), fold, 0.012), EAR, b(`ear${side}`), 0.05);
    e.carve(carved(tilt(egg([c[0], c[1] + 0.01, c[2] - 0.062], [0.155, 0.242, 0.088])), fold, 0.012), 0.02, EAR);
    e.add(carved(tilt(ring([c[0], c[1], c[2] - 0.03], 0.168, 0.0165, 1.47)), fold, 0.012), EAR, b(`ear${side}`), 0.02);
    // the inner ridges run round towards the hole, as in any ear
    e.add(
      tilt(halfRing([c[0] - 0.018 * k, c[1] + 0.02, c[2] - 0.012], 0.103, 0.0145, 1.62, k)),
      EAR,
      b(`ear${side}`),
      0.03,
    );
    // and the shell round the hole runs out into the back of the rim
    e.add(
      limb([c[0] - 0.12 * k, c[1] + 0.01, c[2] - 0.02], [c[0] + 0.03 * k, c[1] + 0.0, c[2] + 0.006], 0.013, 0.008),
      EAR,
      b(`ear${side}`),
      0.035,
    );
    e.carve(
      turned(egg([c[0] - 0.075 * k, c[1] - 0.075, c[2] - 0.0], [0.03, 0.075, 0.07]), 0, 0, -0.35 * k),
      0.045,
      HOLLOW,
    );
    e.add(egg([c[0] - 0.105 * k, c[1] - 0.05, c[2] - 0.035], [0.022, 0.034, 0.02]), EAR, b(`ear${side}`), 0.03);
    // a lobe pulled long by its own weight
    e.add(
      limb([c[0] - 0.045 * k, c[1] - 0.24, c[2] - 0.02], [c[0] - 0.07 * k, c[1] - 0.39, c[2] - 0.02], 0.036, 0.021),
      EAR,
      b(`ear${side}`),
      0.05,
    );
    clay.press(
      e,
      {
        min: [Math.min(0.03 * k, 0.56 * k), 1.28, -0.76],
        max: [Math.max(0.03 * k, 0.56 * k), 2.06, -0.46],
        cell: 0.0112,
      },
      0.02,
    );
  }
}
function halfRing(c: V3, radius: number, thick: number, tall: number, k: number): Shape {
  return {
    f: (x, y, z) => {
      const px = (x - c[0]) * k;
      const py = (y - c[1]) / tall;
      const w = Math.min(1.35, Math.max(-1.7, Math.atan2(py, px)));
      return Math.hypot(px - Math.cos(w) * radius, py - Math.sin(w) * radius, z - c[2]) - thick;
    },
    c,
    r: (radius + thick) * tall,
  };
}
function phones(clay: Clay): void {
  for (let i = 0; i < PHONES; i++) {
    const s = new Sculpt();
    const z = 1 + i * 0.3;
    const bone = b(`phone${i}`);
    const grip = carved(
      limb([0, -0.05, z + 0.03], [0, -0.19, z + 0.03], 0.0165),
      (_x, y) => -smooth(0, 0.07, Math.abs(y + 0.12)) * 0.004,
      0.005,
    );
    s.add(grip, PHONE, bone, 0.02);
    s.add(turned(box([0, -0.03, z + 0.008], [0.031, 0.031, 0.02], 0.016), 0.35, 0, 0), PHONE, bone, 0.02);
    s.add(turned(box([0, -0.21, z + 0.008], [0.031, 0.031, 0.02], 0.016), -0.35, 0, 0), PHONE, bone, 0.02);
    clay.press(s, { min: [-0.05, -0.26, z - 0.05], max: [0.05, 0.02, z + 0.07], cell: 0.008 });
  }
}

function geometry(): THREE.BufferGeometry {
  const clay = new Clay();
  body(clay);
  headAndThroat(clay);
  phones(clay);
  return clay.geometry();
}

export const YOBIGOE: Model = {
  tall: TALL,
  bones: BONES,
  shape: geometry,
  look: {
    relief: 0.0012,
    grain: 75,
    rim: [0.014, 0.018, 0.026],
    edge: [0.5, 0.45, 0.6],
    inner: [0.42, 0.02, 0.01],
    back: [0.5, 0.12, 0.07],
    tall: TALL,
    seam: '(vLook.w>.3&&vRest.z<.5)?vOpen*1.4-.35:-1.',
    body: `
        // veins in the ears, wet patches on the hide
        float vein=smoothstep(.06,.0,abs(n3(vRest*vec3(17.,13.,17.)+f3(vRest*9.)*2.)-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.03,.03),vein*vLook.z*.6);
        diffuseColor.rgb*=1.-.55*smoothstep(.5,.72,f3(vRest*3.3+9.))*(1.-vLook.z);
        // the throat glows from far inside, so its rim stays dark
        lit*=smoothstep(.034,.0,abs(vRest.x))*(.55+.45*sin(vRest.y*90.));
        diffuseColor.rgb*=1.+1.6*smoothstep(.35,.0,vRest.y)*step(vRest.z,.9)*(1.-vLook.z);`,
  },
  girths: [
    { bone: 'hips', dy: 0.02, rx: 0.22, rz: 0.24 },
    { bone: 'chest', dy: -0.02, rx: 0.3, rz: 0.3 },
    { bone: 'neck1', dy: 0.04, rx: 0.15, rz: 0.16 },
    { bone: 'head', dy: 0.05, rx: 0.17, rz: 0.17 },
  ],
};
