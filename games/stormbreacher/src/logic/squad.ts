// The men: where each one goes, how low he keeps, and whom he shoots.
import { AREAS } from '../data/areas.ts';
import { CHURCH, SQUAD } from '../data/tune.ts';
import { alive, shoot } from './combat.ts';
import { between } from './dice.ts';
import { angDiff, clamp, damp, forward, yawTo } from './math.ts';
import { postAt, sight } from './night.ts';
import { footY } from './terrain.ts';
import type { Enemy, Game, Man, MortarZone } from './types.ts';
import { clearShot, wallStops } from './walls.ts';

interface Order {
  x: number;
  z: number;
  run: number;
}
// what holds for all of them in this step
interface Scene {
  live: Man[];
  underFire: boolean;
  see: number;
  fx: number;
  fz: number;
}
const hasGun = (m: Man): boolean =>
  m.task !== 'cheer' && m.task !== 'plant' && m.task !== 'fetch' && m.task !== 'watch';

// out of a mortar circle by the shortest way
function clearOf(z: MortarZone, m: Man): Order {
  let ax = m.x - z.x;
  let az = m.z - z.z;
  const l = Math.hypot(ax, az) || 1;
  if (l < 0.5) {
    ax = 1;
    az = 0;
  }
  return { x: z.x + (ax / l) * (z.r + 1.6), z: z.z + (az / l) * (z.r + 1.6), run: 6.2 };
}
// three abreast behind the mech
function behindMech(g: Game, m: Man, s: Scene): Order {
  const row = Math.floor(m.slot / 3);
  const col = (m.slot % 3) - 1;
  const back = 2.7 + row * 1.35;
  const side = col * 1.25 + (row % 2 ? 0.25 : -0.25);
  const x = g.mech.x - s.fx * back - s.fz * side;
  const z = g.mech.z - s.fz * back + s.fx * side;
  return { x, z, run: Math.hypot(x - m.x, z - m.z) > 22 && s.underFire ? 6.4 : 7.4 };
}
// The last few walk beside the convoy, one to a lorry, on the side the mech is not on.
function besideLorry(g: Game, m: Man, s: Scene): Order | null {
  const lorries = g.march?.trucks.filter(t => !t.dead) ?? [];
  const lorry = lorries[s.live.length - 1 - m.slot];
  if (!lorry || s.live.length <= lorries.length) return null;
  const side = m.slot % 2 ? 1 : -1;
  return { x: lorry.x + side * 2.3, z: lorry.z - 1, run: 7.4 };
}
function orderFor(g: Game, m: Man, s: Scene): Order {
  if (m.task === 'cheer' || m.task === 'watch') return { x: m.gx, z: m.gz, run: 7.8 };
  const zone = g.zones.find(z => z.t > 0.3 && Math.hypot(m.x - z.x, m.z - z.z) < z.r + 0.5);
  if (zone) return clearOf(zone, m);
  if (m.task === 'post') return { ...postAt(m.slot, s.live.length), run: 6.5 };
  if (m.task === 'fetch') {
    const order = { x: m.gx, z: m.gz, run: m.hooked ? 2.5 : 7.6 };
    if (!m.load || m.load.dead) {
      m.task = 'post';
      m.load = null;
    }
    return order;
  }
  if (m.task === 'plant' && g.sappers)
    return { x: g.sappers.part.cx + (m.spot - 1.5) * 1.25, z: g.sappers.wall.z + 2.75, run: 8 };
  if (m.task === 'assault') {
    if (g.t > m.until && (g.mech.z < m.z + 6 || g.t > m.until + 4)) m.task = 'follow';
    return { x: m.gx, z: m.gz, run: g.t < m.rushUntil ? 13 : 8.2 };
  }
  return besideLorry(g, m, s) ?? behindMech(g, m, s);
}
// a wall between him and his place: go by the hole, or wait at the foot of it
function byTheHole(g: Game, m: Man, o: Order): void {
  for (const w of g.walls) {
    const goingIn = m.z > w.z + 1.2 && o.z < w.z + 1.2;
    const goingOut = m.z < w.z - 1.2 && o.z > w.z - 1.2;
    if (!goingIn && !goingOut) continue;
    const p = w.gap;
    if (!p) o.z = m.z > w.z ? w.z + 2.4 : w.z - 2.4;
    else if (Math.abs(m.x - clamp(m.x, p.x0 + 1.4, p.x1 - 1.4)) > 0.05 && Math.abs(m.z - w.z) < 14) {
      o.x = clamp(m.x, p.x0 + 1.8, p.x1 - 1.8);
      o.z = m.z > w.z ? Math.min(m.z, w.z + 4) : Math.max(m.z, w.z - 4);
    } else o.x = clamp(o.x, p.x0 + 1.6, p.x1 - 1.6);
    return;
  }
}
interface Moved {
  toGo: number; // distance to his place before the step
  vx: number;
  vz: number;
}
function moveMan(g: Game, m: Man, o: Order, s: Scene, dt: number): Moved {
  let vx = o.x - m.x;
  let vz = o.z - m.z;
  const toGo = Math.hypot(vx, vz);
  const speed = toGo < 0.18 ? 0 : Math.min(o.run, toGo * 4.5);
  if (toGo > 0.001) {
    vx = (vx / toGo) * speed;
    vz = (vz / toGo) * speed;
  }
  for (const other of s.live) {
    if (other === m) continue;
    const ax = m.x - other.x;
    const az = m.z - other.z;
    const d = Math.hypot(ax, az);
    if (d >= 0.8 || d <= 0.01) continue;
    vx += (ax / d) * 2.2;
    vz += (az / d) * 2.2;
  }
  const wasX = m.x;
  const wasZ = m.z;
  m.x += vx * dt;
  m.z += vz * dt;
  if (g.march) m.x = clamp(m.x, -AREAS[g.mission].half, AREAS[g.mission].half);
  for (const w of g.walls) {
    if (!w.gap || Math.abs(m.z - w.z) >= 1.3) continue;
    m.x = clamp(m.x, w.gap.x0 + 1.2, w.gap.x1 - 1.2);
    if (Math.abs(vz) < 1) m.z += (o.z < w.z ? -3 : 3) * dt;
  }
  if (wallStops(g, m.x, wasZ, m.z, 1)) m.z = wasZ;
  catchUp(g, m, dt);
  m.y = footY(m.x, m.z);
  m.speed = damp(m.speed, Math.hypot(m.x - wasX, m.z - wasZ) / Math.max(dt, 1e-4), 12, dt);
  return { toGo, vx, vz };
}
// lost for this long, he turns up behind the mech
function catchUp(g: Game, m: Man, dt: number): void {
  m.farT = Math.hypot(m.x - g.mech.x, m.z - g.mech.z) > 45 ? m.farT + dt : 0;
  if (m.farT <= 9) return;
  m.farT = 0;
  m.x = g.mech.x + between(-2, 2);
  m.z = g.mech.z + 13;
  m.task = 'follow';
}
function crouchOf(g: Game, m: Man, s: Scene, toGo: number): number {
  if (m.task === 'cheer' || m.task === 'watch') return 0;
  if (m.task === 'assault') return 0.12;
  const inCover =
    (m.task === 'plant' && toGo < 1) ||
    (m.task === 'post' && toGo < 1 && g.mech.guard > 0.5) ||
    (m.task === 'follow' && g.mech.guard > 0.5 && toGo < 2.5);
  if (inCover) return 0.8;
  if (!s.underFire) return 0.25;
  return m.speed > 1 ? 0.45 : 0.95;
}
// The one the mech looks at, or else the nearest one he sees for himself.
function targetFor(g: Game, m: Man, s: Scene): Enemy | null {
  if (!hasGun(m)) return null;
  const ready = m.cd < 0.25;
  const open = g.mission === 'beach' || !!g.march; // nothing hides anyone there
  let target: Enemy | null = null;
  let near: number = SQUAD.range;
  if (ready && m.speed < 5.5)
    for (const e of g.enemies) {
      if (e.hp <= 0 || e.kind === 'nest' || e.kind === 'ram' || e.kind === 'sniper') continue;
      const d = Math.hypot(e.x - m.x, e.z - m.z);
      const seen = open || Math.hypot(e.x - g.mech.x, e.z - g.mech.z) < s.see || d < 8;
      if (d >= near || !seen || !clearShot(g, m.z, e.z, m.x, e.x)) continue;
      near = d;
      target = e;
    }
  if (!g.mark) return target;
  const { e } = g.mark;
  const seen = open || g.night.dark < 0.5 || Math.hypot(e.x - g.mech.x, e.z - g.mech.z) < s.see + 6;
  if (Math.hypot(e.x - m.x, e.z - m.z) >= SQUAD.lockRange || !seen || !clearShot(g, m.z, e.z, m.x, e.x)) return target;
  g.mark.ready++;
  return ready && m.speed < 6.5 ? e : target;
}
function fireAt(g: Game, m: Man, e: Enemy): void {
  const locked = !!g.mark && g.mark.e === e;
  m.cd = between(0.75, 1.5) * (m.vet ? 0.72 : 1) * (locked ? 0.42 : 1);
  const base = !locked ? SQUAD.damage : e.kind === 'nest' ? SQUAD.lockNestDamage : SQUAD.lockDamage;
  shoot(g, {
    ours: true,
    from: [m.x - Math.sin(m.yaw) * 0.8, m.y + (m.crouch > 0.5 ? 0.95 : 1.35), m.z - Math.cos(m.yaw) * 0.8],
    to: [e.x, e.y + 1.4 + e.lift, e.z],
    speed: 120,
    spread: locked ? 0.45 : 0.8,
    damage: base,
    pressure: 0,
  });
  g.emit('rifle', m);
}
function stepMan(g: Game, m: Man, s: Scene, dt: number): void {
  m.fear = Math.max(0, m.fear - dt);
  if (!m.fear && m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + SQUAD.mend * dt);
  m.cd -= dt;
  const order = orderFor(g, m, s);
  byTheHole(g, m, order);
  const { toGo, vx, vz } = moveMan(g, m, order, s, dt);
  m.crouch = damp(m.crouch, crouchOf(g, m, s, toGo), 8, dt);
  const target = targetFor(g, m, s);
  m.aiming = !!target || (m.aiming && m.cd > -0.3 && m.aimHold > 0);
  m.aimHold = target ? 0.6 : m.aimHold - dt;
  let want = m.speed > 0.9 ? yawTo(0, 0, vx, vz) : g.mech.yaw;
  if (target) want = yawTo(m.x, m.z, target.x, target.z);
  if (m.task === 'plant' && toGo < 1) want = 0; // faces the wall
  m.yaw += angDiff(m.yaw, want) * Math.min(1, dt * 9);
  if (target && m.cd <= 0) fireAt(g, m, target);
}
export function stepSquad(g: Game, dt: number): void {
  const mech = g.mech;
  const live = alive(g);
  live.forEach((m, i) => {
    m.slot = i;
  });
  const underFire = g.enemies.some(
    e => (e.kind === 'nest' && e.firing) || (e.kind === 'grunt' && Math.hypot(e.x - mech.x, e.z - mech.z) < 34),
  );
  const [fx, fz] = forward(mech.yaw);
  const s: Scene = { live, underFire, see: sight(g), fx, fz };
  if (g.mark) g.mark.ready = 0;
  for (const w of g.wounded) {
    if (w.dead) {
      w.deadT += dt;
      continue;
    }
    w.fear = Math.max(0, w.fear - dt);
    if (!w.fear) w.hp = Math.min(CHURCH.woundedHp, w.hp + 2 * dt);
  }
  let n = 0;
  for (const m of g.men) {
    if (m.dead) {
      m.deadT += dt;
      m.speed = 0;
      if (m.deadT >= 14) continue; // taken away
    } else stepMan(g, m, s, dt);
    g.men[n++] = m;
  }
  g.men.length = n;
}
