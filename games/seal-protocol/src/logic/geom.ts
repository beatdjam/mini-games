// Small sums on places and directions
import { wrapAngle, yawToward } from '@engine/core/index.ts';
import { BELL, BODY } from '../data/tune.ts';
import type { Player, Vec } from './types.ts';

export const vec = (p: Vec): Vec => ({ x: p.x, y: p.y, z: p.z });
export const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);
export const sameFloor = (a: Vec, b: Vec): boolean => Math.abs(a.y - b.y) < 1.8;
// a distance for the ear: a floor between counts as BELL.floor metres
export const earshot = (a: Vec, b: Vec): number => flat(a, b) + (Math.abs(a.y - b.y) / 3.6) * BELL.floor;
export const eyeHeight = (p: Player): number => BODY.eye + (BODY.eyeDown - BODY.eye) * p.crouch;
export const eyeOf = (p: Player): Vec => ({ x: p.x, y: p.y + eyeHeight(p), z: p.z });
export const above = (p: Vec, h: number): Vec => ({ x: p.x, y: p.y + h, z: p.z });
// the angle between the way `from` faces and the way to `to`
export const offAngle = (from: Vec & { yaw: number }, to: Vec): number =>
  Math.abs(wrapAngle(yawToward(to.x - from.x, to.z - from.z) - from.yaw));
export const lookDir = (yaw: number, pitch: number): Vec => ({
  x: -Math.sin(yaw) * Math.cos(pitch),
  y: Math.sin(pitch),
  z: -Math.cos(yaw) * Math.cos(pitch),
});
export const spotFar = (a: Vec, b: Vec, min: number, max: number): boolean => flat(a, b) >= min && flat(a, b) <= max;
