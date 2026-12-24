// The walking battery: it wants the church. Its own shell, caught on the line and sent back three times, is what fells it.
import { CHURCH_Z, HOME } from '../data/field.ts';
import { WALKER } from '../data/tune.ts';
import { hurtMan, hurtMech, say } from './combat.ts';
import { between, roll } from './dice.ts';
import { angDiff, clamp, forward, yawTo } from './math.ts';
import type { Game, Walker } from './types.ts';
import { slowDown } from './walls.ts';

const SHELL_SPEED = 95; // m/s, on its way back

export const newWalker = (): Walker => ({
  x: between(-8, 8),
  z: CHURCH_Z + WALKER.start,
  st: 'walk',
  t: 0,
  hits: 0,
  shots: 0,
  tx: HOME.x,
  tz: HOME.z,
  fall: 0,
  back: null,
});

function walk(g: Game, w: Walker, dt: number): void {
  if (w.z < CHURCH_Z + WALKER.stop) w.z += WALKER.speed * dt * (1 + w.hits * 0.25);
  w.x += Math.sin(w.t * 0.35) * dt * 0.5;
  if (w.t <= (w.shots ? WALKER.wait : WALKER.firstWait)) return;
  w.st = 'aim';
  w.t = 0;
  w.shots++;
  const beds = g.wounded.filter(p => !p.dead);
  const bed = beds[Math.floor(roll() * beds.length)];
  w.tx = clamp(bed.x + between(-1, 1), -6, 6);
  w.tz = HOME.z;
  g.emit('walkAim', null);
}
// How the mech stands to the line of fire: `off` = metres beside it, `along` = 0 at the walker .. 1 at the church.
export function toLine(g: Game, w: Walker): { off: number; along: number } {
  const m = g.mech;
  const dx = w.tx - w.x;
  const dz = w.tz - w.z;
  const l = Math.hypot(dx, dz);
  const off = Math.abs((m.x - w.x) * dz - (m.z - w.z) * dx) / l;
  return { off, along: ((m.x - w.x) * dx + (m.z - w.z) * dz) / (l * l) };
}
function fire(g: Game, w: Walker): void {
  const m = g.mech;
  const { off, along } = toLine(g, w);
  const face = Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, w.x, w.z)));
  w.st = 'walk';
  w.t = 0;
  const ok = along > 0.1 && along < 1 && off < WALKER.line && m.guard > 0.7 && face < 0.75;
  g.emit('walkFire', { ok, x: ok ? m.x : w.tx, z: ok ? m.z : w.tz });
  if (ok) {
    m.press = 100;
    m.over = 0;
    m.loaded = true;
    m.push = 20;
    g.emit('walkCaught', null);
    slowDown(g, 0.25, 0.45);
    return;
  }
  g.emit('boom', { x: w.tx, z: w.tz, s: 3, mortar: false });
  for (const p of [...g.wounded, ...g.men]) {
    const d = Math.hypot(p.x - w.tx, p.z - w.tz);
    if (d < 5.2) hurtMan(g, p, d < 2.4 ? 90 : 34);
  }
  if (along > 0 && off < 2) hurtMech(g, 40, w.x, w.z);
  say(g, 'sergeant', 'churchHit', 3, true);
}
function dawn(g: Game): void {
  g.phase = 'won';
  g.gun.st = 'done';
  g.gun.t = 0;
  g.mech.press = 0;
  g.mech.loaded = false;
  for (const e of g.enemies) e.hp = 0;
  g.bullets.length = 0;
  g.emit('dawn', null);
}
export function stepWalker(g: Game, w: Walker, dt: number): void {
  w.t += dt;
  if (w.st === 'fall') {
    w.fall += dt;
    if (w.fall > 3.2 && g.phase === 'play') dawn(g);
    return;
  }
  if (w.st === 'walk') walk(g, w, dt);
  else if (w.t > WALKER.aimSec) fire(g, w);
  if (w.back === null) return;
  w.back -= dt;
  if (w.back > 0) return;
  w.back = null;
  w.hits++;
  w.t = 0;
  w.st = 'walk';
  g.emit('walkHit', { n: w.hits });
  slowDown(g, 0.25, 0.5);
  if (w.hits < WALKER.hits) return;
  w.st = 'fall';
  w.fall = 0;
  g.emit('walkFall', null);
}
// The pressure is let go with the battery's own shell in the shield. Returns true if there was one.
export function giveBack(g: Game, yaw: number): boolean {
  const w = g.night.walker;
  const m = g.mech;
  if (!m.loaded || !w) return false;
  m.loaded = false;
  const ok = Math.abs(angDiff(yaw, yawTo(m.x, m.z, w.x, w.z))) < 0.3;
  const [fx, fz] = forward(yaw);
  const d = Math.hypot(w.x - m.x, w.z - m.z);
  m.press = 0;
  m.over = 0;
  m.push = 9;
  g.emit('giveBack', { ok, fx, fz, d });
  if (ok) w.back = d / SHELL_SPEED;
  return true;
}
