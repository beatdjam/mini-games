// Moving the mech over the ground: the edges of the field, the lines, and the things too big to walk through.
import { CHURCH_HALF, CHURCH_Z, FIELD_HALF, RUINS } from '../data/field.ts';
import { clamp } from './math.ts';
import { footY } from './terrain.ts';
import type { Game, Mech } from './types.ts';
import { inPart, wallStops } from './walls.ts';

const EDGE = 1.5; // half the mech's width (m)
const NEST_R = 6;
const TANK_R = 4.2;
const RUIN_R = 4.6;

function pushOut(m: Mech, x: number, z: number, r: number): void {
  const ax = m.x - x;
  const az = m.z - z;
  const d = Math.hypot(ax, az);
  if (d >= r || d <= 0.01) return;
  m.x += (ax / d) * (r - d);
  m.z += (az / d) * (r - d);
}
export function moveMech(g: Game, dx: number, dz: number): void {
  const m = g.mech;
  const church = g.mission === 'church';
  const half = church ? CHURCH_HALF : FIELD_HALF;
  m.x = clamp(m.x + dx, -half + EDGE, half - EDGE);
  const step = church ? clamp(m.z + dz, CHURCH_Z - 46, CHURCH_Z + 4) - m.z : dz;
  const nz = m.z + step;
  if (wallStops(g, m.x, m.z, nz, 2.6)) m.vz = 0;
  else m.z = Math.min(nz, 10);
  for (const w of g.walls) {
    if (!w.gap || Math.abs(m.z - w.z) >= 2.4) continue;
    const hole = w.parts.find(p => !p.alive && inPart(p, m.x, -1));
    if (hole) m.x = clamp(m.x, hole.x0 + 1.6, hole.x1 - 1.6);
  }
  for (const e of g.enemies)
    if (e.kind === 'nest' || e.kind === 'tank') pushOut(m, e.x, e.z, e.kind === 'nest' ? NEST_R : TANK_R);
  for (const [x, z] of RUINS) pushOut(m, x, z, RUIN_R);
  for (const w of g.walls)
    if (w.id >= g.zone && !w.gap && m.z < w.z + 2.6) {
      m.z = w.z + 2.6;
      m.vz = Math.max(0, m.vz);
      break;
    }
  m.x = clamp(m.x, -half + EDGE, half - EDGE);
  m.y = footY(m.x, m.z);
}
