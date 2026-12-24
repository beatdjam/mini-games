// Every machine and person in the mission, built from parts. Models face -z (inland).
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { lookRoll } from '../logic/dice.ts';
import { Build, type ColorValue } from './geo.ts';

export interface MechOptions {
  main?: ColorValue;
  dark?: ColorValue;
  accent?: ColorValue;
  eye?: ColorValue;
  pods?: boolean;
  twin?: boolean;
  bare?: boolean;
}

export interface MechLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  foot: THREE.Group;
  s: number;
}

export interface MechModel {
  root: THREE.Group;
  body: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  arms: THREE.Group[];
  legs: MechLeg[];
  flames: THREE.Mesh[];
  phase: number;
  hipY: number;
  // heading set by the app when it turns the mech
  hyaw?: number;
}

export interface MechPose {
  lift?: number;
  crouch?: number;
  lean?: number;
  roll?: number;
  dash?: number;
  boost?: number;
}

export interface ShieldWing {
  w: THREE.Group;
  s: number;
}

export interface ShieldModel {
  root: THREE.Group;
  wings: ShieldWing[];
  hm: THREE.MeshBasicMaterial;
  sm: THREE.MeshBasicMaterial[];
  heat: { value: number };
}

function buildHips(mat: THREE.Material, glow: THREE.Material, darkColor: ColorValue): THREE.Group {
  return new Build()
    .box(1.5, 0.55, 1.05, COLOR.dark, 0, 0, 0)
    .box(0.7, 0.75, 1.25, darkColor, 0, -0.08, 0)
    .mirror(() => {})
    .cyl(0.34, 0.34, 1.9, COLOR.gunmetal, 0, -0.05, 0, { rz: Math.PI / 2, seg: 12 })
    .mesh(mat, glow);
}

function addTorsoParts(
  torsoMesh: Build,
  mainColor: ColorValue,
  darkColor: ColorValue,
  accentColor: ColorValue,
  eyeColor: ColorValue,
): void {
  torsoMesh
    .cyl(0.55, 0.62, 0.4, COLOR.dark, 0, 0.1, 0, { seg: 14 })
    .box(2.1, 1.15, 1.55, mainColor, 0, 0.85, 0.05, { taper: [1.12, 0.9], c: 0.16 })
    .box(1.5, 0.62, 0.5, darkColor, 0, 0.72, -0.86, { taper: [0.82, 0.7, 0.1], c: 0.1 })
    .box(1.15, 0.2, 0.3, COLOR.dark, 0, 1.16, -0.82)
    .box(0.86, 0.09, 0.1, eyeColor, 0, 1.17, -0.97, { glow: 5, c: 0.01 })
    .box(1.05, 0.34, 1.0, darkColor, 0, 1.55, -0.12, { taper: [0.8, 0.75], c: 0.08 })
    .box(0.22, 0.5, 0.95, accentColor, 0, 1.6, 0.05, { taper: [0.7, 0.7], c: 0.05 })
    .box(1.7, 1.25, 0.6, COLOR.dark, 0, 0.98, 1.0, { c: 0.1 });
  torsoMesh.mirror(s => {
    torsoMesh
      .box(0.5, 1.05, 0.62, COLOR.gunmetal, s * 0.5, 1.0, 1.36, { c: 0.08 })
      .cyl(0.2, 0.3, 0.5, COLOR.dark, s * 0.5, 0.42, 1.5, { rx: -0.45, seg: 12 });
    torsoMesh
      .box(0.95, 0.72, 1.35, mainColor, s * 1.52, 1.42, 0.02, { taper: [0.86, 0.84], c: 0.14 })
      .box(0.98, 0.13, 1.37, accentColor, s * 1.52, 1.2, 0.02, { c: 0.02 });
    torsoMesh.box(0.1, 0.7, 0.1, COLOR.steel, s * 0.82, 1.95, 0.8, { c: 0.01 });
    for (let i = 0; i < 3; i++) {
      torsoMesh.box(0.3, 0.05, 0.1, COLOR.warmLight, s * 0.5, 0.8 + i * 0.2, 1.68, { glow: 1.6, c: 0.01 });
    }
  });
}

function buildTorsoMesh(
  mat: THREE.Material,
  glow: THREE.Material,
  mainColor: ColorValue,
  darkColor: ColorValue,
  accentColor: ColorValue,
  eyeColor: ColorValue,
  options: MechOptions,
): THREE.Group {
  const torsoMesh = new Build();
  addTorsoParts(torsoMesh, mainColor, darkColor, accentColor, eyeColor);
  if (options.pods !== false) {
    torsoMesh.mirror(s => {
      torsoMesh.box(0.8, 0.62, 0.95, darkColor, s * 1.42, 2.08, 0.18, { c: 0.06 });
      for (let i = 0; i < 4; i++) {
        torsoMesh.cyl(
          0.12,
          0.12,
          0.08,
          '#0e0f10',
          s * (1.42 + (i % 2 ? 0.17 : -0.17)),
          2.08 + (i < 2 ? 0.14 : -0.14),
          -0.32,
          { rx: Math.PI / 2 },
        );
      }
    });
  }
  torsoMesh
    .cyl(0.02, 0.03, 1.5, COLOR.dark, 0.62, 2.6, 0.75, { seg: 5 })
    .box(0.09, 0.09, 0.09, '#ff5030', 0.62, 3.35, 0.75, { glow: 4 });
  return torsoMesh.mesh(mat, glow);
}

function buildArm(
  mat: THREE.Material,
  glow: THREE.Material,
  mainColor: ColorValue,
  darkColor: ColorValue,
  accentColor: ColorValue,
  s: number,
  options: MechOptions,
): THREE.Group {
  const arm = new THREE.Group();
  arm.position.set(s * 1.55, 0.95, 0);
  const armMesh = new Build()
    .ball(0.34, COLOR.gunmetal, 0, 0, 0)
    .box(0.42, 0.85, 0.5, darkColor, s * 0.12, -0.42, 0.02)
    .box(0.56, 0.6, 1.25, mainColor, s * 0.14, -0.86, -0.42, { c: 0.1 });
  if (s > 0 || options.twin) {
    armMesh
      .box(0.5, 0.5, 0.9, COLOR.gunmetal, s * 0.14, -0.86, -1.25, { c: 0.06 })
      .cyl(0.24, 0.24, 0.16, COLOR.steel, s * 0.14, -0.86, -2.62, { rx: Math.PI / 2, seg: 12 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283;
      armMesh.cyl(0.055, 0.055, 1.5, COLOR.dark, s * 0.14 + Math.cos(a) * 0.14, -0.86 + Math.sin(a) * 0.14, -2.1, {
        rx: Math.PI / 2,
        seg: 6,
      });
    }
    armMesh.cyl(0.42, 0.42, 0.42, COLOR.brass, s * 0.5, -0.8, -0.55, { rz: Math.PI / 2, seg: 14 });
  } else if (options.bare) {
    armMesh.box(0.4, 0.4, 0.5, COLOR.gunmetal, s * 0.14, -0.86, -1.2, { c: 0.06 });
  } else {
    // the breaching ram: a wedge shield with a pile behind it
    armMesh
      .box(1.25, 1.9, 0.26, mainColor, s * 0.3, -0.62, -1.42, { c: 0.1 })
      .box(0.2, 1.7, 0.42, COLOR.steel, s * 0.3, -0.62, -1.6, { c: 0.08 })
      .box(1.3, 0.2, 0.3, accentColor, s * 0.3, -1.2, -1.45, { c: 0.03 })
      .box(1.3, 0.2, 0.3, accentColor, s * 0.3, -0.05, -1.45, { c: 0.03 })
      .cyl(0.17, 0.17, 1.9, COLOR.steel, s * 0.2, -0.86, -1.1, { rx: Math.PI / 2 })
      .add(new THREE.ConeGeometry(0.2, 0.7, 8), '#b9c0c4', s * 0.2, -0.86, -2.35, { rx: -Math.PI / 2 });
  }
  arm.add(armMesh.mesh(mat, glow));
  return arm;
}

function buildLeg(
  mat: THREE.Material,
  glow: THREE.Material,
  mainColor: ColorValue,
  darkColor: ColorValue,
  accentColor: ColorValue,
  s: number,
): MechLeg {
  const hip = new THREE.Group();
  const knee = new THREE.Group();
  const foot = new THREE.Group();
  hip.position.set(s * 0.86, -0.02, 0);
  knee.position.y = -1.3;
  foot.position.y = -1.32;
  hip.add(knee);
  knee.add(foot);
  hip.add(
    new Build()
      .ball(0.36, COLOR.gunmetal, 0, 0, 0)
      .box(0.56, 1.35, 0.72, mainColor, s * 0.06, -0.62, 0, { c: 0.1 })
      .box(0.6, 0.55, 0.3, darkColor, s * 0.06, -0.5, -0.4, { c: 0.07 })
      .mesh(mat, glow),
  );
  knee.add(
    new Build()
      .cyl(0.3, 0.3, 0.72, COLOR.gunmetal, 0, 0, 0, { rz: Math.PI / 2, seg: 12 })
      .box(0.66, 1.3, 0.76, darkColor, 0, -0.66, 0.04, { taper: [0.86, 0.8], c: 0.1 })
      .box(0.5, 0.75, 0.26, mainColor, 0, -0.5, -0.42, { c: 0.08 })
      .box(0.52, 0.12, 0.28, accentColor, 0, -0.82, -0.42, { c: 0.02 })
      .cyl(0.08, 0.08, 1.0, COLOR.steel, s * 0.36, -0.5, 0.28, { seg: 6 })
      .mesh(mat, glow),
  );
  foot.add(
    new Build()
      .box(0.86, 0.3, 1.55, COLOR.dark, 0, -0.08, -0.14, { c: 0.09 })
      .box(0.62, 0.32, 0.85, mainColor, 0, 0.14, -0.05, { taper: [0.7, 0.6], c: 0.07 })
      .mesh(mat, glow),
  );
  return { hip, knee, foot, s };
}

// The player's and the allies' machine: hips, two IK legs, a turning torso, two weapon arms.
export function mech(mat: THREE.Material, glow: THREE.Material, o: MechOptions = {}): MechModel {
  const mainColor = o.main || COLOR.olive;
  const darkColor = o.dark || COLOR.oliveDark;
  const accentColor = o.accent || COLOR.orange;
  const eyeColor = o.eye || '#7fe7ff';
  const root = new THREE.Group();
  const body = new THREE.Group();
  const hips = new THREE.Group();
  const torso = new THREE.Group();
  root.add(body);
  body.add(hips, torso);
  hips.add(buildHips(mat, glow, darkColor));
  torso.add(buildTorsoMesh(mat, glow, mainColor, darkColor, accentColor, eyeColor, o));
  const flames: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 1.7, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3.2, 1.7, 0.7),
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flame.position.set(s * 0.5, 0.0, 2.0);
    flame.rotation.x = Math.PI * 0.68;
    torso.add(flame);
    flames.push(flame);
  }
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = buildArm(mat, glow, mainColor, darkColor, accentColor, s, o);
    torso.add(arm);
    arms.push(arm);
  }
  const legs: MechLeg[] = [];
  for (const s of [-1, 1]) {
    const leg = buildLeg(mat, glow, mainColor, darkColor, accentColor, s);
    body.add(leg.hip);
    legs.push(leg);
  }
  return { root, body, hips, torso, arms, legs, flames, phase: 0, hipY: 2.68 };
}

// Two-bone legs that step under the body along the direction of travel.
export function poseMech(
  m: MechModel,
  dt: number,
  vx: number,
  vz: number,
  hipYaw: number,
  torsoYaw: number,
  o: MechPose = {},
): void {
  const sp = Math.hypot(vx, vz);
  const stride = 0.95;
  m.phase += (sp * dt) / (stride * 2.1);
  const k = Math.min(1, sp / 5);
  const bob = Math.abs(Math.sin(m.phase * Math.PI * 2)) * 0.16 * k;
  m.body.position.y = m.hipY - 0.12 - bob + (o.lift || 0) - (o.crouch || 0);
  m.hips.rotation.y = hipYaw;
  m.torso.rotation.y = torsoYaw;
  m.torso.position.y = 0.25;
  const fx = -Math.sin(hipYaw);
  const fz = -Math.cos(hipYaw);
  const fwd = sp > 0.3 ? Math.sign(vx * fx + vz * fz) || 1 : 1;
  for (const l of m.legs) {
    const c = (m.phase + (l.s > 0 ? 0.5 : 0)) % 1;
    const swing = c < 0.5;
    const u = swing ? c * 2 : (c - 0.5) * 2;
    const along = (swing ? -1 + 2 * u : 1 - 2 * u) * stride * k * fwd;
    const up = swing ? Math.sin(u * Math.PI) * 0.62 * k : 0;
    const L1 = 1.3;
    const L2 = 1.32;
    const ty = -(m.body.position.y - 0.24) + up - (o.lift ? -o.lift * 0.55 : 0);
    const tz = -along - (o.dash || 0) * 0.5;
    const dd = Math.min(Math.hypot(ty, tz), L1 + L2 - 0.02);
    const a = Math.atan2(tz, -ty);
    const c1 = Math.acos((L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd));
    const c2 = Math.acos((L1 * L1 + L2 * L2 - dd * dd) / (2 * L1 * L2));
    const cs = Math.cos(hipYaw);
    const sn = Math.sin(hipYaw);
    const hx = l.s * 0.86;
    l.hip.position.set(hx * cs, -0.02, -hx * sn);
    l.hip.rotation.set(0, hipYaw, 0, 'YXZ');
    l.hip.rotation.x = -a + c1;
    l.knee.rotation.x = -(Math.PI - c2);
    l.foot.rotation.x = -l.hip.rotation.x - l.knee.rotation.x + (swing ? -0.3 * Math.sin(u * Math.PI) * k : 0);
  }
  m.torso.rotation.x = (o.lean || 0) + 0.03 * Math.sin(m.phase * 12.566) * k;
  m.torso.rotation.z = o.roll || 0;
  for (const flame of m.flames) {
    const e = o.boost || 0;
    flame.visible = e > 0.02;
    flame.scale.set(0.8 + e * 0.5, (0.35 + e * 1.1) * (0.85 + lookRoll() * 0.3), 0.8 + e * 0.5);
  }
}

function makeHeatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2d canvas is not available');
  context.fillStyle = '#000';
  context.fillRect(0, 0, 64, 64);
  context.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const x = 12 + lookRoll() * 40;
    const y = 12 + lookRoll() * 40;
    const r = 6 + lookRoll() * 14;
    const gradient = context.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, 'rgba(120,120,120,1)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

function buildShieldPlate(
  mat: THREE.Material,
  glow: THREE.Material,
  heatMap: THREE.MeshBasicMaterial,
  w: number,
  h: number,
  x: number,
): THREE.Group {
  const plate = new Build()
    .box(w, h, 0.3, COLOR.olive, x, 0, 0, { c: 0.12 })
    .box(w * 0.86, 0.2, 0.16, COLOR.orange, x, h * 0.36, -0.19, { c: 0.02 })
    .box(w * 0.86, 0.2, 0.16, COLOR.orange, x, -h * 0.36, -0.19, { c: 0.02 })
    .box(w * 0.7, h * 0.5, 0.14, COLOR.oliveDark, x, 0, -0.2, { c: 0.05 })
    .box(w * 0.8, h * 0.8, 0.12, COLOR.dark, x, 0, 0.2, { c: 0.04 });
  const plateGroup = plate.mesh(mat, glow);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.96), heatMap);
  face.position.set(x, 0, -0.3);
  face.rotation.y = Math.PI;
  plateGroup.add(face);
  return plateGroup;
}

// The breaching shield: three heavy plates that unfold, a ram spine, and slits on the inside that show the pressure.
export function shield(mat: THREE.Material, glow: THREE.Material): ShieldModel {
  const root = new THREE.Group();
  const heat = { value: 0 };
  const wings: ShieldWing[] = [];
  const heatMaterial = new THREE.MeshBasicMaterial({
    map: makeHeatTexture(),
    color: 0x000000,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const centerPlate = buildShieldPlate(mat, glow, heatMaterial, 1.9, 4.5, 0);
  centerPlate.add(
    new Build()
      .box(0.42, 4.7, 0.5, COLOR.steel, 0, 0, -0.28, { c: 0.14 })
      .box(0.8, 0.9, 0.7, COLOR.gunmetal, 0, 0.1, 0.45, { c: 0.1 })
      .mesh(mat, glow),
  );
  root.add(centerPlate);
  const slitMaterials: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 10; i++) {
    const slitMaterial = new THREE.MeshBasicMaterial({ color: 0x0a0806 });
    slitMaterials.push(slitMaterial);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.2, 0.05), slitMaterial);
    slit.position.set(0, -1.75 + i * 0.39, 0.29);
    centerPlate.add(slit);
  }
  for (const s of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(s * 0.95, 0, 0);
    wing.add(buildShieldPlate(mat, glow, heatMaterial, 1.95, 4.0, s * 0.98));
    for (let i = 0; i < 10; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.05), slitMaterials[i]);
      strip.position.set(s * 1.8, -1.6 + i * 0.355, 0.29);
      wing.add(strip);
    }
    root.add(wing);
    wings.push({ w: wing, s });
  }
  return { root, wings, hm: heatMaterial, sm: slitMaterials, heat };
}

export { battery, mortarPit, parts, pillbox } from './foeModels.ts';
export type { BatteryLeg, BatteryModel, BatteryVent } from './foeModels.ts';
export { craft } from './craft.ts';
export type { CraftModel } from './craft.ts';
