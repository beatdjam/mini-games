// Shots in the air, and what each one meets first: the shield, the mech, a man, an enemy, a wall, the ground.
import { MECH } from '../data/tune.ts';
import { blast, everyone, hurtEnemy, hurtMan, hurtMech, hurtTruck, isLying } from './combat.ts';
import { roll } from './dice.ts';
import { clamp, forward, lerp } from './math.ts';
import { groundY } from './terrain.ts';
import type { Bullet, Game, Man, Wounded } from './types.ts';
import { holeAt } from './walls.ts';

interface Point {
  x: number;
  y: number;
  z: number;
}
// the chance that a shot passes over a man who keeps his head down
const DUCK = { post: 0.82, other: 0.35 };
// how much more a shot does to a man than to the mech
const FLESH = { beach: 2.7, church: 5.2, lying: 3.2 };

function shellBurst(g: Game, b: Bullet): void {
  g.emit('boom', { x: b.x, z: b.z, s: 1.5, mortar: false });
  if (Math.hypot(b.x - g.mech.x, b.z - g.mech.z) < 4 && g.mech.guard < 0.5) hurtMech(g, 6, b.x, b.z);
  blast(g, { x: b.x, z: b.z, r: 4, enemy: 0, men: 45 });
}
function onShield(g: Game, b: Bullet, was: Point): boolean {
  const m = g.mech;
  if (m.guard <= 0.6 || g.phase !== 'play') return false;
  const [fx, fz] = forward(m.yaw);
  const cx = m.x + fx * MECH.shieldOut;
  const cz = m.z + fz * MECH.shieldOut;
  // the distance in front of the plate before and after this step
  const s0 = (was.x - cx) * fx + (was.z - cz) * fz;
  const s1 = (b.x - cx) * fx + (b.z - cz) * fz;
  if (s0 < -0.1 || s1 >= 0 || s0 - s1 <= 0.001) return false;
  const u = s0 / (s0 - s1);
  const x = lerp(was.x, b.x, u);
  const y = lerp(was.y, b.y, u);
  const z = lerp(was.z, b.z, u);
  if (Math.abs((x - cx) * -fz + (z - cz) * fx) >= MECH.shieldHalf || y >= m.y + MECH.shieldHeight) return false;
  m.took += b.pressure;
  m.press = Math.min(100, m.press + b.pressure);
  if (b.shell) m.push = Math.max(m.push, 9);
  g.emit('block', { x, y, z, pressure: b.pressure, shell: b.shell, k: m.press / 100 });
  return true;
}
function onMech(g: Game, b: Bullet, was: Point): boolean {
  const m = g.mech;
  if (Math.hypot(b.x - m.x, b.z - m.z) >= 1.25 || b.y >= m.y + 5.2 || g.phase !== 'play' || m.charge) return false;
  hurtMech(g, b.shell ? b.damage : b.damage * MECH.softHit, was.x, was.z);
  g.emit('mechHit', b);
  if (b.shell) shellBurst(g, b);
  return true;
}
const topOf = (p: Man | Wounded): number => (isLying(p) ? 0.95 : p.crouch > 0.5 ? 1.25 : 1.85);
function onMen(g: Game, b: Bullet): boolean {
  for (const p of everyone(g)) {
    if (p.dead || Math.abs(p.x - b.x) >= 0.9 || Math.abs(p.z - b.z) >= 0.9) continue;
    if (Math.hypot(p.x - b.x, p.z - b.z) >= 0.55 || b.y >= p.y + topOf(p)) continue;
    const lying = isLying(p);
    if (!lying && p.crouch > 0.5 && !b.passed && roll() < (p.task === 'post' ? DUCK.post : DUCK.other)) {
      b.passed = true;
      continue;
    }
    hurtMan(g, p, b.damage * (g.mission === 'beach' || g.march ? FLESH.beach : lying ? FLESH.lying : FLESH.church));
    g.emit('manHit', b);
    if (b.shell) shellBurst(g, b);
    return true;
  }
  return false;
}
function onTrucks(g: Game, b: Bullet): boolean {
  for (const t of g.march?.trucks ?? []) {
    if (t.dead || Math.abs(b.x - t.x) > 1.4 || Math.abs(b.z - t.z) > 3.2 || b.y > t.y + 3) continue;
    hurtTruck(g, t, b.damage);
    g.emit('truckHit', { x: b.x, y: b.y, z: b.z });
    if (b.shell) shellBurst(g, b);
    return true;
  }
  return false;
}
function onEnemies(g: Game, b: Bullet, was: Point): boolean {
  for (const e of g.enemies) {
    if (e.hp <= 0 || b.y >= e.y + e.h + e.lift || b.y <= e.y - 0.3) continue;
    const dx = b.x - was.x;
    const dz = b.z - was.z;
    const u = clamp(((e.x - was.x) * dx + (e.z - was.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const x = was.x + dx * u;
    const z = was.z + dz * u;
    if (Math.hypot(x - e.x, z - e.z) >= e.r) continue;
    hurtEnemy(g, e, b.damage, 'men');
    g.emit('hit', { x, y: b.y, z, e, ours: b.ours });
    return true;
  }
  return false;
}
function onWall(g: Game, b: Bullet, was: Point): boolean {
  const hit = g.walls.some(
    w => (was.z - w.z) * (b.z - w.z) <= 0 && w.height > 2.5 && b.y < w.height - 0.4 && !holeAt(w, b.x),
  );
  if (!hit) return false;
  g.emit('spat', { x: b.x, y: b.y, z: was.z, ours: b.ours });
  if (b.shell) shellBurst(g, b);
  return true;
}
function onGround(g: Game, b: Bullet): boolean {
  if (b.y >= groundY(b.x, b.z)) return false;
  g.emit('dirt', { x: b.x, y: b.y, z: b.z, ours: b.ours });
  if (b.shell) shellBurst(g, b);
  return true;
}
export function stepBullets(g: Game, dt: number): void {
  let n = 0;
  for (const b of g.bullets) {
    if (b.life <= 0) continue;
    b.life -= dt;
    const was = { x: b.x, y: b.y, z: b.z };
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const met = b.ours
      ? onEnemies(g, b, was)
      : onShield(g, b, was) || onMech(g, b, was) || onMen(g, b) || onTrucks(g, b);
    if (met || onWall(g, b, was) || onGround(g, b)) continue;
    g.bullets[n++] = b;
  }
  g.bullets.length = n;
}
