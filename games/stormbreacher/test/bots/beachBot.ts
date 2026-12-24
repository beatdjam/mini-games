// Plays the beach without a screen. `skill` 0..1: how well it reads the fight. `care` false: it never stands in front
// of the sappers. The tests and the balance runs use it.
import { roll } from '../../src/logic/dice.ts';
import { angDiff } from '../../src/logic/math.ts';
import type { Controls, Enemy, Game } from '../../src/logic/types.ts';
import { chargeReach } from '../../src/logic/charge.ts';

export interface BotMind {
  care: boolean;
  right: boolean; // likes the right crack
  n: number;
  act: number | null; // decides again at this time
  wide: Enemy | null;
  brace: boolean;
  back: number;
}
export const newMind = (care = true, right = false): BotMind => ({
  care,
  right,
  n: 0,
  act: null,
  wide: null,
  brace: false,
  back: 0,
});
const still = (yaw: number): Controls => ({ mx: 0, mz: 0, yaw, fire: false, guard: false, dash: false, aim: null });
// tilt the stick so the mech goes along (gx, gz) while it faces c.yaw
export function head(c: Controls, gx: number, gz: number, l: number): void {
  const s = Math.sin(c.yaw);
  const co = Math.cos(c.yaw);
  c.mx = (gx * co - gz * s) / l;
  c.mz = (-gx * s - gz * co) / l;
}
// the enemy the bot faces
export function faced(g: Game): Enemy | null {
  const m = g.mech;
  let best: Enemy | null = null;
  let least = 0.3;
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - m.x, e.z - m.z);
    const a = Math.abs(angDiff(m.yaw, Math.atan2(-(e.x - m.x), -(e.z - m.z)))) + d * 0.004;
    if (d < 44 && a < least) {
      least = a;
      best = e;
    }
  }
  return best;
}
export const bracing = (g: Game, skill: number): boolean =>
  (g.salvo.st === 'aim' && g.salvo.t > 0.45 + (1 - skill) * 0.6) || g.salvo.st === 'fire';

export function beachBot(g: Game, mind: BotMind, skill: number): Controls {
  const m = g.mech;
  const c = still(m.yaw);
  mind.n++;
  const yawTo = (x: number, z: number): number => Math.atan2(-(x - m.x), -(z - m.z));
  const far = (e: { x: number; z: number }): number => Math.hypot(e.x - m.x, e.z - m.z);
  const enemies = g.enemies.filter(e => e.hp > 0);
  const nests = enemies.filter(e => e.kind === 'nest' && (e.firing || e.warm > 0));
  const near = enemies
    .filter(e => e.kind !== 'nest')
    .map(e => ({ e, d: far(e) }))
    .sort((a, b) => a.d - b.d)[0];
  const o = g.objective ?? { x: 0, z: m.z - 20 };
  const w = g.walls.find(q => !q.gap);
  let part = null;
  if (w && w.id < 3) {
    const taste = (cx: number): number => (w.id === 0 ? 0 : Math.abs(cx - m.x) + (mind.right ? -cx : cx) * 0.5);
    part = w.parts.slice().sort((a, b) => taste(a.cx) - taste(b.cx))[0];
    if (w.id === 0) part = w.parts.reduce((a, b) => (Math.abs(a.cx - m.x) < Math.abs(b.cx - m.x) ? a : b));
  }
  mind.brace = bracing(g, skill);
  if (g.gun.st === 'aim' || g.gun.st === 'catch' || g.gun.st === 'hold') {
    c.guard = true;
    c.yaw = yawTo(0, -236);
    if (g.gun.st === 'hold' && g.gun.t > 0.6) c.guard = false; // throws the shell back
    return c;
  }
  if (g.gun.st === 'cracked' && m.press >= 60) {
    c.guard = true;
    c.yaw = yawTo(0, -236);
    if (Math.hypot(m.x, m.z + 236) < chargeReach(m.press) && Math.abs(angDiff(c.yaw, m.yaw)) < 0.3)
      c.fire = mind.n % 2 === 0;
    else c.mz = 1;
    return c;
  }
  if (g.blowing) {
    const b = g.blowing;
    c.guard = true;
    c.yaw = yawTo(b.part.cx, b.wall.z);
    if (b.lit) {
      const gz = b.wall.z + 15 - m.z;
      const gx = b.part.cx - m.x;
      const l = Math.hypot(gx, gz);
      if (l > 1.5) head(c, gx, gz, l);
    } else {
      c.yaw = yawTo(b.part.cx, b.wall.z - 9);
      if (Math.abs(angDiff(c.yaw, m.yaw)) < 0.12 && m.press > 25) c.fire = mind.n % 2 === 0;
      else c.mz = 1;
    }
    return c;
  }
  if (g.sappers) return withSappers(g, mind, c, enemies, nests);
  if (part && w && part.fuse < 1 && w.id < 3) part = w.parts.find(q => q.fuse >= 1) ?? part;
  const need = part && part.fuse >= 1 ? part.need : 999;
  if (part && w && m.press >= need + 2) {
    const d = Math.hypot(part.cx - m.x, w.z - m.z);
    c.yaw = yawTo(w.id === 0 ? m.x : part.cx, w.z);
    c.guard = true;
    const ready = d < chargeReach(m.press) - 1 && Math.abs(angDiff(c.yaw, m.yaw)) < 0.12;
    if (ready && Math.abs(m.x + (part.cx - m.x)) < 25) c.fire = mind.n % 2 === 0;
    else c.mz = 1;
  } else {
    mind.back = part ? chargeReach(part.need) - 2 : 14;
    standAndFight(g, mind, c, skill, { enemies, nests, near: near ?? null, o });
  }
  const zone = g.zones.find(z => far(z) < z.r + 1.5 && z.t > 0.5 + (1 - skill));
  if (zone) {
    const ax = m.x - zone.x;
    const az = m.z - zone.z;
    head(c, ax, az, Math.hypot(ax, az) || 1);
    if (skill > 0.5) c.dash = true;
  }
  // back on the near side of a line already taken: return by its hole
  const behind = g.walls.find(q => q.gap && m.z > q.z && o.z < q.z);
  if (behind?.gap && !c.dash) {
    const gx = behind.gap.cx - m.x;
    const gz = Math.abs(gx) > 3 ? Math.max(0, behind.z + 5 - m.z) : -6;
    head(c, gx, gz, Math.hypot(gx, gz) || 1);
  }
  c.aim = faced(g) ?? c.aim;
  return c;
}
export function withSappers(g: Game, mind: BotMind, c: Controls, enemies: Enemy[], nests: Enemy[]): Controls {
  const m = g.mech;
  const job = g.sappers;
  if (!job) return c;
  const yawTo = (x: number, z: number): number => Math.atan2(-(x - m.x), -(z - m.z));
  const { cx } = job.part;
  const wz = job.wall.z;
  const threats = enemies
    .filter(e => e.kind === 'grunt' || e.kind === 'hound')
    .map(e => ({ e, d: Math.hypot(e.x - cx, e.z - (wz + 9)) }))
    .sort((a, b) => a.d - b.d);
  let sx = 0;
  let sz = 0;
  for (const { e } of threats) {
    const l = Math.hypot(e.x - cx, e.z - wz);
    sx += (e.x - cx) / l;
    sz += (e.z - wz) / l;
  }
  const l0 = Math.hypot(sx, sz) || 1;
  const gx = (mind.care ? cx + (sx / l0) * 5.5 : cx) - m.x;
  const gz = (mind.care ? wz + 3 + (sz / l0) * 5.5 : wz + 19) - m.z;
  const l = Math.hypot(gx, gz) || 1;
  c.yaw = threats.length ? Math.atan2(-sx, -sz) : m.yaw;
  if (!mind.care) {
    c.guard = true;
    c.yaw = nests.length ? yawTo(nests[0].x, nests[0].z) : 0;
  } else if (mind.brace) c.guard = true;
  else if (threats.length) {
    const { e } = threats[0];
    c.yaw = yawTo(e.x, e.z);
    c.fire = m.guard < 0.2;
    c.aim = e;
  }
  if (l > 0.8) head(c, gx, gz, l);
  return c;
}
interface Seen {
  enemies: Enemy[];
  nests: Enemy[];
  near: { e: Enemy; d: number } | null;
  o: { x: number; z: number };
}
export function standAndFight(g: Game, mind: BotMind, c: Controls, skill: number, seen: Seen): void {
  const m = g.mech;
  const yawTo = (x: number, z: number): number => Math.atan2(-(x - m.x), -(z - m.z));
  const far = (e: { x: number; z: number }): number => Math.hypot(e.x - m.x, e.z - m.z);
  const { enemies, nests, near, o } = seen;
  const sources: [Enemy, number][] = [
    ...nests.map((e): [Enemy, number] => [e, 1]),
    ...enemies.filter(e => e.lock > 0).map((e): [Enemy, number] => [e, 3]),
    ...enemies.filter(e => e.kind === 'grunt' && far(e) < 32).map((e): [Enemy, number] => [e, 0.4]),
  ];
  let sx = 0;
  let sz = 0;
  for (const [e, k] of sources) {
    const l = far(e);
    sx += ((e.x - m.x) / l) * k;
    sz += ((e.z - m.z) / l) * k;
  }
  const mid = sources.length ? Math.atan2(-sx, -sz) : 0;
  const off = (e: Enemy): number => {
    let d = (yawTo(e.x, e.z) - mid) % 6.283;
    if (d > 3.1416) d -= 6.283;
    if (d < -3.1416) d += 6.283;
    return Math.abs(d);
  };
  const wide = enemies
    .filter(e => (e.kind === 'grunt' && off(e) > 0.6 && far(e) < 30) || (e.kind === 'hound' && far(e) < 20))
    .sort((p, q) => far(p) - far(q))[0];
  const hot = nests.some(e => e.firing) || enemies.some(e => e.lock > 0);
  if (mind.act === null || g.t > mind.act) {
    mind.act = g.t + 0.35 + (1 - skill) * 0.5;
    mind.wide = wide && roll() < 0.4 + skill * 0.6 && !enemies.some(e => e.lock > 0) ? wide : null;
  }
  const flank = mind.wide && mind.wide.hp > 0 ? mind.wide : null;
  const goBack = (): void => {
    const gx = o.x - m.x;
    const gz = o.z + mind.back - m.z;
    const l = Math.hypot(gx, gz) || 1;
    if (l > 2) head(c, gx, gz, l);
  };
  const guns = g.enemies.some(e => (e.kind === 'nest' && e.firing) || e.lock > 0);
  if (!mind.brace && (flank || (!hot && !guns))) {
    const e = flank ?? (near && near.d < 38 ? near.e : null);
    if (e) {
      c.yaw = yawTo(e.x, e.z);
      c.fire = m.guard < 0.2 && Math.abs(Math.sin((c.yaw - m.yaw) / 2)) < 0.15;
      roll();
      roll();
      c.aim = e;
    } else c.yaw = 0;
    goBack();
    return;
  }
  c.guard = true;
  c.yaw = mid;
  goBack();
  if (m.press >= 97 && roll() < 0.02 + skill * 0.05) c.fire = mind.n % 2 === 0;
}
