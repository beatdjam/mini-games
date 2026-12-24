// The great guns of the marches. One at a time takes aim; its shell, caught on the line and thrown back, silences it.
import { CANNON } from '../data/tune.ts';
import { alive, hurtMan, hurtMech, hurtTruck } from './combat.ts';
import { between, roll } from './dice.ts';
import { angDiff, yawTo } from './math.ts';
import { catchShell, shellLands } from './shell.ts';
import type { Cannon, Game, March } from './types.ts';
import { toLine } from './walker.ts';
import { slowDown } from './walls.ts';

export function addCannon(march: March, kind: Cannon['kind'], at: { x: number; y: number; z: number }, need = 1): void {
  march.cannons.push({ kind, ...at, st: 'wait', t: 0, tx: 0, tz: 0, hits: 0, need });
}
export const liveCannons = (g: Game): Cannon[] => g.march?.cannons.filter(c => c.st !== 'dead') ?? [];

// a lorry if there is one, else a man, else the mech
function pickPlace(g: Game, march: March): { x: number; z: number } {
  const trucks = march.trucks.filter(t => !t.dead);
  if (trucks.length) return trucks[Math.floor(roll() * trucks.length)];
  const men = alive(g);
  return men.length ? men[Math.floor(roll() * men.length)] : g.mech;
}
function aim(g: Game, march: March, c: Cannon): void {
  const at = pickPlace(g, march);
  c.st = 'aim';
  c.t = 0;
  c.tx = at.x + between(-1, 1);
  c.tz = at.z + between(-1, 1);
  g.emit('cannonAim', c);
}
function fire(g: Game, c: Cannon): void {
  const m = g.mech;
  const { off, along } = toLine(g, c);
  const face = Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, c.x, c.z)));
  const ok = along > 0.05 && along < 1.05 && off < CANNON.line && m.guard > 0.7 && face < 0.8;
  c.st = 'wait';
  c.t = 0;
  g.emit('cannonFire', { c, ok, x: ok ? m.x : c.tx, z: ok ? m.z : c.tz });
  if (ok) {
    catchShell(g);
    m.push = 16;
    g.emit('cannonCaught', null);
    slowDown(g, 0.25, 0.4);
    return;
  }
  g.emit('boom', { x: c.tx, z: c.tz, s: 2.6, mortar: false });
  for (const p of alive(g)) {
    const d = Math.hypot(p.x - c.tx, p.z - c.tz);
    if (d < CANNON.blast) hurtMan(g, p, d < 2.4 ? 70 : 26);
  }
  for (const t of g.march?.trucks ?? []) if (Math.hypot(t.x - c.tx, t.z - c.tz) < CANNON.blast) hurtTruck(g, t, 90);
  if (Math.hypot(m.x - c.tx, m.z - c.tz) < CANNON.blast) hurtMech(g, 26, c.x, c.z);
}
function land(g: Game): void {
  const m = g.mech;
  // the one it was thrown at is still the one the mech faces most
  const off = (c: Cannon): number => Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, c.x, c.z)));
  const c = liveCannons(g).sort((a, b) => off(a) - off(b))[0];
  if (!c) return;
  c.hits++;
  c.t = 0;
  c.st = c.hits >= c.need ? 'dead' : 'wait';
  g.emit(c.st === 'dead' ? 'cannonDead' : 'cannonHit', c);
  slowDown(g, 0.25, 0.45);
}
export function stepCannons(g: Game, march: March, dt: number): void {
  if (shellLands(g, dt)) land(g);
  const live = liveCannons(g);
  if (!live.length) return;
  for (const c of live) c.t += dt;
  const aiming = live.find(c => c.st === 'aim');
  if (aiming) {
    if (aiming.t > CANNON.aimSec) fire(g, aiming);
    return;
  }
  if (g.mech.shell || g.thrown !== null) return;
  // the one that has waited longest is next
  const next = live.sort((a, b) => b.t - a.t)[0];
  const waited = Math.min(...live.map(c => c.t));
  if (waited > (march.flags.cannonFired ? CANNON.wait : CANNON.firstWait)) {
    march.flags.cannonFired = true;
    aim(g, march, next);
  }
}
