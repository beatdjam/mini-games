// What she carries over the clothes: a plate carrier with magazines, a radio and charms, a belt with pouches, the
// scroll case at the small of the back, the kagura bell, and the paper and the bandage she takes out.
import * as THREE from 'three';
import { BADGE_RECT, CHARM_RECT, LABEL_RECT, TAG_RECT } from './atlas.ts';
import { band, spineWeights } from './body.ts';
import { mix, smooth, type P3 } from './maths.ts';
import { AMMO_COLOR, GEAR } from './palette.ts';
import { SIGN, type Joint, type Rig } from './rig.ts';
import { KIND, type Look, type Place, type Sew } from './sew.ts';

const nylon: Look = { color: GEAR.nylon, rough: 0.82, kind: KIND.cloth };
const webbing: Look = { color: GEAR.webbing, rough: 0.8 };
const pouch: Look = { color: GEAR.pouch, rough: 0.82, kind: KIND.cloth };
const edge: Look = { color: GEAR.edge, rough: 0.8 };
const rubber: Look = { color: GEAR.rubber, rough: 0.55 };
const steel: Look = { color: GEAR.steel, rough: 0.4, metal: 0.8 };
const brass: Look = { color: GEAR.brass, rough: 0.35, metal: 0.9 };
const lacquer: Look = { color: GEAR.lacquer, rough: 0.28 };
const paper: Look = { color: '#ffffff', rough: 0.8 };

// a place given from the ground between her feet, for a joint that rests unturned
const from = (j: Joint, x: number, y: number, z: number, o: Place = {}): Place => ({
  ...o,
  x: x - j.restP.x,
  y: y - j.restP.y,
  z: z - j.restP.z,
});

function plates(sew: Sew, rig: Rig): void {
  const { chest } = rig;
  sew.box(chest, 0.236, 0.265, 0.034, nylon, from(chest, 0, 1.19, -0.133, { rx: 0.05 }));
  sew.box(chest, 0.256, 0.3, 0.036, nylon, from(chest, 0, 1.198, 0.134, { rx: 0.03 }));
  sew.box(chest, 0.2, 0.05, 0.03, nylon, from(chest, 0, 1.345, 0.125, { rx: -0.25 }));
  for (const y of [1.085, 1.125, 1.165, 1.205, 1.245])
    sew.box(chest, 0.238, 0.017, 0.008, webbing, { ...from(chest, 0, y, 0.154 - (y - 1.085) * 0.03), r: 0.003 });
  for (const s of SIGN) sew.box(chest, 0.012, 0.29, 0.01, edge, from(chest, s * 0.123, 1.198, 0.15, { rx: 0.03 }));
  // a handle to drag her out by
  sew.tube(
    chest,
    [
      [-0.045, 0.118, 0.13],
      [-0.03, 0.137, 0.148],
      [0.03, 0.137, 0.148],
      [0.045, 0.118, 0.13],
    ],
    0.007,
    webbing,
  );
  // the band around the ribs
  sew.surface(40, 6, true, nylon, (s, t, out) => {
    const a = s * Math.PI * 2;
    const y = mix(1.085, 1.225, t);
    const puff = 0.004 * Math.sin(t * Math.PI);
    out.p.set(Math.sin(a) * (0.151 + (y - 1.08) * 0.05 + puff), y, -Math.cos(a) * (0.112 + puff) + 0.002);
    out.shade = t === 0 || t === 1 ? 0.7 : 1;
    out.weights = [[chest, 1]];
  });
  const off = (p: THREE.Vector3, out: THREE.Vector3) => {
    out.set(p.x * 0.35, p.y - 1.24, p.z - 0.005).normalize();
  };
  const chestOnly = () => spineWeights(rig, 2);
  for (const s of SIGN) {
    const strap: P3[] = [
      [s * 0.083, 1.27, -0.122],
      [s * 0.086, 1.325, -0.105],
      [s * 0.09, 1.366, -0.055],
      [s * 0.092, 1.385, 0.01],
      [s * 0.09, 1.374, 0.07],
      [s * 0.086, 1.335, 0.115],
      [s * 0.084, 1.29, 0.132],
    ];
    band(sew, strap, 0.05, 0.01, nylon, chestOnly, off);
    band(sew, strap, 0.024, 0.016, webbing, chestOnly, off);
    sew.box(chest, 0.036, 0.024, 0.012, rubber, from(chest, s * 0.085, 1.31, -0.13, { rx: 0.5 }));
  }
  // the rifle's strap, from her left shoulder down to the right hip and up across the back
  const sling: P3[] = [
    [-0.055, 1.39, 0.02],
    [-0.05, 1.345, -0.108],
    [0.01, 1.22, -0.172],
    [0.09, 1.1, -0.15],
    [0.155, 1.045, -0.05],
    [0.158, 1.045, 0.06],
    [0.09, 1.12, 0.158],
    [0, 1.25, 0.168],
    [-0.05, 1.35, 0.152],
    [-0.055, 1.392, 0.06],
    [-0.055, 1.39, 0.02],
  ];
  band(sew, sling, 0.026, 0.003, webbing, chestOnly, (p, out) => {
    out.set(p.x, (p.y - 1.33) * smooth(1.33, 1.39, p.y) * 8, p.z).normalize();
  });
}

// Three magazines on the chest, each with the colour of its rounds on the flap.
function magazines(sew: Sew, rig: Rig): void {
  const { chest } = rig;
  for (const [k, ammo] of (['salt', 'iron', 'paper'] as const).entries()) {
    const x = (k - 1) * 0.077;
    sew.box(chest, 0.07, 0.125, 0.034, pouch, from(chest, x, 1.135, -0.166, { rx: 0.04 }));
    sew.box(chest, 0.055, 0.05, 0.024, steel, from(chest, x, 1.208, -0.163, { rx: 0.04 }));
    sew.box(chest, 0.022, 0.1, 0.008, webbing, from(chest, x, 1.175, -0.186, { rx: 0.04 }));
    sew.box(
      chest,
      0.03,
      0.022,
      0.007,
      { color: AMMO_COLOR[ammo], rough: 0.6 },
      from(chest, x, 1.128, -0.189, { rx: 0.04 }),
    );
  }
  sew.box(chest, 0.1, 0.034, 0.01, webbing, from(chest, 0.045, 1.272, -0.15, { rx: 0.1 }));
  sew.sheet(chest, 0.062, 0.031, paper, from(chest, 0.045, 1.272, -0.1565, { rx: -0.1, ry: Math.PI }), LABEL_RECT);
}

function radio(sew: Sew, rig: Rig): void {
  const { chest, head } = rig;
  // on the back of her left shoulder
  sew.box(chest, 0.062, 0.12, 0.04, pouch, from(chest, -0.088, 1.262, 0.176, { rx: 0.03 }));
  sew.box(chest, 0.052, 0.05, 0.03, rubber, from(chest, -0.088, 1.336, 0.174, { rx: 0.03 }));
  sew.cyl(chest, 0.0065, 0.0065, 0.022, brass, from(chest, -0.074, 1.37, 0.174));
  sew.cyl(chest, 0.0035, 0.005, 0.23, rubber, from(chest, -0.108, 1.468, 0.186, { rx: 0.1, rz: 0.06 }));
  sew.ball(chest, 0.006, rubber, from(chest, -0.115, 1.582, 0.198));
  // the talk button on the strap, its wire, and the lamp beside it
  sew.box(chest, 0.036, 0.055, 0.022, rubber, from(chest, -0.088, 1.262, -0.158, { rx: 0.12 }));
  sew.cyl(chest, 0.009, 0.009, 0.006, webbing, from(chest, -0.088, 1.264, -0.171, { rx: Math.PI / 2 }));
  sew.tube(
    chest,
    [
      [-0.088, 0.055, -0.165],
      [-0.075, 0.115, -0.135],
      [-0.062, 0.165, -0.06],
      [-0.075, 0.13, 0.08],
      [-0.09, 0.11, 0.15],
    ],
    0.0035,
    rubber,
    18,
  );
  sew.cyl(chest, 0.013, 0.013, 0.05, steel, from(chest, 0.09, 1.305, -0.142, { rx: Math.PI / 2 }));
  sew.cyl(
    chest,
    0.011,
    0.011,
    0.003,
    { color: GEAR.lens, rough: 0.2 },
    from(chest, 0.09, 1.305, -0.168, { rx: Math.PI / 2 }),
  );
  // the headset: one cup on her left ear and a thin arm to the mouth
  sew.cyl(head, 0.024, 0.026, 0.018, rubber, from(head, -0.083, 1.522, 0.008, { rz: Math.PI / 2, seg: 14 } as Place));
  sew.cyl(head, 0.012, 0.012, 0.022, webbing, from(head, -0.087, 1.522, 0.008, { rz: Math.PI / 2 }));
  const hx = head.restP;
  sew.tube(
    head,
    [
      [-0.088, 1.515 - hx.y, -0.0],
      [-0.083, 1.487 - hx.y, -0.045],
      [-0.06, 1.466 - hx.y, -0.082],
      [-0.034, 1.462 - hx.y, -0.1],
    ],
    0.0024,
    rubber,
  );
  sew.ball(head, 0.0062, rubber, from(head, -0.032, 1.462, -0.093));
}

function belt(sew: Sew, rig: Rig): void {
  const { hips, chest } = rig;
  sew.surface(40, 4, true, nylon, (s, t, out) => {
    const a = s * Math.PI * 2;
    const y = mix(0.962, 1.008, t);
    const puff = 0.004 * Math.sin(t * Math.PI);
    out.p.set(Math.sin(a) * (0.17 + puff), y, -Math.cos(a) * (0.14 + puff));
    out.weights = [[hips, 1]];
  });
  sew.box(hips, 0.055, 0.044, 0.014, steel, from(hips, 0, 0.985, -0.145));
  sew.box(hips, 0.03, 0.02, 0.012, rubber, from(hips, 0, 0.985, -0.151));
  // two magazines on her left hip
  for (const [k, a] of [-0.95, -1.42].entries()) {
    const place = from(hips, Math.sin(a) * 0.19, 0.95, -Math.cos(a) * 0.16, { ry: -a, rx: -0.1 });
    sew.box(hips, 0.066, 0.115, 0.036, pouch, place);
    sew.box(hips, 0.069, 0.034, 0.041, k ? nylon : webbing, { ...place, y: (place.y ?? 0) + 0.046 });
  }
  // the pouch at the back: charms on one side of it, a first-aid pouch on the other
  sew.box(hips, 0.15, 0.1, 0.058, pouch, from(hips, 0.012, 0.955, 0.178, { rx: 0.08 }));
  sew.box(hips, 0.156, 0.045, 0.064, nylon, from(hips, 0.012, 0.99, 0.179, { rx: 0.08 }));
  for (const s of SIGN)
    sew.box(hips, 0.014, 0.07, 0.006, webbing, from(hips, 0.012 + s * 0.045, 0.965, 0.212, { rx: 0.08 }));
  sew.box(hips, 0.088, 0.1, 0.05, pouch, from(hips, 0.157, 0.95, 0.098, { ry: 0.95, rx: 0.08 }));
  sew.box(hips, 0.09, 0.032, 0.054, nylon, from(hips, 0.157, 0.985, 0.098, { ry: 0.95, rx: 0.08 }));
  sew.sheet(hips, 0.036, 0.036, paper, from(hips, 0.179, 0.945, 0.114, { ry: 0.95, rx: -0.08 }), BADGE_RECT);
  // paper charms tucked behind a strap
  for (const k of [0, 1, 2])
    sew.sheet(
      hips,
      0.042,
      0.115,
      paper,
      from(hips, -0.1 - k * 0.022, 0.925 - k * 0.006, 0.166 - k * 0.012, {
        ry: -0.5 - k * 0.12,
        rx: -0.16,
        rz: -0.06 * k,
      }),
      TAG_RECT,
    );
  sew.box(hips, 0.095, 0.02, 0.01, webbing, from(hips, -0.118, 0.972, 0.155, { ry: -0.6 }));
  // the scroll in its lacquered case
  const caseAt = (x: number): Place => from(chest, x, 1.058, 0.176, { rz: Math.PI / 2 });
  sew.cyl(chest, 0.027, 0.027, 0.22, rubber, caseAt(0));
  for (const s of SIGN) {
    sew.cyl(chest, 0.0305, 0.0305, 0.034, lacquer, { ...caseAt(s * 0.118), seg: 16 });
    sew.cyl(chest, 0.0315, 0.0315, 0.006, brass, { ...caseAt(s * 0.099), seg: 16 });
    sew.cyl(chest, 0.018, 0.018, 0.012, brass, { ...caseAt(s * 0.14), seg: 12 });
    sew.box(chest, 0.02, 0.064, 0.064, webbing, from(chest, s * 0.055, 1.058, 0.174));
  }
  sew.sheet(chest, 0.066, 0.066, paper, from(chest, 0.082, 1.205, 0.1595, { rx: -0.03 }), BADGE_RECT);
}

// The kagura bell: three tiers of small bells on a lacquered grip. The joint is where the hand holds it.
function bell(sew: Sew, rig: Rig): void {
  const j = rig.bell;
  const gold: Look = { color: GEAR.bell, rough: 0.28, metal: 0.95 };
  sew.cyl(j, 0.0095, 0.0115, 0.13, lacquer, { y: 0 });
  sew.cyl(j, 0.015, 0.012, 0.016, gold, { y: -0.07 });
  sew.cyl(j, 0.017, 0.012, 0.012, gold, { y: 0.068 });
  sew.cyl(j, 0.004, 0.004, 0.15, gold, { y: 0.14 });
  for (const [y, r, n] of [
    [0.092, 0.046, 8],
    [0.135, 0.034, 6],
    [0.174, 0.021, 4],
  ]) {
    sew.add(j, new THREE.TorusGeometry(r, 0.0025, 5, 20), gold, { y: y + 0.013, rx: Math.PI / 2 });
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + y * 20;
      sew.add(j, new THREE.SphereGeometry(0.0125, 8, 6), gold, { x: Math.sin(a) * r, y, z: Math.cos(a) * r });
    }
    for (let k = 0; k < 2; k++) sew.cyl(j, 0.002, 0.002, r * 2, gold, { y: y + 0.013, rx: Math.PI / 2, ry: k * 1.57 });
  }
  sew.ball(j, 0.011, gold, { y: 0.212 });
  const ribbon = (color: string, x: number, ry: number) =>
    sew.add(
      j,
      new THREE.PlaneGeometry(0.016, 0.17, 1, 4),
      { color, rough: 0.7 },
      { x, y: -0.155, z: x, ry, rz: x * 9 },
    );
  ribbon(GEAR.paper, 0.006, 0.4);
  ribbon(GEAR.cord, -0.006, -0.5);
}

export function sewGear(sew: Sew, rig: Rig, carrier: boolean): void {
  if (carrier) {
    plates(sew, rig);
    magazines(sew, rig);
    radio(sew, rig);
  }
  belt(sew, rig);
  bell(sew, rig);
  sew.sheet(rig.charm, 0.072, 0.198, { color: '#ffffff', rough: 0.8, kind: KIND.charm }, { y: 0.07 }, CHARM_RECT);
  sew.cyl(rig.roll, 0.021, 0.021, 0.05, { color: GEAR.paper, rough: 0.95 });
  sew.cyl(rig.roll, 0.007, 0.007, 0.052, webbing);
}
