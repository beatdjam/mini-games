// What a round has struck. The rules tell only where it stopped, so the wall, its direction and what it is made of are
// looked up in the plan of the school. No three here: the tests run it in node.
import { LEVEL_HEIGHT, type School } from '../../data/school/types.ts';
import type { Vec } from '../../logic/types.ts';

export type Stuff = 'plaster' | 'wood' | 'glass' | 'metal';
export interface Surface {
  stuff: Stuff;
  nx: number;
  ny: number;
  nz: number;
}
const NEAR = 0.2; // m a hit may lie away from the face it belongs to
const METAL = /locker|sink|stove|pipe|cabinet|shutter|rail/;

export function surfaceAt(school: School, from: Vec, to: Vec): Surface {
  const level = Math.floor((to.y + 0.3) / LEVEL_HEIGHT);
  const floor = level * LEVEL_HEIGHT;
  const y = to.y - floor;
  let best = NEAR;
  let found: Surface | null = null;
  const offer = (away: number, stuff: Stuff, nx: number, ny: number, nz: number): void => {
    if (away >= best) return;
    best = away;
    found = { stuff, nx, ny, nz };
  };
  for (const w of school.walls) {
    if (w.level !== level || y < w.low - 0.05 || y > w.high + 0.05) continue;
    const stuff = w.window ? 'glass' : 'plaster';
    if (w.x0 === w.x1) {
      if (to.z < Math.min(w.z0, w.z1) - 0.1 || to.z > Math.max(w.z0, w.z1) + 0.1) continue;
      offer(Math.abs(to.x - w.x0), stuff, from.x < w.x0 ? -1 : 1, 0, 0);
    } else {
      if (to.x < Math.min(w.x0, w.x1) - 0.1 || to.x > Math.max(w.x0, w.x1) + 0.1) continue;
      offer(Math.abs(to.z - w.z0), stuff, 0, 0, from.z < w.z0 ? -1 : 1);
    }
  }
  for (const b of school.blocks) {
    if (b.level !== level || y > b.top + 0.1) continue;
    if (to.x < b.x0 - 0.1 || to.x > b.x1 + 0.1 || to.z < b.z0 - 0.1 || to.z > b.z1 + 0.1) continue;
    const stuff = METAL.test(b.look) ? 'metal' : 'wood';
    if (from.x < b.x0) offer(Math.abs(to.x - b.x0), stuff, -1, 0, 0);
    if (from.x > b.x1) offer(Math.abs(to.x - b.x1), stuff, 1, 0, 0);
    if (from.z < b.z0) offer(Math.abs(to.z - b.z0), stuff, 0, 0, -1);
    if (from.z > b.z1) offer(Math.abs(to.z - b.z1), stuff, 0, 0, 1);
    if (from.y > floor + b.top) offer(Math.abs(y - b.top), stuff, 0, 1, 0);
  }
  const fall = to.y < from.y;
  if (fall) offer(Math.abs(y), 'wood', 0, 1, 0);
  else {
    const over = school.rooms.find(
      r => r.level === level && r.high > 0 && to.x >= r.x0 && to.x <= r.x1 && to.z >= r.z0 && to.z <= r.z1,
    );
    if (over) offer(Math.abs(y - over.high), 'plaster', 0, -1, 0);
  }
  if (found) return found;
  // nothing near in the plan: it faces the gun
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  const dz = from.z - to.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  return { stuff: 'plaster', nx: dx / l, ny: dy / l, nz: dz / l };
}
export const floorBelow = (y: number): number => Math.floor((y + 0.3) / LEVEL_HEIGHT) * LEVEL_HEIGHT;
