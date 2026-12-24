// The four lines of the beach: what they stop, and what happens when one opens.
import { GATE_Z } from '../data/field.ts';
import { SQUAD } from '../data/tune.ts';
import { addMan, alive } from './combat.ts';
import { between } from './dice.ts';
import { clamp, lerp } from './math.ts';
import type { Game, Wall, WallPart } from './types.ts';

const NO_WALL_Z = -1e4; // no line in front

export const inPart = (p: WallPart, x: number, pad = 0): boolean => x > p.x0 + pad && x < p.x1 - pad;
export const holeAt = (w: Wall, x: number, pad = 0): WallPart | undefined =>
  w.parts.find(p => !p.alive && inPart(p, x, pad));
// the line that is still shut
export const nextWall = (g: Game): Wall | undefined => g.walls.find(w => !w.gap);
export function frontZ(g: Game): number {
  if (g.mission === 'beach') return nextWall(g)?.z ?? GATE_Z;
  return (g.march && nextWall(g)?.z) ?? NO_WALL_Z;
}
// Does a wall stop someone at x going from z0 to z1? `pad`: how near he may come.
export function wallStops(g: Game, x: number, z0: number, z1: number, pad: number): boolean {
  for (const w of g.walls) {
    const goingIn = z0 >= w.z && z1 < w.z + pad && z1 < z0;
    const goingOut = z0 < w.z && z1 > w.z - pad && z1 > z0;
    if ((goingIn || goingOut) && !holeAt(w, x, 0.6)) return true;
  }
  return false;
}
interface Place {
  x: number;
  z: number;
}
// A wall between someone and where he wants to go (`to`): `to` becomes the hole, or the foot of the wall to wait at.
export function byTheHole(g: Game, from: Place, to: Place): void {
  for (const w of g.walls) {
    const goingIn = from.z > w.z + 1.2 && to.z < w.z + 1.2;
    const goingOut = from.z < w.z - 1.2 && to.z > w.z - 1.2;
    if (!goingIn && !goingOut) continue;
    const p = w.gap;
    if (!p) to.z = from.z > w.z ? w.z + 2.4 : w.z - 2.4;
    else if (Math.abs(from.x - clamp(from.x, p.x0 + 1.4, p.x1 - 1.4)) > 0.05 && Math.abs(from.z - w.z) < 14) {
      to.x = clamp(from.x, p.x0 + 1.8, p.x1 - 1.8);
      to.z = from.z > w.z ? Math.min(from.z, w.z + 4) : Math.max(from.z, w.z - 4);
    } else to.x = clamp(to.x, p.x0 + 1.6, p.x1 - 1.6);
    return;
  }
}
const isLow = (w: Wall): boolean => w.height < 2.5;
// Shots pass over the wire and the barricades, and through holes.
export function clearShot(g: Game, z0: number, z1: number, x0: number, x1: number): boolean {
  for (const w of g.walls) {
    if (isLow(w) || (z0 - w.z) * (z1 - w.z) >= 0) continue;
    if (!holeAt(w, lerp(x0, x1, (w.z - z0) / (z1 - z0)))) return false;
  }
  return true;
}

// The squad takes the line: a checkpoint, and everyone runs through the hole.
export function secure(g: Game, w: Wall, p: WallPart): void {
  if (g.mission !== 'beach') {
    for (const e of g.enemies) if (e.kind === 'nest' && Math.abs(e.z - w.z) < 12) e.doom = g.t + between(0.4, 1.4);
    g.emit('secure', { wall: w, part: p });
    return;
  }
  g.zone = w.id + 1;
  g.checkpoint = { x: p.cx, z: w.z - 7, zone: g.zone, men: alive(g).length, flags: { ...g.flags } };
  g.bullets = g.bullets.filter(b => b.ours);
  g.zones.length = 0;
  g.emit('secure', { wall: w, part: p });
  if (w.id === 0) {
    for (const m of alive(g)) {
      m.task = 'assault';
      m.gx = p.cx + between(-7, 7);
      m.gz = w.z - between(5, 12);
      m.until = g.t + between(3, 4);
    }
    return;
  }
  const more = w.id === 1 ? Math.min(SQUAD.max, alive(g).length + SQUAD.reinforce) - alive(g).length : 0;
  alive(g)
    .sort((a, b) => a.z - b.z)
    .forEach((m, i) => {
      if (m.z > w.z + 3) {
        m.z = Math.min(m.z, w.z + 4 + i * 0.75);
        m.x = clamp(m.x, p.cx - 3.4 + (i % 4) * 1.6, p.cx + 3.2 - (i % 3) * 1.1);
      }
      m.rushUntil = g.t + 2.6;
    });
  for (let i = 0; i < more; i++) addMan(g, p.cx + between(-3, 3), w.z + 16 + i * 2.2).rushUntil = g.t + 3;
  if (more > 0) g.emit('reinforce', { n: more });
  g.checkpoint.men = alive(g).length;
  for (const m of alive(g)) {
    m.task = 'assault';
    m.gx = p.cx + between(-12, 12);
    m.gz = w.z - between(17, 27);
    m.until = g.t + between(5.5, 7.5);
    m.hp = SQUAD.hp;
  }
  for (const e of g.enemies) if (e.kind === 'nest' && Math.abs(e.z - w.z) < 9) e.doom = g.t + between(0.9, 2.4);
}
export function breakWall(g: Game, w: Wall, p: WallPart): void {
  p.alive = false;
  if (g.blowing?.wall === w) g.blowing = null; // the charges burning on it are gone with it
  if (!w.gap) {
    w.gap = p;
    if (g.mission === 'beach' || g.march) secure(g, w, p);
  }
  g.emit('wall', { wall: w, part: p });
  slowDown(g, 0.22, 0.32);
}
// something bigger than the mech takes the line away
export function blowIn(g: Game, w: Wall): void {
  const [p] = w.parts;
  p.alive = false;
  w.gap = p;
  g.emit('wall', { wall: w, part: p });
  slowDown(g, 0.18, 0.7);
}
// time runs at `rate` for `sec`: the weight of a heavy hit
export function slowDown(g: Game, rate: number, sec: number): void {
  g.slow = rate;
  g.slowT = sec;
}
