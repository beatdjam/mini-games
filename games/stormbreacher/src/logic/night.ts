// The church at night: where the men stand and how far they can see.
import { CHURCH_Z } from '../data/field.ts';
import { CHURCH } from '../data/tune.ts';
import type { Game } from './types.ts';

// the place of man i of n behind the sandbags, on an arc in front of the church
export function postAt(i: number, n: number): { x: number; z: number } {
  const a = ((i - (n - 1) / 2) / Math.max(1, n - 1)) * 2.1;
  const r = 7.6;
  return { x: Math.sin(a) * r * 1.25, z: CHURCH_Z + 5 - Math.cos(a) * r };
}
const FAR = 99;
// Without lamps the shield is the only light, and it burns on what it has caught.
export function sight(g: Game): number {
  if (g.mission !== 'church' || g.night.dark <= 0.5) return FAR;
  const m = g.mech;
  return CHURCH.darkSight + (m.guard > 0.5 || m.press > 5 ? m.press * CHURCH.sightPerPressure : 0);
}
