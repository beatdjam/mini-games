// The eye is beside the player's head, but the rounds leave from the player. While the gun is up, the player is turned so
// that the rounds meet what stands under the crosshair.
import { wrapAngle, yawToward } from '@engine/core/index.ts';
import type * as THREE from 'three';
import { eyeOf, lookDir } from '../logic/geom.ts';
import { ray } from '../logic/space.ts';
import type { Game, Vec } from '../logic/types.ts';
import { isOut } from '../logic/watch.ts';
import type { Look } from './input.ts';

const FAR = 60; // m
const NEAR = 1.6; // m from the player: closer than this the turn would be a jerk
const BODY = 0.45; // m: this near to the line, a figure is what the player aims at

export function underCrosshair(g: Game, camera: THREE.Camera, look: Look): Look {
  const dir = lookDir(look.yaw, look.pitch);
  const from: Vec = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
  const eye = eyeOf(g.p);
  const start = Math.hypot(from.x - eye.x, from.y - eye.y, from.z - eye.z);
  let d = ray(g.school, from, dir, FAR).d;
  const bodies: Vec[] = g.foes.filter(f => f.state !== 'dead');
  if (isOut(g)) bodies.push(g.anomaly);
  const flat = Math.hypot(dir.x, dir.z);
  for (const b of bodies) {
    const along = ((b.x - from.x) * dir.x + (b.z - from.z) * dir.z) / Math.max(1e-6, flat * flat);
    if (along < start || along >= d) continue;
    const off = Math.hypot(from.x + dir.x * along - b.x, from.z + dir.z * along - b.z);
    const y = from.y + dir.y * along;
    if (off < BODY && y > b.y && y < b.y + 2.1) d = along;
  }
  d = Math.max(d, start + NEAR);
  const at = { x: from.x + dir.x * d, y: from.y + dir.y * d, z: from.z + dir.z * d };
  const [dx, dz] = [at.x - eye.x, at.z - eye.z];
  // (counted on from the look, which is not kept within a turn)
  return {
    yaw: look.yaw + wrapAngle(yawToward(dx, dz) - look.yaw),
    pitch: Math.atan2(at.y - eye.y, Math.hypot(dx, dz)),
  };
}
