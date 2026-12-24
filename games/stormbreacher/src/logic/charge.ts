// The charge: the stored pressure let go at once. It runs down what stands in the way and breaks the wire.
import { AREAS } from '../data/areas.ts';
import { FIELD_HALF } from '../data/field.ts';
import { CHARGE, MECH } from '../data/tune.ts';
import { hurtEnemy } from './combat.ts';
import { clamp } from './math.ts';
import { groundY } from './terrain.ts';
import type { Charge, Game } from './types.ts';
import { breakWall, holeAt, inPart, slowDown } from './walls.ts';

const OVERRUN = 10; // so far past the north edge a charge may go, to reach what stands behind it (m)

export const chargeReach = (pressure: number): number => CHARGE.reach + CHARGE.reachPerPressure * pressure;

export function startCharge(g: Game, fx: number, fz: number): void {
  const m = g.mech;
  const crit = m.press >= 100;
  m.charge = { pressure: m.press, crit, fx, fz, left: chargeReach(m.press), hit: new Set(), broke: -1 };
  g.emit('charge', { k: m.press / 100, crit });
  m.press = 0;
  m.over = 0;
  slowDown(g, 0.12, 0.09);
}

// The shock at the end of it. `part`: how much of its size (a charge a wall threw back is smaller).
function shock(g: Game, c: Charge, part: number): void {
  const k = c.pressure / 100;
  const r = (5 + 7 * k) * part;
  const x = g.mech.x + c.fx * 2.5;
  const z = g.mech.z + c.fz * 2.5;
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - x;
    const dz = e.z - z;
    const d = Math.hypot(dx, dz) - e.r;
    if (d >= r) continue;
    hurtEnemy(g, e, 60 + 150 * k, 'charge');
    if (e.kind === 'nest') continue;
    e.vx = (dx / (d + 1)) * 14;
    e.vz = (dz / (d + 1)) * 14;
  }
  g.emit('chargeEnd', { x, z, r, k, crit: c.crit });
}

// Goes through the lines from the mech to (nx, nz). Returns the x it comes out at, or null when a wall threw it back.
function throughWalls(g: Game, c: Charge, fromX: number, nz: number): number | null {
  const m = g.mech;
  let nx = fromX;
  for (const w of g.walls) {
    const goingIn = m.z > w.z - 1 && nz < w.z + 3.2;
    const goingOut = m.z < w.z - 1 && nz > w.z - 3.2;
    if (c.broke === w.id || !(goingIn || goingOut) || holeAt(w, nx, 0.8)) continue;
    const beside = holeAt(w, nx, -1.5);
    if (beside) {
      nx = clamp(nx, beside.x0 + 1.8, beside.x1 - 1.8);
      continue;
    }
    const x = nx;
    const p = w.parts.find(q => q.alive && inPart(q, x, -0.6));
    if (!p || c.pressure + 0.5 < p.need || p.fuse < 1) {
      m.charge = null;
      m.press = c.pressure * 0.55;
      m.push = 17;
      g.emit('bounce', { need: p ? p.need : 0, fuse: p ? p.fuse : 1 });
      shock(g, c, 0.6);
      return null;
    }
    breakWall(g, w, p);
    c.left = Math.max(c.left, 13);
    c.broke = w.id;
    nx = clamp(nx, p.x0 + 2, p.x1 - 2);
  }
  return nx;
}

export function stepCharge(g: Game, c: Charge, dt: number): void {
  const m = g.mech;
  const k = c.pressure / 100;
  const speed = 46 + c.pressure * 0.14;
  const d = Math.min(c.left, speed * dt);
  const wide = 2.7 + 2.2 * k;
  const { half: side, north, south } = AREAS[g.mission];
  const half = (g.mission === 'church' ? FIELD_HALF : side) - 1.5;
  const nz = clamp(m.z + c.fz * d, north - OVERRUN, Math.min(7, south));
  const nx = throughWalls(g, c, clamp(m.x + c.fx * d, -half, half), nz);
  if (nx === null) return;
  m.x = nx;
  m.z = nz;
  m.y = groundY(nx, nz);
  m.vx = c.fx * 9;
  m.vz = c.fz * 9;
  c.left -= d;
  for (const e of g.enemies) {
    if (e.hp <= 0 || c.hit.has(e.id) || Math.hypot(e.x - m.x, e.z - m.z) >= wide + e.r) continue;
    c.hit.add(e.id);
    hurtEnemy(g, e, CHARGE.damage + c.pressure * CHARGE.damagePerPressure, 'charge');
    if (e.kind !== 'tank') continue;
    if (e.hp > 0) c.left = Math.min(c.left, 2);
    else {
      slowDown(g, 0.18, 0.3);
      g.emit('pierced', e);
    }
  }
  for (const b of g.bullets) if (!b.ours && Math.hypot(b.x - m.x, b.z - m.z) < wide + 1.5) b.life = 0;
  g.emit('chargeTick', { k });
  if (c.left > 0.01) return;
  m.charge = null;
  shock(g, c, 1);
  if (c.crit) m.hp = Math.min(MECH.hp, m.hp + CHARGE.critHeal);
}
