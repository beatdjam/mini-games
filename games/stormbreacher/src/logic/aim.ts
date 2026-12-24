// What the crosshair rests on, with a little forgiveness.
import type { Enemy, Game } from './types.ts';

interface Vec {
  x: number;
  y: number;
  z: number;
}
const FAR = 95; // m
export function underCrosshair(g: Game, eye: Vec, dir: Vec): Enemy | null {
  let best: Enemy | null = null;
  let near = FAR;
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    const x = e.x - eye.x;
    const y = e.y + e.h * 0.55 + e.lift - eye.y;
    const z = e.z - eye.z;
    const along = x * dir.x + y * dir.y + z * dir.z;
    if (along < 6 || along > near) continue;
    const off = Math.hypot(x - dir.x * along, (y - dir.y * along) * 0.8, z - dir.z * along);
    if (off >= e.r + 0.35 + along * 0.014) continue;
    near = along;
    best = e;
  }
  return best;
}
