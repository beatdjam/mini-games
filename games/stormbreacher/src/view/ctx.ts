// What every part of the picture needs: the sortie it draws, the shared tools, and where the player looks.
import * as THREE from 'three';
import { clamp } from '../logic/math.ts';
import type { Game } from '../logic/types.ts';
import type { Feel } from './feel.ts';
import type { Fx } from './fx.ts';
import type { Materials } from './materials.ts';
import type { Sound } from './sound.ts';
import type { Stage } from './stage.ts';
import type { World } from './world.ts';

export type Mode = 'title' | 'intro' | 'play' | 'pause';
export interface Ctx {
  g: Game;
  mode: Mode;
  t: number; // seconds of picture
  introT: number; // seconds into the landing craft's approach
  yaw: number; // where the player looks
  pitch: number;
  dawn: number; // 0 night .. 1 morning
  dark: number; // the church without lamps
  stage: Stage;
  mats: Materials;
  world: World;
  fx: Fx;
  sound: Sound;
  feel: Feel;
}
// how a sound at (x, z) reaches the player
export const panAt = (c: Ctx, x: number): number => clamp((x - c.g.mech.x) / 26, -0.9, 0.9);
export const volumeAt = (c: Ctx, x: number, z: number): number =>
  clamp(1.15 - Math.hypot(x - c.g.mech.x, z - c.g.mech.z) / 95, 0.12, 1);
export const atLeast = (c: Ctx, shake: number): void => {
  c.fx.shake = Math.max(c.fx.shake, shake);
};
// a red aiming line from a to b
export function laser(c: Ctx, a: THREE.Vector3, b: THREE.Vector3, width: number, k: number): void {
  c.fx.tracer(b.x, b.y, b.z, b.x - a.x, b.y - a.y, b.z - a.z, width * 2, [k * 3, k * 0.35, k * 0.12]);
}
// a great gun's muzzle glows as it is about to fire (k: 0..1)
export function heatMuzzle(mat: THREE.MeshBasicMaterial, k: number): void {
  mat.color.setRGB(k * k * 12, k * k * 4, k * 2);
}
