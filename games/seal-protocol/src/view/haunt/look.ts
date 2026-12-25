// The view's own dice and small curves. The rules have their own dice (g.rng); this one never touches them.
import { createRng } from '@engine/core/index.ts';

export const look = createRng(0x5ea1);
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
// how far to go this frame to close a gap at `rate` per second, whatever the frame rate
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
export const bump = (t: number, from: number, peak: number, to: number): number =>
  t <= from || t >= to ? 0 : t < peak ? (t - from) / (peak - from) : (to - t) / (to - peak);
export const step01 = (t: number, from: number, to: number): number => {
  const x = clamp01((t - from) / (to - from));
  return x * x * (3 - 2 * x);
};
// a slow wander in -1..1 that never repeats soon
export const wander = (t: number, seed: number): number =>
  Math.sin(t * 1.13 + seed * 5.1) * 0.5 + Math.sin(t * 2.31 + seed * 2.7) * 0.3 + Math.sin(t * 4.07 + seed) * 0.2;

export const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// How something walks, worked out from where it is each frame.
export class Pace {
  speed = 0; // m/s, smoothed
  far = 0; // m walked
  turn = 0; // rad/s, smoothed
  fresh = true;
  private x = 0;
  private z = 0;
  private yaw = 0;
  step(x: number, z: number, yaw: number, dt: number): void {
    const jump = Math.hypot(x - this.x, z - this.z);
    if (this.fresh || jump > 1.5) {
      this.fresh = false;
      this.speed = 0;
    } else if (dt > 0) {
      this.far += jump;
      this.speed = lerp(this.speed, jump / dt, ease(9, dt));
      this.turn = lerp(this.turn, turnTo(this.yaw, yaw) / dt, ease(8, dt));
    }
    this.x = x;
    this.z = z;
    this.yaw = yaw;
  }
}
// One foot of a walk: how far ahead of its place it is (m) and how high. While it stands it stays put on the floor.
export function footfall(far: number, stride: number, offset: number, high: number): [number, number] {
  const u = (((far / (stride * 4) + offset) % 1) + 1) % 1;
  if (u < 0.5) return [stride * (1 - u * 4), 0];
  const w = (u - 0.5) * 2;
  return [stride * (w * w * (3 - 2 * w) * 2 - 1), Math.sin(w * Math.PI) * high];
}

export const SIDES: [string, number][] = [
  ['L', -1],
  ['R', 1],
];
