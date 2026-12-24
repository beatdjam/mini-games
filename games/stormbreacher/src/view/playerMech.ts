// The player's mech: hips, a turning torso with two arms, and two legs that step under it (posed in models.ts).
// The shapes follow a model the author made with Muse. They are written as in that model, facing +z with the left at
// +x, one unit SIZE metres; `worn` turns them to the game's -z. The back is what the player looks at all the time.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { Build, type ColorValue, type ShapeOptions } from './geo.ts';
import type { MechLeg, MechModel } from './models.ts';

const SIZE = 1.3;
const HIP_Y = 2.68; // m
const ELBOW = { y: -0.82, bend: -0.95 }; // the forearms are held forward
const PAINT = { light: '#69745a', rubber: '#1d1f21', visor: '#ff8a2a', lamp: COLOR.warmLight };
const QUARTER = Math.PI / 2;
type Point = [number, number, number];

function worn(b: Build, mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const group = b.mesh(mat, glow);
  group.rotation.y = Math.PI;
  group.scale.setScalar(SIZE);
  return group;
}
// a straight pipe between two points
function pipe(b: Build, from: Point, to: Point, r: number, color: ColorValue): void {
  const line = new THREE.LineCurve3(new THREE.Vector3(...from), new THREE.Vector3(...to));
  b.add(new THREE.TubeGeometry(line, 1, r, 7), color, 0, 0, 0);
}
const across = (seg = 10): ShapeOptions => ({ rz: QUARTER, seg });

function waist(): Build {
  const b = new Build()
    .box(0.95, 0.5, 0.72, COLOR.olive, 0, 0.12, 0)
    .box(1.02, 0.22, 0.8, COLOR.oliveDark, 0, -0.1, 0)
    .box(0.44, 0.58, 0.1, PAINT.light, 0, -0.08, 0.42, { rx: 0.22 })
    .box(0.46, 0.09, 0.11, COLOR.orange, 0, 0.12, 0.44, { rx: 0.22 })
    .box(1.02, 0.7, 0.1, COLOR.olive, 0, -0.22, -0.46, { rx: -0.16 })
    .box(1.04, 0.13, 0.11, COLOR.orange, 0, -0.5, -0.52, { rx: -0.16 })
    .cyl(0.4, 0.48, 0.26, COLOR.dark, 0, 0.38, 0, { seg: 14 })
    .cyl(0.5, 0.5, 0.08, COLOR.steel, 0, 0.28, 0, { seg: 14 });
  return b.mirror(s => {
    b.box(0.1, 0.34, 0.78, COLOR.olive, s * 0.62, 0.24, 0);
    b.box(0.11, 0.1, 0.8, COLOR.orange, s * 0.62, 0.09, 0);
  });
}
function chest(b: Build): void {
  b.box(1.3, 1.05, 0.8, COLOR.olive, 0, 0.55, 0, { c: 0.1 })
    .box(1.36, 0.56, 0.12, PAINT.light, 0, 0.84, 0.43, { rx: -0.16 })
    .box(1.2, 0.52, 0.12, COLOR.olive, 0, 0.3, 0.43, { rx: 0.14 })
    .box(1.38, 0.1, 0.13, COLOR.orange, 0, 1.06, 0.4, { rx: -0.16 })
    .box(0.52, 0.64, 0.07, COLOR.oliveDark, 0, 0.6, 0.5);
  b.mirror(s => {
    b.box(0.12, 0.7, 0.66, COLOR.oliveDark, s * 0.66, 0.5, 0);
    b.cyl(0.2, 0.2, 0.48, COLOR.dark, s * 0.92, 0.92, 0, across());
    b.box(0.56, 0.52, 0.8, COLOR.olive, s * 1.1, 1.14, 0, { rz: -s * 0.08, c: 0.09 });
    b.box(0.58, 0.12, 0.82, COLOR.orange, s * 1.12, 0.98, 0, { rz: -s * 0.08 });
    b.box(0.5, 0.34, 0.1, PAINT.light, s * 1.1, 1.08, 0.42, { rx: -0.1, rz: -s * 0.08 });
    // the back of the shoulder: a plate and its two bolts
    b.box(0.46, 0.3, 0.07, COLOR.oliveDark, s * 1.1, 1.12, -0.42, { rz: -s * 0.08 });
    for (const y of [1.03, 1.21]) b.cyl(0.035, 0.035, 0.05, COLOR.steel, s * 1.1, y, -0.47, { rx: QUARTER, seg: 6 });
  });
}
function head(b: Build): void {
  b.cyl(0.16, 0.2, 0.22, COLOR.dark, 0, 1.16, 0.02)
    .box(0.44, 0.38, 0.46, COLOR.oliveDark, 0, 1.42, 0.04, { c: 0.07 })
    .box(0.38, 0.1, 0.05, PAINT.visor, 0, 1.46, 0.28, { glow: 5, c: 0.01 })
    .box(0.46, 0.1, 0.48, COLOR.olive, 0, 1.58, 0.02)
    .box(0.3, 0.16, 0.08, COLOR.olive, 0, 1.26, 0.26, { rx: 0.2 });
  b.mirror(s => {
    b.cyl(0.09, 0.11, 0.16, COLOR.dark, s * 0.28, 1.42, 0.02, across());
    b.box(0.03, 0.06, 0.06, PAINT.visor, s * 0.37, 1.42, 0.02, { glow: 3, c: 0.01 });
  });
}
// the pack: louvres, exhausts, pipes to the hips, the spare tank and the aerial
function pack(b: Build): void {
  b.box(1.06, 1.18, 0.44, COLOR.oliveDark, 0, 0.62, -0.64, { c: 0.08 })
    .box(1.12, 0.16, 0.5, COLOR.olive, 0, 1.26, -0.64)
    .box(0.86, 0.08, 0.06, COLOR.orange, 0, 0.28, -0.88)
    .cyl(0.17, 0.17, 0.85, PAINT.light, 0, 0.55, -1.02, { seg: 14 })
    .cyl(0.18, 0.18, 0.09, COLOR.orange, 0, 0.85, -1.02, { seg: 14 })
    .box(0.4, 0.08, 0.24, COLOR.dark, 0, 0.82, -0.92)
    .box(0.4, 0.08, 0.24, COLOR.dark, 0, 0.3, -0.92)
    .cyl(0.06, 0.08, 0.16, COLOR.dark, -0.52, 1.3, -0.6);
  pipe(b, [-0.52, 1.36, -0.6], [-0.66, 2.25, -0.86], 0.014, COLOR.steel);
  b.box(0.05, 0.05, 0.05, '#ff5030', -0.66, 2.27, -0.86, { glow: 4, c: 0.01 });
  b.mirror(s => {
    for (let i = 0; i < 5; i++) {
      b.box(0.26, 0.07, 0.07, COLOR.dark, s * 0.3, 1.02 - i * 0.14, -0.88, { rx: 0.55 });
      b.box(0.2, 0.02, 0.02, PAINT.lamp, s * 0.3, 0.97 - i * 0.14, -0.87, { glow: 0.9, c: 0.004 });
    }
    b.cyl(0.12, 0.14, 0.5, COLOR.steel, s * 0.4, 1.34, -0.64, { seg: 12 });
    b.cyl(0.145, 0.145, 0.1, COLOR.orange, s * 0.4, 1.5, -0.64, { seg: 12 });
    b.cyl(0.1, 0.1, 0.06, COLOR.dark, s * 0.4, 1.62, -0.64, { seg: 12 });
    pipe(b, [s * 0.52, 0.95, -0.7], [s * 0.66, 0.45, -0.58], 0.055, COLOR.steel);
    pipe(b, [s * 0.66, 0.45, -0.58], [s * 0.58, -0.05, -0.42], 0.055, COLOR.steel);
    pipe(b, [s * 0.52, 0.78, -0.78], [s * 0.7, 0.3, -0.66], 0.04, PAINT.rubber);
    pipe(b, [s * 0.7, 0.3, -0.66], [s * 0.62, -0.12, -0.48], 0.04, PAINT.rubber);
    b.ball(0.075, COLOR.dark, s * 0.66, 0.45, -0.58);
    b.box(0.16, 0.1, 0.05, PAINT.lamp, s * 0.42, 0.12, -0.88, { glow: 2, c: 0.01 });
  });
}
function upperArm(side: number): Build {
  const b = new Build()
    .box(0.36, 0.78, 0.42, COLOR.olive, 0, -0.4, 0)
    .box(0.4, 0.5, 0.1, PAINT.light, 0, -0.34, 0.24, { rx: -0.08 })
    .cyl(0.17, 0.17, 0.4, COLOR.dark, 0, ELBOW.y, 0, across());
  pipe(b, [side * 0.2, -0.15, -0.24], [side * 0.2, -0.78, -0.22], 0.04, PAINT.rubber);
  return b;
}
// from the elbow down
function forearm(side: number): Build {
  const b = new Build()
    .box(0.44, 0.82, 0.5, COLOR.oliveDark, 0, -0.42, 0.02)
    .box(0.48, 0.6, 0.12, COLOR.olive, side * 0.05, -0.36, 0.28, { rx: -0.06 })
    .box(0.46, 0.1, 0.52, COLOR.orange, 0, -0.1, 0.02)
    .box(0.34, 0.36, 0.38, COLOR.dark, 0, -1, 0.04);
  for (let i = 0; i < 3; i++) b.box(0.09, 0.22, 0.1, COLOR.steel, -0.11 + i * 0.11, -1.2, 0.14, { rx: 0.5 });
  pipe(b, [side * 0.24, -0.03, -0.28], [side * 0.2, -0.63, -0.24], 0.04, PAINT.rubber);
  return b;
}
function thigh(side: number): Build {
  const b = new Build()
    .cyl(0.19, 0.19, 0.34, COLOR.dark, 0, -0.1, 0, across(12))
    .box(0.48, 0.84, 0.56, COLOR.olive, 0, -0.6, 0.02)
    .box(0.52, 0.64, 0.12, PAINT.light, 0, -0.52, 0.33, { rx: -0.06 })
    .box(0.08, 0.62, 0.6, COLOR.oliveDark, side * 0.24, -0.66, 0)
    .box(0.54, 0.1, 0.58, COLOR.orange, 0, -0.3, 0.02)
    .cyl(0.2, 0.2, 0.52, COLOR.dark, 0, -1.02, 0, across(12));
  pipe(b, [side * 0.18, -0.1, -0.3], [side * 0.2, -0.85, -0.32], 0.045, PAINT.rubber);
  return b;
}
function shin(side: number): Build {
  const b = new Build()
    .box(0.4, 0.3, 0.12, PAINT.light, 0, 0.04, 0.34, { rx: -0.15 })
    .box(0.42, 0.88, 0.5, COLOR.oliveDark, 0, -0.52, 0)
    .box(0.46, 0.72, 0.12, COLOR.olive, 0, -0.54, 0.29, { rx: 0.05 })
    .box(0.44, 0.62, 0.22, COLOR.olive, 0, -0.42, -0.34)
    .box(0.12, 0.08, 0.05, PAINT.lamp, 0, -0.78, -0.47, { glow: 1.4, c: 0.01 })
    .cyl(0.16, 0.16, 0.44, COLOR.dark, 0, -1, 0, across(12));
  for (let i = 0; i < 3; i++) b.box(0.3, 0.06, 0.06, COLOR.dark, 0, -0.28 - i * 0.15, -0.47, { rx: 0.5 });
  pipe(b, [side * 0.16, -0.08, -0.3], [side * 0.18, -0.8, -0.3], 0.04, COLOR.steel);
  return b;
}
const SOLE = 0.1; // the feet stand this much higher than in the model, to meet the ground of poseMech
const foot = (): Build =>
  new Build()
    .box(0.46, 0.2, 0.88, COLOR.dark, 0, SOLE - 0.16, 0.14)
    .box(0.48, 0.09, 0.94, PAINT.rubber, 0, SOLE - 0.235, 0.15)
    .box(0.44, 0.16, 0.3, COLOR.olive, 0, SOLE - 0.1, 0.52, { rx: -0.35 })
    .box(0.4, 0.24, 0.18, COLOR.oliveDark, 0, SOLE - 0.12, -0.3);

function flame(side: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.2, 1.7, 0.7),
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.7, 10, 1, true), mat);
  mesh.position.set(side * 0.5, 0.1, 1.7);
  mesh.rotation.x = Math.PI * 0.68;
  return mesh;
}
const TORSO_UP = 0.36; // how far the chest sits above the joint it turns on (m)
export function playerMech(mat: THREE.Material, glow: THREE.Material): MechModel {
  const [root, body, hips, torso] = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  root.add(body);
  body.add(hips, torso);
  hips.add(worn(waist(), mat, glow));
  const upper = new Build();
  chest(upper);
  head(upper);
  pack(upper);
  const trunk = worn(upper, mat, glow);
  trunk.position.y = TORSO_UP;
  torso.add(trunk);
  const flames = [-1, 1].map(flame);
  torso.add(...flames);
  // the game's left is -x; there the model's +x side goes, since `worn` turns it round
  const arms = [-1, 1].map(s => {
    const arm = new THREE.Group();
    arm.position.set(s * 1.02 * SIZE, 0.92 * SIZE + TORSO_UP, 0);
    const lower = new THREE.Group();
    lower.position.y = ELBOW.y * SIZE;
    lower.rotation.x = -ELBOW.bend;
    lower.add(worn(forearm(-s), mat, glow));
    arm.add(worn(upperArm(-s), mat, glow), lower);
    torso.add(arm);
    return arm;
  });
  const legs = [-1, 1].map((s): MechLeg => {
    const leg = { hip: new THREE.Group(), knee: new THREE.Group(), foot: new THREE.Group(), s };
    leg.knee.position.y = -1.3;
    leg.foot.position.y = -1.32;
    leg.hip.add(worn(thigh(-s), mat, glow), leg.knee);
    leg.knee.add(worn(shin(-s), mat, glow), leg.foot);
    leg.foot.add(worn(foot(), mat, glow));
    body.add(leg.hip);
    return leg;
  });
  return { root, body, hips, torso, arms, legs, flames, phase: 0, hipY: HIP_Y };
}
