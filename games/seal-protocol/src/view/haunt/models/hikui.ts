// Hikui, "the light eater": a great moth of soot. It hangs in the air with a paper lantern for a belly, and every light
// it has eaten burns in there. Its eyes are two lamp bulbs, burnt black to the core.
// Only its shape is here; what it does is in ../hikui.ts.
import * as THREE from 'three';
import { Rig, type BoneDef } from '../rig.ts';
import {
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
import { SIDES } from '../look.ts';
import type { Model } from '../body.ts';

const TALL = 2.3;
const SOOT = paint([0.022, 0.02, 0.02], 0.9, 2);
const ASH = paint([0.1, 0.092, 0.08], 0.95, 2);
const PAPER = paint([0.13, 0.095, 0.06], 0.85, 0, 1, 1);
const LACQUER = paint([0.012, 0.009, 0.009], 0.2);
const BULB = paint([0.006, 0.006, 0.007], 0.06, 0, 0, 0.004);
const BRASS = paint([0.11, 0.08, 0.04], 0.4);
const LEG = paint([0.018, 0.016, 0.016], 0.45);
const WING = -1; // the kinds of sheet the shader knows, given in place of a relief
const FEATHER = -2;

const BONES: BoneDef[] = [
  { name: 'body', parent: null, at: [0, 1.55, 0] },
  { name: 'head', parent: 'body', at: [0, 1.7, -0.08] },
  { name: 'belly1', parent: 'body', at: [0, 1.4, 0.04] },
  { name: 'belly2', parent: 'belly1', at: [0, 1.08, 0.05] },
];
for (const [s, k] of SIDES) {
  BONES.push(
    { name: `wingA${s}`, parent: 'body', at: [0.09 * k, 1.64, 0.05] },
    { name: `wingB${s}`, parent: `wingA${s}`, at: [0.52 * k, 1.72, 0.05] },
    { name: `wingC${s}`, parent: `wingB${s}`, at: [0.95 * k, 1.74, 0.05] },
    { name: `hindA${s}`, parent: 'body', at: [0.08 * k, 1.5, 0.08] },
    { name: `hindB${s}`, parent: `hindA${s}`, at: [0.42 * k, 1.15, 0.08] },
    { name: `horn${s}`, parent: 'head', at: [0.035 * k, 1.8, -0.14] },
  );
  for (let i = 0; i < 2; i++) {
    const z = -0.1 + i * 0.09;
    BONES.push(
      { name: `leg${i}${s}`, parent: 'body', at: [0.07 * k, 1.5 - i * 0.05, z] },
      { name: `shin${i}${s}`, parent: `leg${i}${s}`, at: [0.3 * k, 1.36 - i * 0.05, z - 0.12] },
      { name: `claw${i}${s}`, parent: `shin${i}${s}`, at: [0.24 * k, 0.86 - i * 0.05, z - 0.16] },
    );
  }
}
const rig0 = new Rig(BONES);
const b = (name: string): number => rig0.bone(name);

function geometry(): THREE.BufferGeometry {
  const clay = new Clay();
  const s = new Sculpt();
  const tuft = (x: number, y: number, z: number): number => (noise3(x * 55, y * 16, z * 55) - 0.5) * 0.034;
  s.add(carved(egg([0, 1.53, 0.0], [0.13, 0.17, 0.13]), tuft, 0.02), SOOT, b('body'), 0.04);
  // the ruff, pale as ash
  for (let i = 0; i < 11; i++) {
    const w = (i / 10 - 0.5) * 3.7;
    const from: V3 = [Math.sin(w) * 0.075, 1.65, -0.045 - Math.cos(w) * 0.06];
    const to: V3 = [Math.sin(w) * 0.175, 1.52 - Math.cos(w) * 0.07, -0.05 - Math.cos(w) * 0.115];
    s.add(carved(limb(from, to, 0.052, 0.018), tuft, 0.02), ASH, b('body'), 0.02);
  }
  s.add(carved(egg([0, 1.72, -0.1], [0.075, 0.075, 0.08]), tuft, 0.02), SOOT, b('head'), 0.03);
  s.add(carved(egg([0, 1.665, -0.165], [0.035, 0.045, 0.035]), tuft, 0.02), ASH, b('head'), 0.03);
  clay.press(s, { min: [-0.24, 1.28, -0.24], max: [0.24, 1.84, 0.18], cell: 0.0092 }, 0.02);

  const eyes = new Sculpt();
  for (const [, k] of SIDES) {
    eyes.add(egg([0.082 * k, 1.732, -0.168], [0.067, 0.067, 0.067]), BULB, b('head'), 0.001);
    const neck = carved(
      limb([0.066 * k, 1.728, -0.11], [0.05 * k, 1.722, -0.055], 0.041, 0.036),
      (x, _y, z) => Math.sin((z - x * k * 0.3) * 420) * 0.0025,
      0.004,
    );
    eyes.add(neck, BRASS, b('head'), 0.004);
  }
  clay.press(eyes, { min: [-0.17, 1.64, -0.25], max: [0.17, 1.82, -0.02], cell: 0.0062 });

  const lamp = new Sculpt();
  const ribbed: Shape = {
    f: (x, y, z) => {
      const t = Math.min(1, Math.max(0, (1.37 - y) / 0.66));
      const bow = Math.abs(((((y * 23) % 1) + 1) % 1) - 0.5) * 2;
      const r = 0.1 + 0.125 * Math.sin(Math.min(1, t * 1.02) * Math.PI) ** 0.62 + (1 - bow * bow) * 0.0085;
      const out = Math.hypot(x, z - 0.05) - r;
      return Math.max(Math.max(out, -(out + 0.012)) * 0.8, y - 1.37, 0.71 - y);
    },
    c: [0, 1.04, 0.05],
    r: 0.42,
  };
  const bellySkin = (_x: number, y: number, _z: number, add: (bone: number, weight: number) => void): void => {
    const t = smooth(1.26, 0.92, y);
    add(b('belly1'), 1 - t);
    add(b('belly2'), t);
  };
  lamp.add(ribbed, PAPER, bellySkin, 0.004);
  const hoop = (y: number, r: number, thick: number): Shape => turned(ring([0, y, 0.05], r, thick), Math.PI / 2, 0, 0);
  lamp.add(hoop(1.375, 0.098, 0.021), LACQUER, b('belly1'), 0.006);
  lamp.add(hoop(0.705, 0.1, 0.019), LACQUER, b('belly2'), 0.006);
  lamp.add(hoop(0.675, 0.092, 0.012), LACQUER, b('belly2'), 0.006);
  clay.press(lamp, { min: [-0.26, 0.64, -0.21], max: [0.26, 1.42, 0.31], cell: 0.0098 });

  for (const [side, k] of SIDES) {
    for (let i = 0; i < 2; i++) {
      const l = new Sculpt();
      const z = -0.1 + i * 0.09;
      const y = -i * 0.05;
      l.add(limb([0.07 * k, 1.5 + y, z], [0.3 * k, 1.36 + y, z - 0.12], 0.017, 0.01), LEG, b(`leg${i}${side}`), 0.01);
      l.add(
        limb([0.3 * k, 1.36 + y, z - 0.12], [0.24 * k, 0.86 + y, z - 0.16], 0.0115, 0.0055),
        LEG,
        b(`shin${i}${side}`),
        0.01,
      );
      for (const w of [-0.03, 0.028])
        l.add(
          limb([0.24 * k, 0.86 + y, z - 0.16], [0.24 * k + w, 0.76 + y, z - 0.19], 0.0065, 0.0025),
          LEG,
          b(`claw${i}${side}`),
          0.006,
        );
      clay.press(l, {
        min: [Math.min(0.04 * k, 0.33 * k), 0.68, -0.33],
        max: [Math.max(0.04 * k, 0.33 * k), 1.54, 0.04],
        cell: 0.007,
      });
    }
    // wings: the value kept in `glow` is how far a point is from the torn edge
    const edgeOf = (u: number, v: number): number => Math.min(1, Math.min(v * 3.2, (1 - v) * 1.7, (1 - u) * 2.1) * 1.4);
    clay.sheet(
      26,
      18,
      (u, v) => {
        const x = 0.07 + u * 1.2;
        const top = 1.67 + Math.sin(u * 1.9) * 0.2 + u * u * 0.05;
        const low = 1.5 - Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.62) * 0.46 + u * u * 0.3;
        const vein = Math.sin(v * 22 + u * 3) * 0.006 * u;
        return [x * k, top + (low - top) * v, 0.05 + Math.sin(u * 2.2) * 0.07 * v + vein];
      },
      (u, v) => paint([0.0085, 0.0075, 0.0075], 0.92, WING, 0.8, edgeOf(u, v)),
      u => {
        const p = smooth(0.22, 0.48, u);
        const q = smooth(0.58, 0.85, u);
        return [
          [b(`wingA${side}`), 1 - p],
          [b(`wingB${side}`), p * (1 - q)],
          [b(`wingC${side}`), p * q],
        ];
      },
    );
    clay.sheet(
      16,
      20,
      (u, v) => {
        const w = 0.35 + u * 1.02; // from sideways round to straight down
        const long = 0.1 + v * (0.86 - u * 0.05 + Math.sin(u * 9) * 0.05);
        return [
          (0.05 + Math.sin(w) * long * 0.72) * k,
          1.52 - Math.cos(w * 0.9) * long * 0.98,
          0.09 + Math.sin(v * 3 + u) * 0.03,
        ];
      },
      (u, v) =>
        paint(
          [0.007, 0.006, 0.006],
          0.94,
          WING,
          0.8,
          Math.min(1, Math.min((1 - v) * 2.6, u * 3 + 0.2, (1 - u) * 3 + 0.2)),
        ),
      (_u, v) => {
        const p = smooth(0.35, 0.7, v);
        return [
          [b(`hindA${side}`), 1 - p],
          [b(`hindB${side}`), p],
        ];
      },
    );
    clay.sheet(
      14,
      2,
      (u, v) => {
        const c = (v - 0.5) * 0.17;
        return [
          (0.035 + u * 0.32 + c * 0.55) * k,
          1.8 + Math.sin(u * 1.7) * 0.3 - c * 0.8,
          -0.15 - u * 0.17 + u * u * 0.1,
        ];
      },
      (u, v) => paint([0.07, 0.06, 0.052], u, FEATHER, 0, v),
      () => [[b(`horn${side}`), 1]],
    );
  }
  return clay.geometry();
}

export const HIKUI: Model = {
  tall: TALL,
  bones: BONES,
  shape: geometry,
  look: {
    relief: 0.0014,
    grain: 60,
    rim: [0.016, 0.018, 0.024],
    edge: [2.2, 0.7, 0.16],
    inner: [1.9, 0.52, 0.09],
    back: [0.5, 0.2, 0.07],
    tall: TALL,
    sheet: true,
    seam: '(vRest.z<.05&&abs(vRest.x)<.24&&vLook.y>-.5)?lens(vRest.xy,vec2(0.,1.04),vec2(.15,.34)):-1.',
    body: `
        if(vLook.y<-1.5){
          // feathered horns
          float side=abs(vLook.w-.5)*2.;
          float teeth=step(.42,fract(vLook.x*34.+side*.9));
          if(side>.09&&(teeth<.5||side>sin(vLook.x*2.9+.12)))discard;
          lit=0.;
        }else if(vLook.y<-.5){
          float ragged=f3(vRest*vec3(7.,7.,3.))*.5+n3(vRest*41.)*.16;
          float inside=vLook.w-ragged*.62;
          float holes=n3(vRest*vec3(5.6,5.6,2.)+3.+vMore.y);
          inside=min(inside,(.83-holes)*1.3);
          if(inside<0.)discard;
          // scorched rings on the wings, like holes burnt in paper from behind
          vec2 at=vec2(abs(vRest.x)-.74,vRest.y-1.55);
          float r=length(at*vec2(1.,1.15))+(f3(vRest*8.)-.5)*.05;
          float ringed=smoothstep(.05,.0,abs(r-.17))+.6*smoothstep(.022,.0,abs(r-.095));
          float vein=smoothstep(.12,.0,abs(fract(atan(vRest.y-1.62,abs(vRest.x))*7.)-.5)-.0);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.068,.048),clamp(ringed,0.,1.)*.85);
          diffuseColor.rgb*=mix(1.,.5,vein);
          diffuseColor.rgb+=vec3(.016,.014,.012)*smoothstep(.55,.8,dirt);
          float burning=smoothstep(.05,.0,inside);
          diffuseColor.rgb*=1.-burning*.8;
          float near=exp(-length(vec2(vRest.x,vRest.y-1.1))*2.6);
          lit=vMore.x*(near*.1+burning*(.1+.5*step(.6,n3(vRest*9.+uTime*.7))));
        }else if(vLook.w>.5){
          // the lantern: ribs, soot, and the fire low down inside
          float bow=abs(fract(vRest.y*23.)-.5)*2.;
          float face=clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.);
          float flick=.86+.14*sin(uTime*13.+sin(uTime*7.3)*2.);
          float low=exp(-pow((vRest.y-.93)*4.2,2.));
          float smoke=smoothstep(.38,.72,f3(vRest*vec3(7.,4.,7.)+1.));
          lit*=(.12+low*1.05)*(.35+.65*face)*flick*mix(1.,.3,smoothstep(.82,.97,bow))*mix(1.,.16,smoke);
          diffuseColor.rgb*=mix(1.,.25,smoke);
          float hole=n3(vRest*vec3(17.,15.,17.)+5.);
          if(hole>.86)discard;
          lit*=1.+1.6*smoothstep(.79,.86,hole);
        }`,
  },
  girths: [
    { bone: 'belly2', dy: -0.2, rx: 0.23, rz: 0.23 },
    { bone: 'belly1', dy: -0.1, rx: 0.26, rz: 0.26 },
    { bone: 'body', dy: -0.02, rx: 0.3, rz: 0.24 },
    { bone: 'body', dy: 0.12, rx: 0.26, rz: 0.22 },
  ],
};
