// People: the three kinds of residue, and the ones who are left when a haunt has been sealed. One set of bones, dressed
// in different ways.
import type * as THREE from 'three';
import type { Model } from '../body.ts';
import { SIDES } from '../look.ts';
import type { BoneDef } from '../rig.ts';
import {
  box,
  carved,
  Clay,
  egg,
  limb,
  mix,
  noise3,
  paint,
  Sculpt,
  smooth,
  type Paint,
  type Shape,
  type Skin,
  type V3,
} from '../sculpt.ts';
import type { SkinLook } from '../skin.ts';

interface Build {
  tall: number; // the hips and all above them, of 1
  arm: number; // how long, of 1
  leg: number;
  thin: number; // girth of the limbs, of 1
  body: Paint;
  skin: Paint;
  hand: Paint;
  face: 'hollow' | 'plain';
  dress: 'none' | 'kimono' | 'student' | 'watchman';
  hem: number; // m a coat hangs below the hips, 0 without one
  rough: number; // m the outline crumbles
  cell: number;
  veil: boolean;
}

function bonesOf(p: Build): BoneDef[] {
  const h = 0.92 * p.leg;
  const up = (y: number): number => h + (y - 0.92) * p.tall;
  const defs: BoneDef[] = [
    { name: 'hips', parent: null, at: [0, h, 0] },
    { name: 'spine', parent: 'hips', at: [0, up(1.08), 0] },
    { name: 'chest', parent: 'spine', at: [0, up(1.26), 0] },
    { name: 'neck', parent: 'chest', at: [0, up(1.43), 0.005] },
    { name: 'head', parent: 'neck', at: [0, up(1.53), 0] },
  ];
  for (const [s, k] of SIDES) {
    const y = up(1.37);
    defs.push(
      { name: `arm${s}`, parent: 'chest', at: [0.165 * k, y, 0] },
      { name: `fore${s}`, parent: `arm${s}`, at: [0.225 * k, y - 0.27 * p.arm, 0.01] },
      { name: `hand${s}`, parent: `fore${s}`, at: [0.26 * k, y - 0.52 * p.arm, 0] },
      { name: `leg${s}`, parent: 'hips', at: [0.085 * k, h - 0.02, 0] },
      { name: `shin${s}`, parent: `leg${s}`, at: [0.095 * k, h * 0.53, -0.01] },
      { name: `foot${s}`, parent: `shin${s}`, at: [0.095 * k, 0.075, 0.02] },
    );
  }
  if (p.veil)
    defs.push(
      { name: 'rod', parent: null, at: [0, up(1.62), -0.42] },
      { name: 'hem', parent: 'rod', at: [0, up(1.0), -0.42] },
    );
  return defs;
}

function shapeOf(p: Build, bones: BoneDef[]): THREE.BufferGeometry {
  const at = (name: string): V3 => {
    const d = bones.find(q => q.name === name);
    if (!d) throw new Error(`no bone ${name}`);
    return d.at;
  };
  const b = (name: string): number => bones.findIndex(q => q.name === name);
  const crumble = (s: Shape): Shape =>
    p.rough === 0
      ? s
      : carved(
          s,
          (x, y, z) =>
            (noise3(x * 19, y * 13, z * 19) - 0.45) * p.rough + (noise3(x * 55, y * 40, z * 55) - 0.5) * p.rough * 0.5,
          p.rough,
        );
  const clay = new Clay();
  const s = new Sculpt();
  const hips = at('hips');
  const chest = at('chest');
  const neck = at('neck');
  const head = at('head');
  const robed = p.dress === 'kimono';
  s.add(crumble(egg([0, hips[1] + 0.01, 0.005], [0.135, 0.12, 0.105])), p.body, b('hips'), 0.05);
  s.add(crumble(egg([0, at('spine')[1], 0], [0.115, 0.14, 0.09])), p.body, b('spine'), 0.06);
  s.add(crumble(egg([0, chest[1] + 0.02, 0.005], [0.155, 0.155, 0.108])), p.body, b('chest'), 0.06);
  s.add(
    crumble(limb([-0.13, at('armL')[1] + 0.005, 0], [0.13, at('armL')[1] + 0.005, 0], 0.056)),
    p.body,
    b('chest'),
    0.05,
  );
  s.add(crumble(limb([0, neck[1] - 0.02, 0.01], [0, head[1] + 0.03, -0.005], 0.047, 0.043)), p.skin, b('neck'), 0.03);
  for (const [side, k] of SIDES) {
    const [a, f, w] = [at(`arm${side}`), at(`fore${side}`), at(`hand${side}`)];
    const cloth = p.dress === 'none' ? 1 : 1.25;
    s.add(crumble(limb(a, f, 0.047 * p.thin * cloth, 0.036 * p.thin * cloth)), p.body, b(`arm${side}`), 0.035);
    s.add(crumble(limb(f, w, 0.036 * p.thin * cloth, 0.024 * p.thin * cloth)), p.body, b(`fore${side}`), 0.025);
    if (robed) {
      const m: V3 = [(f[0] + w[0]) / 2, (f[1] + w[1]) / 2 - 0.12, 0.02];
      s.add(box(m, [0.022, 0.2, 0.1], 0.02), p.body, b(`fore${side}`), 0.03);
    }
    const [l, n, t] = [at(`leg${side}`), at(`shin${side}`), at(`foot${side}`)];
    s.add(crumble(limb(l, n, 0.075 * p.thin * cloth, 0.053 * p.thin * cloth)), p.body, b(`leg${side}`), 0.045);
    s.add(crumble(limb(n, t, 0.05 * p.thin * cloth, 0.034 * p.thin * cloth)), p.body, b(`shin${side}`), 0.03);
    s.add(
      crumble(limb([t[0], 0.045, 0.045], [t[0] + 0.012 * k, 0.03, -0.14], 0.04, 0.03)),
      p.hand,
      b(`foot${side}`),
      0.03,
    );
    // hands with fingers long enough to be seen
    const long = p.dress === 'none' ? 1.45 : 1;
    s.add(crumble(egg([w[0], w[1] - 0.035, w[2]], [0.02, 0.045, 0.036])), p.hand, b(`hand${side}`), 0.02);
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.019;
      const from: V3 = [w[0], w[1] - 0.06, w[2] + z];
      s.add(
        limb(
          from,
          [w[0] + 0.004 * k, w[1] - 0.06 - (0.085 - Math.abs(i - 1.3) * 0.01) * long, w[2] + z * 1.5],
          0.0095,
          0.005,
        ),
        p.hand,
        b(`hand${side}`),
        0.01,
      );
    }
  }
  if (p.hem > 0 && !robed) {
    const h = hips[1];
    const end = h - p.hem;
    const coat: Shape = {
      f: (x, y, z) => {
        const r = mix(0.13, 0.13 + p.hem * 0.24, smooth(h + 0.15, end, y));
        const w = Math.atan2(z, x);
        const torn = p.rough > 0 ? Math.sin(w * 7) * 0.05 + Math.sin(w * 17) * 0.03 : 0;
        const fold = Math.sin(w * 6 + y * 3) * 0.007;
        return Math.max((Math.hypot(x, z * 1.2) - r + fold) * 0.85, end + torn - y, y - h - 0.16);
      },
      c: [0, h - p.hem / 2 + 0.05, 0],
      r: p.hem / 2 + 0.4,
    };
    // each leg pushes its own side of the hem
    const flow: Skin = (x, y, _z, add) => {
      const t = smooth(h, end, y) * 0.55;
      const side = smooth(-0.1, 0.1, x);
      add(b('hips'), 1 - t);
      add(b('legL'), t * (1 - side));
      add(b('legR'), t * side);
    };
    s.add(crumble(coat), p.body, flow, 0.03);
  }
  if (robed) {
    const h = hips[1];
    const skirt: Shape = {
      f: (x, y, z) => {
        const r = mix(0.155, 0.185, smooth(h, 0.1, y));
        const fold = Math.sin(Math.atan2(z, x) * 5 + y * 2) * 0.006;
        return Math.max((Math.hypot(x, z * 1.15) - r + fold) * 0.9, 0.06 - y, y - h - 0.1);
      },
      c: [0, h / 2, 0],
      r: h / 2 + 0.25,
    };
    const flow: Skin = (x, y, _z, add) => {
      const t = smooth(h * 0.95, h * 0.45, y);
      add(b('hips'), 1 - t);
      add(b(x < 0 ? 'shinL' : 'shinR'), t);
    };
    s.add(skirt, p.body, flow, 0.03);
    s.add(box([0, at('spine')[1] + 0.03, 0.002], [0.128, 0.085, 0.105], 0.08), p.hand, b('spine'), 0.006);
    s.add(box([0, at('spine')[1] + 0.04, 0.12], [0.1, 0.085, 0.045], 0.03), p.hand, b('spine'), 0.01);
  }
  if (p.dress === 'student' || p.dress === 'watchman')
    s.add(crumble(egg([0, hips[1] - 0.005, 0], [0.158, 0.13, 0.12])), p.body, b('hips'), 0.05);
  clay.press(s, { min: [-0.42, -0.02, -0.24], max: [0.42, head[1] + 0.02, 0.2], cell: p.cell }, 0.022);

  const f = new Sculpt();
  const y = head[1];
  f.add(crumble(egg([0, y + 0.1, 0.0], [0.079, 0.108, 0.094])), p.skin, b('head'), 0.02);
  f.add(crumble(egg([0, y + 0.04, -0.03], [0.054, 0.062, 0.058])), p.skin, b('head'), 0.04);
  if (p.face === 'hollow') {
    // no face: a hole burnt in from the front, with a glimmer at the bottom of it
    f.carve(
      crumble(egg([0, y + 0.08, -0.105], [0.052, 0.082, 0.07])),
      0.014,
      paint([0.004, 0.003, 0.003], 0.9, 0, 0, 1),
    );
  } else {
    f.add(limb([0, y + 0.1, -0.09], [0, y + 0.065, -0.1], 0.006, 0.009), p.skin, b('head'), 0.02);
  }
  if (p.dress === 'kimono') {
    f.add(egg([0, y + 0.125, 0.025], [0.088, 0.103, 0.09]), p.body, b('head'), 0.01);
    f.add(egg([0, y + 0.14, 0.12], [0.052, 0.045, 0.045]), p.body, b('head'), 0.02);
  } else if (p.dress === 'student') {
    f.add(egg([0, y + 0.125, 0.018], [0.09, 0.103, 0.095]), p.body, b('head'), 0.01);
    f.add(box([0, y + 0.02, 0.045], [0.075, 0.075, 0.045], 0.035), p.body, b('head'), 0.03);
  } else if (p.dress === 'watchman') {
    f.add(egg([0, y + 0.17, 0.0], [0.108, 0.052, 0.112]), p.body, b('head'), 0.01);
    f.add(limb([-0.05, y + 0.142, -0.1], [0.05, y + 0.142, -0.1], 0.017), p.body, b('head'), 0.02);
  }
  clay.press(f, { min: [-0.13, y - 0.06, -0.17], max: [0.13, y + 0.25, 0.18], cell: Math.min(p.cell, 0.0095) }, 0.012);

  if (p.veil) {
    const rod = at('rod');
    const r = new Sculpt();
    r.add(limb([-0.82, rod[1], rod[2]], [0.82, rod[1], rod[2]], 0.014), CHAR, b('rod'), 0.01);
    clay.press(r, {
      min: [-0.86, rod[1] - 0.04, rod[2] - 0.04],
      max: [0.86, rod[1] + 0.04, rod[2] + 0.04],
      cell: 0.012,
    });
    clay.sheet(
      30,
      26,
      (u, v) => {
        const fold = Math.sin(u * 47) * 0.02 * (0.35 + v) + Math.sin(u * 19 + 1) * 0.025 * v;
        return [(u - 0.5) * 1.56 * (1 - v * 0.04), rod[1] - v * (rod[1] - 0.05), rod[2] - 0.012 + fold];
      },
      (u, v) => paint([0.026, 0.025, 0.028], 0.92, -1, 0.7, Math.min(1, Math.min((1 - v) * 3.4, u * 7, (1 - u) * 7))),
      (_u, v) => {
        const t = smooth(0.12, 0.8, v);
        return [
          [b('rod'), 1 - t],
          [b('hem'), t],
        ];
      },
    );
  }
  return clay.geometry();
}

const CHAR = paint([0.009, 0.0085, 0.009], 0.95);
const DUST = paint([0.02, 0.019, 0.019], 0.95);
const TIPS = paint([0.012, 0.011, 0.012], 0.8, 0, 0, 0.55);
const RESIDUE: SkinLook = {
  relief: 0.0022,
  grain: 70,
  rim: [0.02, 0.025, 0.036],
  edge: [1.6, 0.4, 0.09],
  inner: [1.5, 0.16, 0.05],
  back: [0.3, 0.28, 0.27],
  tall: 1.75,
  body: `
    // burnt through: grey ash lies on it, and the feet thin out into smoke
    float ash=smoothstep(.46,.7,f3(vRest*vec3(23.,31.,23.)+vMore.y*9.));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.021,.022),ash*.7*step(vLook.w,.7));
    float smoke=smoothstep(.62,.05,vRest.y)*.9;
    if(n3(vRest*vec3(34.,20.,34.)+vec3(0.,uTime*-1.6,0.))<smoke*.72)discard;
    float crack=smoothstep(.05,.0,abs(n3(vRest*21.+vMore.y)-.5));
    lit+=vMore.x*vMore.x*crack*.55*(1.-ash);`,
};
const VEIL: SkinLook = {
  ...RESIDUE,
  sheet: true,
  sway: `
    if(aLook.y<-.5){
      float low=clamp((1.75-position.y)/1.6,0.,1.);
      transformed.z+=(sin(position.x*5.+uTime*1.9+vMore.y)+sin(position.x*11.-uTime*2.7+position.y*3.)*.4)*.045*low;
      transformed.x+=sin(uTime*1.3+position.y*3.+vMore.y)*.025*low;
    }`,
  body: `
    if(vLook.y<-.5){
      // the cloth: old bands of grey, water marks, and holes that grow as it is shot
      float ragged=f3(vRest*vec3(9.,7.,1.)+vMore.y)*.6;
      float hole=n3(vec3(vRest.xy*vec2(4.6,3.8),vMore.y*3.))*.68+n3(vec3(vRest.xy*17.,2.))*.32;
      float rip=min(vLook.w-ragged*.5,(1.02-vMore.z*.78-hole)*1.2);
      if(rip<0.)discard;
      float band=smoothstep(.42,.5,abs(fract(vRest.y*2.1+.1)-.5));
      diffuseColor.rgb*=mix(1.,.32,band);
      diffuseColor.rgb*=1.-.6*smoothstep(.05,.0,rip);
      diffuseColor.rgb*=mix(1.,.35,smoothstep(.75,.1,vRest.y+dirt*.3));
      lit=vMore.x*.35*smoothstep(.05,.0,rip);
    }else{
      ${RESIDUE.body ?? ''}
    }`,
};
const base: Build = {
  tall: 1, arm: 1.22, leg: 1, thin: 0.9, body: CHAR, skin: DUST, hand: TIPS, face: 'hollow', dress: 'none', hem: 0.36, rough: 0.024,
  cell: 0.0165, veil: false,
}; // prettier-ignore
function person(p: Build, look: SkinLook): Model {
  const bones = bonesOf(p);
  return { tall: look.tall, bones, shape: () => shapeOf(p, bones), look, girths: [] };
}
export const SHADE = person(base, RESIDUE);
export const CRAWLER = person(
  { ...base, arm: 1.55, leg: 0.94, thin: 0.78, tall: 0.92, hem: 0 },
  { ...RESIDUE, tall: 1.5 },
);
export const VEILED = person(
  { ...base, tall: 1.16, arm: 1.3, leg: 1.12, thin: 0.85, veil: true },
  { ...VEIL, tall: 2.05 },
);

const PALE = paint([0.6, 0.58, 0.54], 0.9);
const CLOTH = paint([0.35, 0.35, 0.36], 0.9);
const ghost = {
  ...base,
  arm: 1,
  thin: 1,
  body: CLOTH,
  skin: PALE,
  hand: PALE,
  face: 'plain' as const,
  rough: 0,
  hem: 0.2,
  cell: 0.013,
};
export const WAITING = person({ ...ghost, dress: 'kimono', tall: 0.94, leg: 0.95 }, RESIDUE);
export const CALLER = person({ ...ghost, dress: 'student', tall: 0.93, leg: 0.95 }, RESIDUE);
export const WATCHMAN = person({ ...ghost, dress: 'watchman' }, RESIDUE);
