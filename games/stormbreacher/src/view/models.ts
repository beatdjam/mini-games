// How the player's mech moves. Models face -z.
import * as THREE from 'three';
import { lookRoll } from '../logic/dice.ts';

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

export { battery } from './battery.ts';
export { mortarPit, parts, pillbox } from './foeModels.ts';
export type { BatteryLeg, BatteryModel, BatteryVent } from './battery.ts';
export { craft } from './craft.ts';
export type { CraftModel } from './craft.ts';
