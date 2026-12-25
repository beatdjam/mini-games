// Mikaeri, "looking back": a tall woman in mourning whose body always stands with its back to you, and whose face is on
// that side all the same. Seen, she is as still as a photograph; each time the eye has left her she stands otherwise.
// Only its shape is here; what it does is in ../mikaeri.ts.
import * as THREE from 'three';
import { Rig, type BoneDef } from '../rig.ts';
import {
  box,
  carved,
  Clay,
  egg,
  limb,
  mix,
  noise3,
  paint,
  ring,
  Sculpt,
  smooth,
  turned,
  type Paint,
  type Shape,
  type Skin,
  type V3,
} from '../sculpt.ts';
import { SIDES } from '../look.ts';
import type { Model } from '../body.ts';

const TALL = 2.2;
const ROBE = paint([0.03, 0.033, 0.044], 0.78, 1);
const LINING = paint([0.4, 0.38, 0.34], 0.85, 1);
const SASH = paint([0.16, 0.008, 0.01], 0.62, 1);
const CORD = paint([0.36, 0.3, 0.2], 0.7, 0.6);
const FACE = paint([0.5, 0.465, 0.41], 0.38);
const LIPS = paint([0.16, 0.02, 0.02], 0.4);
const SKIN = paint([0.36, 0.33, 0.29], 0.5);
const HAIR = paint([0.009, 0.009, 0.011], 0.4, 2);
const VOID = paint([0.002, 0.002, 0.003], 0.16);

const BONES: BoneDef[] = [
  { name: 'hips', parent: null, at: [0, 1.02, 0] },
  { name: 'skirt1', parent: 'hips', at: [0, 0.86, 0] },
  { name: 'skirt2', parent: 'skirt1', at: [0, 0.45, 0] },
  { name: 'spine', parent: 'hips', at: [0, 1.16, 0] },
  { name: 'chest', parent: 'spine', at: [0, 1.42, 0.01] },
  { name: 'neck1', parent: 'chest', at: [0, 1.65, 0.02] },
  { name: 'neck2', parent: 'neck1', at: [0, 1.78, 0.01] },
  { name: 'head', parent: 'neck2', at: [0, 1.9, 0.01] },
  { name: 'eyeL', parent: 'head', at: [-0.036, 1.985, -0.098] },
  { name: 'eyeR', parent: 'head', at: [0.036, 1.985, -0.098] },
  { name: 'mouth', parent: 'head', at: [0, 1.897, -0.094] },
  { name: 'hair1', parent: 'neck2', at: [0, 1.82, -0.05] },
  { name: 'hair2', parent: 'hair1', at: [0, 1.5, -0.13] },
  { name: 'knot', parent: 'spine', at: [0, 1.32, -0.16] },
  { name: 'tail1', parent: 'knot', at: [0, 1.2, -0.2] },
  { name: 'tail2', parent: 'tail1', at: [0, 0.85, -0.2] },
];
for (const [s, k] of SIDES) {
  BONES.push(
    { name: `arm${s}`, parent: 'chest', at: [0.185 * k, 1.56, 0.02] },
    { name: `fore${s}`, parent: `arm${s}`, at: [0.27 * k, 1.27, 0.02] },
    { name: `hand${s}`, parent: `fore${s}`, at: [0.33 * k, 0.97, 0.02] },
    { name: `fingers${s}`, parent: `hand${s}`, at: [0.342 * k, 0.88, 0.02] },
    { name: `sleeve${s}`, parent: `fore${s}`, at: [0.29 * k, 1.12, 0.02] },
  );
}

const rig0 = new Rig(BONES);
const b = (name: string): number => rig0.bone(name);

function robe(): Shape {
  // an open bell of cloth whose folds deepen towards the hem
  const outer = (y: number): [number, number] => {
    const t = smooth(1.15, 0.05, y);
    return [mix(0.165, 0.245, t), mix(0.125, 0.225, t)];
  };
  const wall = (x: number, y: number, z: number, thin: number): number => {
    const [rx, rz] = outer(y);
    const w = Math.atan2(z, x);
    const deep = smooth(1.1, 0.1, y) * 0.022;
    const fold = Math.sin(w * 7 + Math.sin(w * 3 + 1) * 1.4 + y * 1.5) * deep + Math.sin(w * 15 + y * 3) * deep * 0.3;
    const k = Math.sqrt((x / rx) ** 2 + (z / rz) ** 2);
    return ((k - 1) * Math.min(rx, rz) + fold + thin) * 0.75;
  };
  return {
    f: (x, y, z) => {
      const shell = Math.max(wall(x, y, z, 0), -wall(x, y, z, 0.03) - smooth(0.12, 0.3, y));
      return Math.max(shell, 0.075 + noise3(x * 9, 0, z * 9) * 0.03 - y, y - 1.18);
    },
    c: [0, 0.6, 0],
    r: 0.68,
  };
}
const robeSkin: Skin = (_x, y, _z, add) => {
  const a = smooth(0.98, 0.72, y);
  const c = smooth(0.62, 0.28, y);
  add(b('hips'), 1 - a);
  add(b('skirt1'), a * (1 - c));
  add(b('skirt2'), a * c);
};
const hairSkin: Skin = (_x, y, _z, add) => {
  const a = smooth(1.9, 1.74, y);
  const c = smooth(1.62, 1.35, y);
  add(b('head'), 1 - a);
  add(b('hair1'), a * (1 - c));
  add(b('hair2'), a * c);
};
const neckSkin: Skin = (_x, y, _z, add) => {
  const a = smooth(1.62, 1.72, y);
  const c = smooth(1.76, 1.88, y);
  add(b('neck1'), a * (1 - c));
  add(b('chest'), 1 - a);
  add(b('head'), c);
};

function hand(s: Sculpt, side: string, k: number, dark: Paint): void {
  const wrist: V3 = [0.33 * k, 0.99, 0.02];
  s.add(limb([0.3 * k, 1.1, 0.02], wrist, 0.026, 0.02), dark, b(`fore${side}`), 0.02);
  s.add(limb(wrist, [0.342 * k, 0.89, 0.02], 0.021, 0.026), dark, b(`hand${side}`), 0.02);
  for (let i = 0; i < 4; i++) {
    const z = 0.02 + (i - 1.5) * 0.019;
    const long = [0.12, 0.145, 0.14, 0.11][i];
    const mid: V3 = [(0.345 + 0.004) * k, 0.88 - long * 0.5, z * 1.25];
    s.add(limb([0.342 * k, 0.885, z], mid, 0.0085, 0.0072), dark, b(`fingers${side}`), 0.01);
    s.add(limb(mid, [0.34 * k, 0.88 - long, z * 1.3], 0.0072, 0.0035), dark, b(`fingers${side}`), 0.004);
  }
  s.add(limb([0.335 * k, 0.94, 0.045], [0.33 * k, 0.86, 0.085], 0.009, 0.004), dark, b(`hand${side}`), 0.012);
}

function geometry(): THREE.BufferGeometry {
  const clay = new Clay();
  const body = new Sculpt();
  body.add(robe(), ROBE, robeSkin, 0.02);
  body.add(
    carved(egg([0, 1.36, 0.01], [0.165, 0.29, 0.125]), (x, y) => Math.sin(x * 60 + y * 22) * 0.0025, 0.01),
    ROBE,
    (_x, y, _z, add) => {
      const t = smooth(1.2, 1.45, y);
      add(b('spine'), 1 - t);
      add(b('chest'), t);
    },
    0.05,
  );
  body.add(limb([-0.15, 1.565, 0.015], [0.15, 1.565, 0.015], 0.062), ROBE, b('chest'), 0.06);
  // the collar stands away from the nape, with the pale lining inside
  body.add(turned(ring([0, 1.655, -0.0], 0.078, 0.016), Math.PI / 2 + 0.22, 0, 0), LINING, b('chest'), 0.012);
  body.add(turned(ring([0, 1.632, -0.0], 0.096, 0.022), Math.PI / 2 + 0.2, 0, 0), ROBE, b('chest'), 0.02);
  // the sash, its cord, and the knot with two long tails: this side is the back
  const band: Shape = {
    f: (x, y, z) => {
      const r = Math.sqrt((x / 0.176) ** 2 + ((z - 0.005) / 0.142) ** 2);
      const pleat = Math.sin(y * 150) * 0.0016;
      return Math.max((r - 1) * 0.142 + pleat, Math.abs(y - 1.27) - 0.125);
    },
    c: [0, 1.27, 0],
    r: 0.24,
  };
  body.add(band, SASH, b('spine'), 0.008);
  body.add(turned(ring([0, 1.27, 0.005], 0.168, 0.009, 0.84), Math.PI / 2, 0, 0), CORD, b('spine'), 0.004);
  const fold = (x: number, y: number): number => Math.sin(x * 70 + Math.sin(y * 20) * 2) * 0.004;
  body.add(
    carved(turned(box([-0.1, 1.36, -0.185], [0.115, 0.075, 0.035], 0.03), 0.1, 0.25, 0.3), fold, 0.01),
    SASH,
    b('knot'),
    0.02,
  );
  body.add(
    carved(turned(box([0.1, 1.35, -0.185], [0.115, 0.075, 0.035], 0.03), 0.1, -0.25, -0.36), fold, 0.01),
    SASH,
    b('knot'),
    0.02,
  );
  body.add(box([0, 1.33, -0.205], [0.036, 0.055, 0.035], 0.02), SASH, b('knot'), 0.008);
  for (const [x, end, tilt] of [
    [-0.075, 0.56, 0.06],
    [0.065, 0.46, -0.05],
  ]) {
    const mid = (1.3 + end) / 2;
    const strip = carved(
      turned(box([x, mid, -0.215], [0.066, (1.3 - end) / 2, 0.011], 0.008), 0, 0, tilt),
      (px, py) => Math.sin(px * 55 + py * 4) * 0.004,
      0.01,
    );
    body.add(
      strip,
      SASH,
      (_x, y, _z, add) => {
        const p = smooth(1.28, 1.12, y);
        const q = smooth(0.98, 0.72, y);
        add(b('knot'), 1 - p);
        add(b('tail1'), p * (1 - q));
        add(b('tail2'), p * q);
      },
      0.006,
    );
  }
  for (const [side, k] of SIDES) {
    body.add(limb([0.17 * k, 1.56, 0.02], [0.27 * k, 1.27, 0.02], 0.066, 0.058), ROBE, b(`arm${side}`), 0.05);
    body.add(limb([0.27 * k, 1.27, 0.02], [0.312 * k, 1.08, 0.02], 0.058, 0.062), ROBE, b(`fore${side}`), 0.04);
    // the sleeve: a flat bag that hangs from the forearm
    const bag = carved(
      box([0.29 * k, 0.92, 0.05], [0.026, 0.27, 0.15], 0.022),
      (_x, y, z) => Math.sin(z * 48 + y * 7) * 0.007 * smooth(1.15, 0.8, y),
      0.012,
    );
    body.add(
      bag,
      ROBE,
      (_x, y, _z, add) => {
        const t = smooth(1.2, 1.0, y);
        add(b(`fore${side}`), 1 - t);
        add(b(`sleeve${side}`), t);
      },
      0.03,
    );
    // heels under the hem: the feet point away from you
    body.add(limb([0.065 * k, 0.05, -0.05], [0.07 * k, 0.03, 0.13], 0.036, 0.026), LINING, b('hips'), 0.01);
    body.add(limb([0.065 * k, 0.05, -0.04], [0.065 * k, 0.3, 0], 0.034, 0.045), SKIN, b('hips'), 0.02);
  }
  clay.press(body, { min: [-0.5, -0.02, -0.34], max: [0.5, 1.72, 0.34], cell: 0.0145 });

  const fine = new Sculpt();
  // a neck wrung like a wet cloth
  const wrung = carved(
    limb([0, 1.6, 0.02], [0, 1.92, 0.0], 0.05, 0.046),
    (x, y, z) => {
      const w = Math.atan2(z - 0.01, x);
      return (Math.sin(w * 5 + (y - 1.6) * 34) * 0.0055 - 0.002) * smooth(1.58, 1.68, y) * smooth(1.93, 1.84, y);
    },
    0.01,
  );
  fine.add(wrung, SKIN, neckSkin, 0.02);
  fine.add(egg([0, 1.985, -0.012], [0.079, 0.118, 0.094]), FACE, b('head'), 0.02);
  fine.add(egg([0, 1.905, -0.045], [0.05, 0.066, 0.055]), FACE, b('head'), 0.045);
  fine.add(limb([0, 2.0, -0.102], [0, 1.936, -0.117], 0.0055, 0.0095), FACE, b('head'), 0.02);
  for (const k of [-1, 1]) {
    fine.add(egg([0.044 * k, 1.948, -0.07], [0.026, 0.03, 0.024]), FACE, b('head'), 0.03);
    fine.carve(egg([0.036 * k, 1.985, -0.116], [0.026, 0.013, 0.022]), 0.016);
    fine.add(egg([0.036 * k, 1.984, -0.0935], [0.0205, 0.0065, 0.009]), VOID, b(k < 0 ? 'eyeL' : 'eyeR'), 0.0005);
  }
  fine.carve(egg([0, 1.916, -0.118], [0.007, 0.012, 0.01]), 0.012);
  fine.add(egg([0, 1.9035, -0.0985], [0.021, 0.0055, 0.008]), LIPS, b('head'), 0.006);
  fine.add(egg([0, 1.8925, -0.0965], [0.017, 0.0055, 0.008]), LIPS, b('head'), 0.006);
  fine.add(egg([0, 1.898, -0.098], [0.02, 0.0022, 0.009]), VOID, b('mouth'), 0.0005);
  clay.press(fine, { min: [-0.13, 1.6, -0.15], max: [0.13, 2.13, 0.14], cell: 0.0051 }, 0.012);

  for (const [side, k] of SIDES) {
    const s = new Sculpt();
    hand(s, side, k, SKIN);
    clay.press(s, { min: [0.33 * k - 0.08, 0.7, -0.07], max: [0.33 * k + 0.08, 1.12, 0.12], cell: 0.0052 }, 0.008);
  }
  const hair = new Sculpt();
  const combed = (x: number, y: number, z: number): number => Math.sin(Math.atan2(x, z + 0.2) * 40 + y * 2) * 0.002;
  hair.add(carved(egg([0, 2.012, 0.016], [0.096, 0.121, 0.106]), combed, 0.004), HAIR, b('head'), 0.02);
  hair.carve(egg([0, 1.965, -0.13], [0.057, 0.113, 0.1]), 0.012);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = 0.072 + i * 0.0085;
      const low = (k < 0 ? 1.12 : 1.3) + noise3(i * 3.1, k, 2) * 0.22;
      const top: V3 = [x * k, 2.03 - i * 0.012, -0.055 + i * 0.022];
      const mid: V3 = [(x + 0.012) * k, 1.72, -0.085 + i * 0.022];
      const out = 0.085 + i * 0.017;
      hair.add(carved(limb(top, mid, 0.016, 0.02), combed, 0.004), HAIR, hairSkin, 0.02);
      hair.add(
        carved(limb(mid, [out * 1.1 * k, 1.45, -0.135 + i * 0.012], 0.02, 0.017), combed, 0.004),
        HAIR,
        hairSkin,
        0.02,
      );
      const end: V3 = [out * k, low, -0.165 + i * 0.01];
      hair.add(
        carved(limb([out * 1.1 * k, 1.45, -0.135 + i * 0.012], end, 0.017, 0.003), combed, 0.004),
        HAIR,
        hairSkin,
        0.016,
      );
    }
  }
  clay.press(hair, { min: [-0.26, 0.94, -0.21], max: [0.26, 2.15, 0.16], cell: 0.0108 }, 0.02);
  return clay.geometry();
}

export const MIKAERI: Model = {
  tall: TALL,
  bones: BONES,
  shape: geometry,
  look: {
    relief: 0.0007,
    grain: 130,
    rim: [0.012, 0.016, 0.024],
    edge: [0.5, 0.55, 0.7],
    inner: [0, 0, 0],
    back: [0.2, 0.18, 0.16],
    tall: TALL,
    seam: 'vRest.z<.02?lens(vRest.xy,vec2(0.,.98),vec2(.1,.7)):-1.',
    body: `
        // damp climbs from the hem; the face is painted, and the paint has fine cracks
        float wet=smoothstep(.75,.05,vRest.y+f3(vRest*vec3(7.,2.,7.))*.35-.17)*vLook.y;
        diffuseColor.rgb*=1.-wet*.82;
        // the white crests of a mourning dress, sewn on the back and on the backs of the sleeves
        vec2 crest=vec2(min(abs(abs(vRest.x)-.2),abs(vRest.x)),vRest.y-(abs(vRest.x)<.1?1.53:1.44));
        float r=length(crest)/.026,leaf=.72+.28*abs(sin(atan(crest.y,crest.x)*2.5));
        float sewn=step(vRest.z,-.01)*step(vColor.g,.05)*step(.5,vLook.y)*step(vLook.y,1.5)*step(1.35,vRest.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.4,.36),sewn*(smoothstep(1.02,.95,r)*smoothstep(.84,.9,r)+smoothstep(leaf*.8,leaf*.72,r)));
        float mask=step(.2,vColor.g)*step(1.84,vRest.y)*(1.-min(vLook.y,1.));
        float line=abs(n3(vRest*62.)-.5)+abs(n3(vRest*23.+4.)-.5)*.6;
        diffuseColor.rgb*=1.-mask*.55*smoothstep(.05,.0,line);`,
  },
  girths: [
    { bone: 'skirt1', dy: -0.22, rx: 0.24, rz: 0.22 },
    { bone: 'spine', dy: -0.06, rx: 0.33, rz: 0.24 },
    { bone: 'chest', dy: 0.05, rx: 0.33, rz: 0.24 },
    { bone: 'neck1', dy: 0.03, rx: 0.12, rz: 0.12 },
  ],
};
