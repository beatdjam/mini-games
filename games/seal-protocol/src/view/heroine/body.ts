// Her clothes from the neck down: the white kosode with its collar and hanging sleeves, the pleated hakama, gloves and
// lace-up boots. Everything is skinned in the rest pose of rig.ts.
import * as THREE from 'three';
import { clamp, mix, smooth, type P3 } from './maths.ts';
import type { Outfit } from './outfit.ts';
import { GEAR } from './palette.ts';
import {
  FOREARM,
  HIP_AT,
  SHIN,
  SIDES,
  SIGN,
  SKIRT_COLUMNS,
  SKIRT_LEVELS,
  THIGH,
  UPPER_ARM,
  skirtRadii,
  type Joint,
  type Rig,
  type Side,
} from './rig.ts';
import { softBox, type Look, type Sew, type Weights } from './sew.ts';

// a table of [height, value...] rows, read with soft steps between them
export function profile(rows: readonly (readonly number[])[], y: number, k: number): number {
  if (y <= rows[0][0]) return rows[0][k];
  for (let i = 1; i < rows.length; i++) {
    if (y > rows[i][0]) continue;
    const t = (y - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]);
    const before = rows[Math.max(0, i - 2)];
    const after = rows[Math.min(rows.length - 1, i + 1)];
    const [p0, p1, p2, p3] = [before[k], rows[i - 1][k], rows[i][k], after[k]];
    const t2 = t * t;
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t2 * t);
  }
  return rows[rows.length - 1][k];
}

const power = (v: number, e: number): number => Math.sign(v) * Math.pow(Math.abs(v), e);

export function spineWeights(rig: Rig, y: number): Weights {
  const stops: [number, Joint][] = [
    [0.97, rig.hips],
    [1.07, rig.spine],
    [1.16, rig.waist],
    [1.25, rig.chest],
  ];
  if (y <= stops[0][0]) return [[rig.hips, 1]];
  for (let i = 1; i < stops.length; i++) {
    if (y > stops[i][0]) continue;
    const t = smooth(stops[i - 1][0], stops[i][0], y);
    return [
      [stops[i - 1][1], 1 - t],
      [stops[i][1], t],
    ];
  }
  return [[rig.chest, 1]];
}

// height, half the width, depth to the front, depth to the back
const TORSO = [
  [0.93, 0.142, 0.1, 0.112],
  [1.04, 0.132, 0.092, 0.1],
  [1.13, 0.133, 0.098, 0.097],
  [1.22, 0.145, 0.11, 0.105],
  [1.29, 0.153, 0.104, 0.106],
  [1.335, 0.15, 0.085, 0.096],
  [1.365, 0.118, 0.067, 0.082],
  [1.39, 0.082, 0.056, 0.066],
  [1.408, 0.06, 0.05, 0.056],
] as const;

function torso(sew: Sew, rig: Rig, wear: Outfit): void {
  sew.surface(36, 26, true, wear.robe, (s, t, out) => {
    const y = mix(0.93, 1.408, t);
    const a = s * Math.PI * 2;
    const x = power(Math.sin(a), 0.86) * profile(TORSO, y, 1);
    const f = -Math.cos(a);
    out.p.set(x, y, f < 0 ? power(f, 0.86) * profile(TORSO, y, 2) : power(f, 0.86) * profile(TORSO, y, 3));
    out.weights = spineWeights(rig, y);
    const side: Side = x < 0 ? 0 : 1;
    const shoulder = smooth(0.05, 0.12, Math.abs(x)) * smooth(1.26, 1.33, y);
    const arm = smooth(0.115, 0.16, Math.abs(x)) * smooth(1.24, 1.31, y) * 0.55;
    out.weights = [
      ...out.weights.map(([j, w]): [Joint, number] => [j, w * (1 - shoulder * 0.7) * (1 - arm)]),
      [rig.arms[side].clav, shoulder * 0.7 * (1 - arm)],
      [rig.arms[side].cap, arm],
    ];
  });
  // the high neck underneath
  sew.surface(18, 6, true, wear.under, (s, t, out) => {
    const a = s * Math.PI * 2;
    const y = mix(1.36, 1.466, t);
    const r = mix(0.052, 0.041, smooth(0, 0.6, t));
    out.p.set(Math.sin(a) * r, y, 0.014 - Math.cos(a) * r * 1.02 - t * 0.006);
    const head = smooth(0.45, 1, t) * 0.7;
    out.weights = [
      [rig.chest, (1 - smooth(0, 0.35, t)) * (1 - head)],
      [rig.neck, smooth(0, 0.35, t) * (1 - head)],
      [rig.head, head],
    ];
  });
}

const curveOf = (points: P3[]): THREE.CatmullRomCurve3 =>
  new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));

// which way is off the body at the throat: the collar leans in with the neck
function offNeck(p: THREE.Vector3, out: THREE.Vector3): void {
  out.set(p.x, 0, p.z - 0.012).normalize();
  out.y = smooth(1.33, 1.41, p.y) * 0.75;
  out.normalize();
}
// A band of cloth lying on the body along a line; `lift` moves it off what is underneath.
export function band(
  sew: Sew,
  points: P3[],
  wide: number,
  lift: number,
  look: Look,
  weigh: (y: number) => Weights,
  off: (p: THREE.Vector3, out: THREE.Vector3) => void,
): void {
  const curve = curveOf(points);
  const along = new THREE.Vector3();
  const out3 = new THREE.Vector3();
  const across = new THREE.Vector3();
  sew.surface(4, 26, false, look, (s, t, out) => {
    curve.getPoint(t, out.p);
    curve.getTangent(t, along);
    off(out.p, out3);
    across.crossVectors(along, out3).normalize();
    out.p.addScaledVector(across, (s - 0.5) * wide).addScaledVector(out3, lift + 0.006 * Math.sin(s * Math.PI));
    out.shade = 0.82 + 0.18 * Math.sin(s * Math.PI);
    out.weights = weigh(out.p.y);
  });
}

function collar(sew: Sew, rig: Rig, wear: Outfit): void {
  const weigh = (y: number): Weights => {
    const neck = smooth(1.37, 1.425, y) * 0.35;
    return [...spineWeights(rig, y).map(([j, w]): [Joint, number] => [j, w * (1 - neck)]), [rig.neck, neck]];
  };
  // each half runs from the nape over the shoulder and across the breast; her left one lies on top
  const half = (s: number, grow: number): P3[] => [
    [0, 1.424 + grow * 0.6, 0.07],
    [s * 0.036, 1.421 + grow * 0.6, 0.056],
    [s * 0.06, 1.41 + grow, 0.02],
    [s * 0.058, 1.392 + grow, -0.024],
    [s * 0.036, 1.36 + grow, -0.062],
    [s * 0.002, 1.318 + grow, -0.088],
    [s * -0.038, 1.262 + grow, -0.107],
    [s * -0.07, 1.2 + grow, -0.108],
  ];
  for (const s of [1, -1]) band(sew, half(s, 0.012), 0.032, 0.001 + (s < 0 ? 0.002 : 0), wear.robeEdge, weigh, offNeck);
  for (const s of [1, -1]) band(sew, half(s, 0), 0.034, 0.005 + (s < 0 ? 0.004 : 0), wear.collar, weigh, offNeck);
}

const SLEEVE = 0.442; // m from the shoulder to the cuff
const CUFF_CORD = 0.014; // m from the edge
interface SleeveCut {
  drop: (d: number) => number; // how far the cloth hangs under the arm
  top: (d: number) => number;
  wide: (d: number) => number;
}
const WIDE: SleeveCut = {
  drop: d => 0.076 - 0.012 * smooth(0, 0.14, d) + 0.128 * Math.pow(smooth(0.08, 0.5, d), 1.2),
  top: d => 0.066 - 0.02 * smooth(0, 0.28, d),
  wide: d => 0.078 - 0.022 * smooth(0, 0.3, d),
};
const NARROW: SleeveCut = {
  drop: d => 0.072 - 0.02 * smooth(0, 0.2, d) - 0.008 * smooth(0.3, 0.45, d),
  top: d => 0.07 - 0.024 * smooth(0, 0.28, d),
  wide: d => 0.076 - 0.024 * smooth(0, 0.3, d),
};

function sleeve(sew: Sew, rig: Rig, wear: Outfit, side: Side): void {
  const arm = rig.arms[side];
  const cut = wear.wideSleeves ? WIDE : NARROW;
  const inward = -SIGN[side]; // the hanging side of the cloth, in the arm's own space
  const place = (d: number, a: number, grow: number, out: THREE.Vector3) => {
    const c = Math.cos(a);
    const low = Math.max(0, c);
    const extra = clamp((cut.drop(d) - cut.top(d)) / 0.12);
    // hanging cloth gathers into a few folds near the edge
    const fold = Math.sin(a * 5 + d * 9) * 0.0035 * smooth(0.15, 0.4, d);
    const h = (c > 0 ? c * cut.drop(d) : c * cut.top(d)) + grow * c;
    const z = Math.sin(a) * (cut.wide(d) * (1 - 0.5 * extra * low * low) + grow + fold);
    out.set(inward * h, -d - low * extra * 0.012, z);
    out.applyQuaternion(arm.upper.restQ).add(arm.upper.restP);
  };
  const weigh = (d: number, a: number): Weights => {
    const body = 1 - smooth(-0.035, 0.05, d);
    const elbow = smooth(0.13, UPPER_ARM + 0.01, d);
    const cuff = smooth(UPPER_ARM - 0.02, SLEEVE - 0.02, d);
    const under = Math.max(0, Math.cos(a)) * body * 0.5; // the armpit stays with the chest
    return [
      [arm.clav, body * (1 - under)],
      [rig.chest, body * under],
      [arm.cap, (1 - body) * (1 - elbow)],
      [arm.drapeA, (1 - body) * elbow * (1 - cuff)],
      [arm.drapeB, (1 - body) * elbow * cuff],
    ];
  };
  sew.surface(22, 24, true, wear.robe, (s, t, out) => {
    const d = mix(-0.045, SLEEVE, t);
    const a = s * Math.PI * 2;
    place(d, a, d < 0 ? d * 1.2 : 0, out.p);
    out.weights = weigh(d, a);
    out.shade = 1 - 0.12 * smooth(0.3, 1, Math.cos(a));
  });
  sew.surface(22, 2, true, wear.robeEdge, (s, t, out) => {
    const d = SLEEVE - CUFF_CORD - 0.004 + 0.008 * t;
    place(d, s * Math.PI * 2, 0.0035 * Math.sin(t * Math.PI) + 0.0008, out.p);
    out.weights = weigh(d, s * Math.PI * 2);
  });
  // a second, broken cord: the stitches of a drawn cuff
  if (wear.wideSleeves)
    for (let k = 0; k < 11; k++) {
      sew.surface(2, 1, false, wear.robeEdge, (s, t, out) => {
        const a = ((k + s * 0.45) / 11) * Math.PI * 2;
        const d = SLEEVE - 0.038 + 0.007 * t;
        place(d, a, 0.0022, out.p);
        out.weights = weigh(d, a);
      });
    }
}

function forearm(sew: Sew, rig: Rig, wear: Outfit, side: Side): void {
  const { upper, fore, hand, fingers } = rig.arms[side];
  const s = SIGN[side];
  sew.surface(12, 12, true, wear.under, (u, t, out) => {
    const d = mix(UPPER_ARM + 0.135, UPPER_ARM + FOREARM + 0.004, t);
    const r = mix(0.034, 0.027, smooth(0.34, 0.47, d));
    out.p.set(Math.cos(u * Math.PI * 2) * r, -d, Math.sin(u * Math.PI * 2) * r);
    out.p.applyQuaternion(upper.restQ).add(upper.restP);
    const wrist = smooth(0.44, 0.49, d) * 0.6;
    out.weights = [
      [fore, 1 - wrist],
      [hand, wrist],
    ];
  });
  const g = wear.glove;
  const pad: Look = { ...g, color: GEAR.rubber, rough: 0.55 };
  sew.cyl(hand, 0.0285, 0.03, 0.036, g, { y: 0.012 });
  sew.cyl(hand, 0.031, 0.031, 0.012, pad, { y: 0.014 });
  sew.box(hand, 0.03, 0.088, 0.076, g, { y: -0.047, z: -0.001, r: 0.0125 });
  sew.box(hand, 0.012, 0.022, 0.068, pad, { x: s * 0.0145, y: -0.08, r: 0.005 }); // the knuckles
  sew.box(hand, 0.026, 0.05, 0.034, g, { x: -s * 0.006, y: -0.03, z: -0.026, rx: 0.35, r: 0.012 });
  const finger = (pair: [Joint, Joint], z: number, w: number, a: number, b: number) => {
    sew.box(pair[0], w, a + w * 0.7, w, g, { y: -a / 2, z, r: w * 0.42 });
    sew.box(pair[1], w * 0.92, b + w * 0.6, w * 0.92, g, { y: -b / 2, z, r: w * 0.42 });
  };
  finger(fingers.index, 0, 0.018, 0.036, 0.034);
  finger(fingers.middle, 0, 0.0185, 0.04, 0.038);
  finger(fingers.rest, -0.009, 0.0178, 0.037, 0.035);
  finger(fingers.rest, 0.009, 0.0162, 0.03, 0.028);
  finger(fingers.thumb, 0, 0.0195, 0.036, 0.03);
}

const PLEATS = 20;
// how deep the cloth is folded at an angle: 0 on a ridge .. 1 in a crease. The folds all lie to one side.
const pleat = (a: number): number => {
  const f = ((((a / (Math.PI * 2)) * PLEATS) % 1) + 1) % 1;
  return f < 0.78 ? smooth(0, 1, f / 0.78) * 0.9 : 1 - smooth(0.78, 1, f);
};

function skirt(sew: Sew, rig: Rig, wear: Outfit): void {
  const top = 1.045;
  const hem = SKIRT_LEVELS[SKIRT_LEVELS.length - 1];
  const weigh = (a: number, y: number): Weights => {
    if (y >= SKIRT_LEVELS[0]) {
      const w = smooth(1.0, 1.06, y) * 0.6;
      return [
        [rig.hips, 1 - w],
        [rig.spine, w],
      ];
    }
    const column = (a / (Math.PI * 2)) * SKIRT_COLUMNS;
    const c0 = Math.floor(column) % SKIRT_COLUMNS;
    const c1 = (c0 + 1) % SKIRT_COLUMNS;
    const f = smooth(0, 1, column - Math.floor(column)) * 0.5 + (column - Math.floor(column)) * 0.5;
    let level = 0;
    while (level < SKIRT_LEVELS.length - 2 && y < SKIRT_LEVELS[level + 1]) level++;
    // around a joint the cloth takes half of either side
    const near = 0.075;
    const start = SKIRT_LEVELS[level];
    const end = SKIRT_LEVELS[level + 1];
    let other = -1;
    let share = 0;
    if (level > 0 && y > start - near) {
      other = level - 1;
      share = 0.5 * (1 - smooth(0, near, start - y));
    } else if (level < SKIRT_LEVELS.length - 2 && y < end + near) {
      other = level + 1;
      share = 0.5 * (1 - smooth(0, near, y - end));
    }
    const hips = level === 0 ? 1 - smooth(0, 0.12, start - y) : 0;
    const out: Weights = [];
    if (hips > 0) out.push([rig.hips, hips]);
    for (const [c, w] of [
      [c0, 1 - f],
      [c1, f],
    ]) {
      out.push([rig.skirt[c][level], w * (1 - share) * (1 - hips)]);
      if (other >= 0) out.push([rig.skirt[c][other], w * share * (1 - hips)]);
    }
    return out;
  };
  const place = (a: number, y: number, grow: number, out: THREE.Vector3): number => {
    const [rx, rz] = skirtRadii(y);
    const deep = pleat(a);
    const depth = mix(0.005, 0.036, smooth(1.02, 0.4, y)) * deep;
    const n = 0.92;
    out.set(
      power(Math.sin(a), n) * (rx - depth + 0.012 + grow),
      y,
      -power(Math.cos(a), n) * (rz - depth + 0.012 + grow),
    );
    return deep;
  };
  const around = PLEATS * 8;
  sew.surface(around, 22, true, wear.skirt, (s, t, out) => {
    const y = mix(top, hem - 0.012, t);
    const a = s * Math.PI * 2;
    const deep = place(a, y, 0, out.p);
    out.shade = 1 - 0.62 * Math.pow(deep, 1.6) * mix(0.45, 1, t);
    out.weights = weigh(a, y);
  });
  // the turned-up hem, so the edge has a thickness
  sew.surface(around, 1, true, wear.skirt, (s, t, out) => {
    const a = s * Math.PI * 2;
    const y = hem - 0.012 + t * 0.05;
    place(a, y, -t * 0.012, out.p);
    out.shade = 0.35;
    out.weights = weigh(a, y);
  });
  // the waistband, two turns of the sash, and the stiff board at the small of the back
  for (const [y, h, grow, look] of [
    [1.043, 0.05, 0.006, wear.skirt],
    [1.062, 0.026, 0.012, wear.sash],
    [1.03, 0.022, 0.012, wear.sash],
  ] as [number, number, number, Look][])
    sew.surface(36, 4, true, look, (s, t, out) => {
      const a = s * Math.PI * 2;
      const yy = y + (t - 0.5) * h;
      const puff = Math.sin(t * Math.PI) * 0.006 + grow;
      out.p.set(Math.sin(a) * (0.136 + puff), yy, -Math.cos(a) * (0.1 + puff));
      out.weights = spineWeights(rig, yy);
    });
  // the ends of the sash hang behind
  for (const side of SIDES) {
    const joint = rig.tails[side];
    sew.add(joint, new THREE.PlaneGeometry(0.03, 0.3, 1, 5), wear.sash, { y: -0.16, z: 0.004 });
  }
}

function legs(sew: Sew, rig: Rig, wear: Outfit): void {
  const boot: Look = { color: GEAR.leather, rough: 0.42 };
  const sole: Look = { color: GEAR.rubber, rough: 0.85 };
  const lace: Look = { color: GEAR.lace, rough: 0.8 };
  for (const side of SIDES) {
    const { thigh, shin, foot, toe } = rig.legs[side];
    const x = SIGN[side] * HIP_AT[0];
    // a hakama is divided: each leg has its own cloth under the pleats
    sew.surface(14, 14, true, wear.skirt, (s, t, out) => {
      const d = t * (THIGH + SHIN - 0.2);
      const r = mix(0.088, 0.104, smooth(0.2, 0.6, d)) * (1 + 0.05 * Math.sin(s * Math.PI * 14));
      const a = s * Math.PI * 2;
      out.p.set(x + Math.sin(a) * r, HIP_AT[1] - d, HIP_AT[2] - Math.cos(a) * r);
      out.shade = 0.62 + 0.14 * Math.sin(s * Math.PI * 14);
      const knee = smooth(THIGH - 0.05, THIGH + 0.05, d);
      out.weights = [
        [thigh, 1 - knee],
        [shin, knee],
      ];
    });
    const ankleY = foot.restP.y;
    const z0 = foot.restP.z;
    // the shaft
    sew.surface(16, 8, true, boot, (s, t, out) => {
      const y = mix(0.06, 0.315, t);
      const r = mix(0.043, 0.057, smooth(0.08, 0.3, y));
      const a = s * Math.PI * 2;
      out.p.set(x + Math.sin(a) * r, y, z0 + 0.006 - Math.cos(a) * r * 1.08);
      const up = smooth(ankleY - 0.02, ankleY + 0.05, y);
      out.weights = [
        [foot, 1 - up],
        [shin, up],
      ];
    });
    sew.cyl(shin, 0.0595, 0.0595, 0.02, boot, { y: 0.31 - shin.restP.y, z: 0.004 });
    // the foot, from the heel to the toe
    sew.surface(14, 14, true, boot, (s, t, out) => {
      const z = mix(0.068, -0.182, t);
      const a = s * Math.PI * 2;
      const round = Math.sqrt(clamp(1 - Math.pow(Math.abs(t * 2 - 1), 5)));
      const high = mix(0.105, 0.052, smooth(0.25, 0.8, t)) * round;
      const wide = mix(0.034, 0.044, smooth(0.2, 0.7, t)) * round;
      const c = Math.cos(a);
      out.p.set(x + Math.sin(a) * wide, 0.018 + (c > 0 ? power(c, 0.8) * high : 0), z);
      const bend = smooth(0.09, 0.12, -z);
      out.weights = [
        [foot, 1 - bend],
        [toe, bend],
      ];
    });
    const tread = (joint: Joint, w: number, d: number, z: number, h = 0.022) =>
      sew.box(joint, w, h, d, sole, { y: h / 2 - joint.restP.y, z: z - joint.restP.z, r: 0.006 });
    tread(foot, 0.076, 0.085, 0.03, 0.03);
    tread(foot, 0.082, 0.1, -0.055);
    tread(toe, 0.092, 0.086, -0.142);
    sew.box(toe, 0.08, 0.024, 0.03, sole, { y: 0.032 - toe.restP.y, z: -0.168 - toe.restP.z, r: 0.01 });
    // laces up the front
    for (let k = 0; k < 9; k++) {
      const y = 0.125 + k * 0.021;
      const r = mix(0.043, 0.057, smooth(0.08, 0.3, y));
      sew.box(shin, 0.044, 0.0055, 0.006, lace, {
        y: y - shin.restP.y,
        z: 0.006 - r * 1.08 - 0.003,
        rz: (k % 2 ? 1 : -1) * 0.22,
        r: 0.002,
      });
    }
    sew.add(shin, softBox(0.016, 0.05, 0.01, 0.004), lace, { y: 0.318 - shin.restP.y, z: 0.066 }); // pull tab
  }
}

export function sewBody(sew: Sew, rig: Rig, wear: Outfit): void {
  torso(sew, rig, wear);
  collar(sew, rig, wear);
  for (const side of SIDES) {
    sleeve(sew, rig, wear, side);
    forearm(sew, rig, wear, side);
  }
  skirt(sew, rig, wear);
  legs(sew, rig, wear);
}
