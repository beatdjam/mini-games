// Her head: a face with its features painted on (atlas.ts), black hair combed back into one long tail, long locks in
// front of the ears, and the folded white paper on the tie.
import * as THREE from 'three';
import { FACE_MIDDLE, FACE_SPAN } from './atlas.ts';
import { profile } from './body.ts';
import { clamp, mix, smooth, type P3 } from './maths.ts';
import { GEAR, HAIR_COLOR, INK } from './palette.ts';
import { HAIR_AT, HAIR_JOINTS, HAIR_STEP, LOCK_AT, LOCK_STEP, SIDES, SIGN, type Joint, type Rig } from './rig.ts';
import { KIND, type Look, type Sew, type Weights } from './sew.ts';

// height, half the width, depth to the front, depth to the back
const HEAD = [
  [1.4365, 0.008, 0.07, -0.058],
  [1.4405, 0.02, 0.0765, -0.045],
  [1.449, 0.0322, 0.0815, -0.022],
  [1.462, 0.0425, 0.083, 0.005],
  [1.482, 0.0522, 0.0815, 0.038],
  [1.505, 0.0605, 0.081, 0.068],
  [1.53, 0.0655, 0.0785, 0.086],
  [1.552, 0.069, 0.081, 0.092],
  [1.575, 0.071, 0.0835, 0.095],
  [1.6, 0.0705, 0.081, 0.095],
  [1.622, 0.065, 0.072, 0.088],
  [1.64, 0.053, 0.056, 0.073],
  [1.652, 0.035, 0.036, 0.05],
  [1.659, 0.012, 0.012, 0.018],
] as const;
const ROUND = 0.9; // of the slices: 1 is an ellipse, less is squarer
const TOP = 1.659;
const power = (v: number, e: number): number => Math.sign(v) * Math.pow(Math.abs(v), e);

function headPoint(a: number, y: number, grow: number, out: THREE.Vector3): THREE.Vector3 {
  const c = Math.cos(a);
  const wide = profile(HEAD, y, 1) + grow;
  const front = profile(HEAD, y, 2) + grow;
  const back = profile(HEAD, y, 3) + grow;
  const middle = Math.min(0, back) * 0.5; // the jaw does not reach back to the axis
  const z = c > 0 ? middle - power(c, ROUND) * (front + middle) : middle + power(-c, ROUND) * (back - middle);
  return out.set(power(Math.sin(a), ROUND) * wide, y, z);
}
// how far the face reaches at a point seen from the front
function frontZ(x: number, y: number): number {
  const wide = profile(HEAD, y, 1);
  const side = clamp(Math.abs(x) / wide);
  return -profile(HEAD, y, 2) * Math.pow(Math.max(0, 1 - Math.pow(side, 2 / ROUND)), ROUND / 2);
}
const bump = (v: number, middle: number, wide: number): number => Math.exp(-(((v - middle) / wide) ** 2));

function face(sew: Sew, rig: Rig): void {
  const skin: Look = { color: '#ffffff', rough: 0.62, kind: KIND.face };
  sew.surface(64, 60, true, skin, (s, t, out) => {
    // finer towards the middle of the face
    const a = s * Math.PI * 2;
    const y = mix(1.4365, TOP, t);
    headPoint(a - 0.35 * Math.sin(a), y, 0, out.p);
    const { p } = out;
    if (p.z < -0.02) {
      const bridge = smooth(1.55, 1.503, y) * smooth(1.4905, 1.5005, y);
      p.z -= 0.0115 * bridge * bump(p.x, 0, 0.0052 + 0.0016 * bridge);
      p.z -= 0.003 * bump(p.x, 0, 0.008) * bump(y, 1.545, 0.02);
      p.z -= 0.0032 * bump(p.x, 0, 0.014) * bump(y, 1.4715, 0.0065); // lips
      p.z += 0.0022 * bump(p.x, 0, 0.016) * bump(y, 1.4605, 0.004);
      p.z += 0.0042 * bump(Math.abs(p.x), 0.031, 0.014) * bump(y, 1.5365, 0.011); // sockets
    }
    out.u = (0.5 + p.x / FACE_SPAN) * 0.5;
    out.v = 0.5 + 0.5 * clamp(0.5 + (y - FACE_MIDDLE) / FACE_SPAN, 0.02, 0.98);
    out.weights = [[rig.head, 1]];
  });
  const flesh: Look = { color: INK.skin, rough: 0.62 };
  for (const s of SIGN)
    sew.ball(rig.head, 0.02, flesh, {
      x: s * 0.0685,
      y: 1.523 - rig.head.restP.y,
      z: 0.008 - rig.head.restP.z,
      sx: 0.35,
      sy: 1.35,
      sz: 0.8,
      ry: s * 0.35,
    });
}

const cap: Look = { color: HAIR_COLOR, rough: 0.42, kind: KIND.hair };
const loose: Look = { color: HAIR_COLOR, rough: 0.42, kind: KIND.strand };

// A lock of hair along a line, flat against `middle`, pointed at the end.
function lock(
  sew: Sew,
  points: P3[],
  middle: P3,
  size: (t: number) => [number, number],
  weigh: (p: THREE.Vector3, t: number) => Weights,
  steps = 12,
): void {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const along = new THREE.Vector3();
  const off = new THREE.Vector3();
  const across = new THREE.Vector3();
  sew.surface(8, steps, true, loose, (s, t, out) => {
    const a = s * Math.PI * 2;
    curve.getPoint(t, out.p);
    curve.getTangent(t, along);
    off.set(out.p.x - middle[0], out.p.y - middle[1], out.p.z - middle[2]);
    off.addScaledVector(along, -off.dot(along)).normalize();
    across.crossVectors(along, off);
    const [wide, thick] = size(t);
    out.weights = weigh(out.p, t);
    out.p.addScaledVector(across, Math.cos(a) * wide).addScaledVector(off, Math.sin(a) * thick);
  });
}

function hairline(a: number): number {
  const side = Math.abs(a > Math.PI ? a - Math.PI * 2 : a); // 0 at the front .. pi at the back
  const temple = mix(1.622, 1.552, smooth(0.75, 1.25, side));
  const ear = mix(temple, 1.545, smooth(1.25, 1.6, side));
  return mix(ear, 1.466, smooth(1.65, 2.3, side));
}

function hairOnHead(sew: Sew, rig: Rig): void {
  const crown = 1.6755;
  sew.surface(60, 22, true, cap, (s, t, out) => {
    const a = s * Math.PI * 2;
    const low = hairline(a);
    const y = crown - (crown - low) * (1 - Math.cos((t * Math.PI) / 2));
    const inner = Math.min(TOP - 0.0002, 1.55 + (y - 1.55) * ((TOP - 1.55) / (crown - 1.55)));
    const lift = 0.0125 - 0.009 * smooth(0.8, 1, t);
    headPoint(a, y < 1.55 ? y : inner, lift * smooth(0, 0.35, t) + 0.0005, out.p);
    out.p.y = y;
    // the nape: the neck is narrower than the jaw, and the hair is drawn up from it
    const behind = smooth(0.25, 0.8, -Math.cos(a));
    if (y < 1.5) out.p.z = Math.max(out.p.z, mix(0.056, 0.078, smooth(1.462, 1.5, y)) * behind);
    out.shade = 0.7 + 0.3 * smooth(1, 0.7, t);
    out.weights = [[rig.head, 1]];
  });
  // gathered into the tie
  sew.surface(16, 6, true, cap, (s, t, out) => {
    const a = s * Math.PI * 2;
    const r = mix(0.05, 0.0165, Math.pow(t, 0.6));
    out.p.set(Math.sin(a) * r, HAIR_AT[1] + Math.cos(a) * r * 0.95, mix(0.088, HAIR_AT[2] + 0.004, t));
    out.weights = [[rig.head, 1]];
  });
  const onHead = (): Weights => [[rig.head, 1]];
  // the fringe: two layers of broad locks, cut at the brows
  const over = (px: number, py: number, off: number): P3 => [px, py, frontZ(px, Math.min(py, 1.65)) - off];
  const fringe = (x: number, tip: number, wide: number, off: number) =>
    lock(
      sew,
      [
        [x * 0.5, 1.668, -0.004],
        over(x * 0.72, 1.655, 0.011 + off),
        over(x * 0.92, 1.618, 0.012 + off),
        over(x, 1.588, 0.0095 + off),
        over(x * 1.02, tip, 0.006 + off),
      ],
      [0, 1.57, 0.01],
      t => [
        wide * mix(0.7, 1, smooth(0, 0.45, t)) * (1 - 0.8 * Math.pow(smooth(0.72, 1, t), 1.6)),
        0.0046 * smooth(0, 0.3, t) * (1 - 0.7 * t * t) + 0.0004,
      ],
      onHead,
      14,
    );
  for (const [x, tip, wide] of [
    [-0.061, 1.546, 0.012],
    [-0.043, 1.5525, 0.013],
    [-0.022, 1.5505, 0.0135],
    [0.001, 1.5535, 0.013],
    [0.023, 1.549, 0.0135],
    [0.044, 1.553, 0.013],
    [0.0615, 1.545, 0.012],
  ])
    fringe(x, tip, wide, 0);
  for (const [x, tip, wide] of [
    [-0.052, 1.556, 0.009],
    [-0.031, 1.546, 0.0075],
    [-0.009, 1.557, 0.009],
    [0.012, 1.5445, 0.007],
    [0.035, 1.5575, 0.009],
    [0.054, 1.549, 0.008],
  ])
    fringe(x, tip, wide, 0.003);
  for (const side of SIDES) {
    const s = SIGN[side];
    const chain = rig.locks[side];
    const bottom = LOCK_AT[1] - 2.55 * LOCK_STEP;
    const weigh = (p: THREE.Vector3): Weights => {
      const d = (LOCK_AT[1] - p.y) / LOCK_STEP;
      if (d <= 0) return [[rig.head, 1]];
      return chainWeights(chain, d);
    };
    // cut straight below the chin, in three layers
    for (const [dx, dz, cut] of [
      [0, 0, 0],
      [0.002, 0.017, 0.014],
      [-0.005, -0.014, 0.022],
      [-0.0075, -0.024, 0.075],
    ]) {
      lock(
        sew,
        [
          [s * 0.036, 1.662, -0.02 + dz * 0.6],
          [s * 0.0665, 1.625, -0.028 + dz * 0.8],
          [s * (0.0775 + dx), 1.58, -0.03 + dz],
          [s * (0.0765 + dx), 1.53, -0.031 + dz],
          [s * (0.072 + dx), 1.46, -0.033 + dz],
          [s * (0.071 + dx), bottom + cut, -0.035 + dz],
        ],
        [0, 1.5, -0.0],
        t => [
          0.0125 * mix(0.5, 1, smooth(0, 0.2, t)) * (1 - 0.35 * smooth(0.9, 1, t)),
          0.0056 * smooth(0, 0.18, t) * (1 - 0.6 * smooth(0.85, 1, t)) + 0.0004,
        ],
        weigh,
        20,
      );
    }
  }
}

// weights along a chain of joints one step apart, `d` steps from the first
function chainWeights(chain: Joint[], d: number): Weights {
  const at = clamp(d, 0, chain.length - 0.001);
  const k = Math.floor(at);
  const f = at - k;
  if (f < 0.5) {
    const w = 0.5 - 0.5 * smooth(0, 0.5, f);
    return k > 0
      ? [
          [chain[k], 1 - w],
          [chain[k - 1], w],
        ]
      : [[chain[k], 1]];
  }
  const w = 0.5 * smooth(0.5, 1, f);
  return k < chain.length - 1
    ? [
        [chain[k], 1 - w],
        [chain[k + 1], w],
      ]
    : [[chain[k], 1]];
}

function tail(sew: Sew, rig: Rig): void {
  const [, y0, z0] = HAIR_AT;
  const long = HAIR_JOINTS * HAIR_STEP;
  const full = (d: number) =>
    mix(0.0165, 0.047, smooth(0, 0.14, d)) * (1 - 0.45 * smooth(0.3, long, d)) * (1 - 0.6 * smooth(0.52, long, d));
  const weigh = (d: number) => chainWeights(rig.hair, d / HAIR_STEP);
  sew.surface(20, 26, true, loose, (s, t, out) => {
    const a = s * Math.PI * 2;
    const d = t * long * 0.97;
    const r = full(d) * (1 + 0.1 * Math.sin(a * 5 + d * 14) + 0.05 * Math.sin(a * 9 - d * 20)) * (t > 0.97 ? 0.2 : 1);
    out.p.set(Math.sin(a) * r, y0 - d, z0 + Math.cos(a) * r * 0.72);
    out.shade = 0.85 + 0.15 * Math.sin(a * 5 + d * 14);
    out.weights = weigh(d);
  });
  // strands of their own lengths around the bundle
  const STRANDS = 9;
  for (let k = 0; k < STRANDS; k++) {
    const a0 = (k / STRANDS) * Math.PI * 2 + 0.3;
    const end = long * (0.72 + 0.3 * ((k * 4) % 7) * (1 / 6));
    const points: P3[] = [];
    for (let i = 0; i <= 7; i++) {
      const d = (i / 7) * end;
      const a = a0 + d * 1.3;
      const r = full(Math.min(d, long * 0.8)) * mix(0.86, 1.05, smooth(0.4, 1, i / 7));
      points.push([Math.sin(a) * r, y0 - d, z0 + Math.cos(a) * r * 0.74]);
    }
    lock(
      sew,
      points,
      [0, y0 - long / 2, z0],
      t => [0.0135 * smooth(-0.15, 0.25, t) * (1 - 0.88 * smooth(0.6, 1, t)), 0.006 * (1 - 0.6 * t)],
      p => weigh(y0 - p.y),
      18,
    );
  }
}

// The paper on the tie: a white wrap, two stiff folded wings and two streamers, held by a red cord.
function paperTie(sew: Sew, rig: Rig): void {
  const paper: Look = { color: GEAR.paper, rough: 0.75 };
  const cord: Look = { color: GEAR.cord, rough: 0.6 };
  const { head } = rig;
  const tie = { y: HAIR_AT[1] - head.restP.y, z: HAIR_AT[2] - head.restP.z };
  sew.cyl(head, 0.0215, 0.0235, 0.03, paper, { ...tie, z: tie.z - 0.006, rx: Math.PI / 2 - 0.25 });
  for (const dz of [-0.013, -0.006, 0.001])
    sew.add(head, new THREE.TorusGeometry(0.0232, 0.0026, 6, 16), cord, { y: tie.y, z: tie.z + dz, rx: -0.25 });
  const wing = (joint: Joint, s: number, rise: number, long: number, wide: number, back: number) => {
    const out3 = new THREE.Vector3(s * Math.cos(rise), Math.sin(rise), back).normalize();
    const up = new THREE.Vector3(-s * Math.sin(rise), Math.cos(rise), 0.1).normalize();
    const off = new THREE.Vector3().crossVectors(out3, up).multiplyScalar(s);
    // folded along its middle like a paper dart, cut aslant at the end
    sew.surface(4, 6, false, paper, (a, t, out) => {
      const across = (a - 0.5) * 2;
      const w = (wide / 2) * mix(0.3, 1, smooth(0, 0.5, t));
      const d = t * long * (1 - 0.13 * across * t);
      out.p.copy(joint.restP);
      out.p.addScaledVector(out3, 0.008 + d).addScaledVector(up, across * w);
      out.p.addScaledVector(off, Math.abs(across) * w * 0.5 + 0.02 * t * t);
      out.shade = Math.abs(across) < 0.1 ? 0.78 : 1;
      out.weights = [[joint, 1]];
    });
  };
  for (const side of SIDES) {
    const joint = rig.wings[side];
    const s = SIGN[side];
    wing(joint, s, 0.5, 0.15, 0.062, 0.2);
    wing(joint, s, -0.12, 0.1, 0.045, 0.3);
    // a folded streamer
    let x = s * 0.02;
    for (let k = 0; k < 4; k++) {
      sew.sheet(joint, 0.024, 0.05, paper, {
        x,
        y: -0.045 - k * 0.043,
        z: 0.036 + (k % 2) * 0.003,
        ry: s * 0.3 + (k % 2 ? 0.25 : -0.25),
        rz: s * 0.12,
        shade: k % 2 ? 0.86 : 1,
      });
      x += s * 0.0125;
    }
    sew.tube(
      joint,
      [
        [0, 0, 0.02],
        [s * 0.022, 0.016, 0.034],
        [s * 0.044, 0.004, 0.034],
        [s * 0.026, -0.01, 0.034],
        [0, 0, 0.026],
      ],
      0.0024,
      cord,
    );
    sew.tube(
      joint,
      [
        [0, 0, 0.026],
        [s * 0.012, -0.04, 0.042],
        [s * 0.01, -0.11, 0.043],
      ],
      0.0024,
      cord,
    );
    sew.ball(joint, 0.006, cord, { x: s * 0.01, y: -0.114, z: 0.043 });
  }
}

export function sewHead(sew: Sew, rig: Rig): void {
  face(sew, rig);
  hairOnHead(sew, rig);
  tail(sew, rig);
  paperTie(sew, rig);
}
