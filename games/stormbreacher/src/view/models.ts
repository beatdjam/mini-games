// How the player's mech moves, and its shield. Models face -z.
import * as THREE from 'three';
import { COLOR } from '../data/colors.ts';
import { lookRoll } from '../logic/dice.ts';
import { Build } from './geo.ts';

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
