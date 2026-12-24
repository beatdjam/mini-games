// How the screen feels right now: each value jumps on an event and dies away by itself.
import { damp } from '../logic/math.ts';

export interface Feel {
  flash: number; // white light over the whole field
  hurt: number; // red at the edges
  crit: number; // orange at the edges while the pressure is critical
  rush: number; // speed: colours split, the edges blur, the lens widens
  kick: number; // the camera thrown back
  block: number; // the shield pushed in by a hit
}
export const newFeel = (): Feel => ({ flash: 0, hurt: 0, crit: 0, rush: 0, kick: 0, block: 0 });
export function fadeFeel(f: Feel, critical: boolean, dt: number): void {
  f.hurt = damp(f.hurt, 0, 3.4, dt);
  f.crit = damp(f.crit, critical ? 0.75 : 0, 7, dt);
  f.rush = damp(f.rush, 0, 4.5, dt);
  f.kick = damp(f.kick, 0, 10, dt);
}
