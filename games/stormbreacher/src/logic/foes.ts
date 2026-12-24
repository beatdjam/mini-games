// The enemies, one kind at a time.
import { AREAS } from '../data/areas.ts';
import { CHURCH_Z, HOME } from '../data/field.ts';
import { MARCH, NEST, PRESSURE, SALVO, SNIPER } from '../data/tune.ts';
import { alive, blast, everyone, hurtEnemy, hurtMech, say, shoot } from './combat.ts';
import { between, roll } from './dice.ts';
import { angDiff, clamp, damp, forward, lerp, yawTo } from './math.ts';
import { groundY, onRiver } from './terrain.ts';
import type { Drop, Enemy, Game } from './types.ts';
import { byTheHole, clearShot, frontZ, wallStops } from './walls.ts';

const BARGE = { cycle: 5.4, fire: 2.6, menShare: 0.85, damage: 6 };
const GRUNT = { speed: 5.4, tooNear: 7, menShare: 0.62, salvoMenShare: 0.4 };
const HOUND_SPEED = 11.5;
const RAM = { speed: 1.9, heldSpeed: 0.2, blast: 9, men: 120 };
const TANK = { range: 62, lockSec: 1.25, reload: 3.4, keep: 27, half: 3 };

// Whom a shooter goes for. The sappers and the wounded draw fire first; then `menShare` of the shots go to the squad.
function pickTarget(g: Game, e: Enemy, menShare: number): Enemy['target'] {
  if (g.mission === 'drill') return g.mech;
  const trucks = g.march?.trucks.filter(t => !t.dead) ?? [];
  if (trucks.length && !e.siege && roll() < MARCH.truckShare) return trucks[Math.floor(roll() * trucks.length)];
  if (e.siege) {
    const team = alive(g).filter(m => m.task === 'plant');
    if (team.length && roll() < 0.62) return team[Math.floor(roll() * team.length)];
  }
  if (g.wounded.length) {
    const fetching = g.night.part === 2;
    if (roll() < (fetching ? 0.45 : 0.3)) {
      const open = g.wounded.filter(w => !w.dead && w.outside === fetching);
      if (open.length) return open[Math.floor(roll() * open.length)];
    }
  }
  const men = alive(g);
  if (!men.length || roll() >= menShare) return g.mech;
  // the nearest of three
  let best = men[0];
  let near = Infinity;
  for (let i = 0; i < 3; i++) {
    const m = men[Math.floor(roll() * men.length)];
    const d = Math.hypot(m.x - e.x, m.z - e.z);
    if (d < near) {
      near = d;
      best = m;
    }
  }
  return best;
}
const isDead = (t: Enemy['target']): boolean => !t || ('dead' in t && t.dead);
function targetOf(g: Game, e: Enemy, menShare: number): NonNullable<Enemy['target']> {
  if (isDead(e.target)) e.target = pickTarget(g, e, menShare);
  return e.target ?? g.mech;
}

function stepNest(g: Game, e: Enemy, dist: number): void {
  const m = g.mech;
  const u = (e.t + e.offset) % NEST.cycle;
  e.warm = u > NEST.cycle - NEST.warm ? (u - NEST.cycle + NEST.warm) / NEST.warm : 0;
  e.firing = u < NEST.fire && dist < e.range && clearShot(g, e.z + 3, m.z, e.x, m.x) && m.z > e.z + 4;
  if (u < e.cycleWas) e.target = pickTarget(g, e, NEST.menShare);
  const target = targetOf(g, e, NEST.menShare);
  e.cycleWas = u;
  if (!e.firing) return;
  e.yaw = yawTo(e.x, e.z, target.x, target.z);
  if (e.cd > 0) return;
  e.cd = NEST.everySec;
  const sweep = Math.sin(e.t * 3.1) * 2.3;
  shoot(g, {
    ours: false,
    from: [e.x, e.y + 3.35, e.z + 3.6],
    to: [target.x + sweep, target.y + (target === m ? 2.4 : 0.9), target.z],
    speed: 54,
    spread: 1.0,
    damage: 3.6,
    pressure: 0.62,
  });
  g.emit('nestGun', e);
}

function dropDown(g: Game, e: Enemy, drop: Drop, dt: number): void {
  drop.t -= dt;
  const u = clamp(1 - drop.t / drop.sec, 0, 1);
  e.x = lerp(drop.fromX, e.gx, u);
  e.z = lerp(drop.fromZ, e.gz, u);
  e.lift = (1 - u) * drop.height + Math.sin(u * Math.PI) * 3.4;
  if (drop.t > 0) return;
  e.lift = 0;
  e.drop = null;
  e.hold = 0.2;
  g.emit('land', e);
}
// a new place to stand: on an arc in front of the mech (or of the church), or back when the mech is too near
function choosePlace(g: Game, e: Enemy, dist: number): void {
  const a = e.flank + between(-0.3, 0.3);
  const r = between(15, 25);
  const low = frontZ(g) + 4;
  const half = g.mission === 'church' ? 33 : AREAS[g.mission].half;
  const c = g.focus ?? g.mech;
  e.gx = clamp(c.x + Math.sin(a) * r, -half + 2, half - 2);
  e.gz = clamp(c.z - Math.cos(a) * r, low, c.z + 3);
  if (dist < GRUNT.tooNear) {
    e.gx = e.x - ((g.mech.x - e.x) / dist) * 6;
    e.gz = Math.max(low, e.z - ((g.mech.z - e.z) / dist) * 6);
  }
  if (e.siege && g.sappers) {
    const reach = Math.min(23, AREAS[g.mission].half + 1);
    e.gx = clamp(g.sappers.part.cx + e.siege * between(12, 20), -reach, reach);
    e.gz = g.sappers.wall.z + between(9, 22);
  }
  e.hold = between(2.2, 4.5);
}
function walkGrunt(g: Game, e: Enemy, dist: number, dt: number): void {
  e.hold -= dt;
  const toGo = Math.hypot(e.gx - e.x, e.gz - e.z);
  if ((e.hold <= 0 && toGo < 1.2) || dist < GRUNT.tooNear) choosePlace(g, e, dist);
  const speed = toGo > 0.6 ? GRUNT.speed : 0;
  e.vx = damp(e.vx, speed ? ((e.gx - e.x) / toGo) * speed : 0, 5, dt);
  e.vz = damp(e.vz, speed ? ((e.gz - e.z) / toGo) * speed : 0, 5, dt);
  for (const o of g.enemies) {
    if (o === e || o.kind !== 'grunt') continue;
    const ax = e.x - o.x;
    const az = e.z - o.z;
    const d = Math.hypot(ax, az);
    if (d >= 1.8 || d <= 0.01) continue;
    e.vx += (ax / d) * 7 * dt * 4;
    e.vz += (az / d) * 7 * dt * 4;
  }
  const edge = AREAS[g.mission].half + AREAS[g.mission].rim;
  e.x = g.mission === 'church' ? e.x + e.vx * dt : clamp(e.x + e.vx * dt, -edge, edge);
  const nz = e.z + e.vz * dt;
  if (!wallStops(g, e.x, e.z, nz, 1.2)) e.z = nz;
}
function fireGrunt(g: Game, e: Enemy, dist: number): void {
  if (g.salvo.st === 'rest') {
    e.levelled = false;
    return;
  }
  if (g.salvo.st === 'aim') {
    if (e.levelled || dist >= SALVO.range) return;
    e.levelled = true;
    e.shots = SALVO.shots;
    e.target = pickTarget(g, e, GRUNT.salvoMenShare);
    e.cd = between(0, 0.25);
    g.emit('aimFlash', e);
    return;
  }
  const target = e.target ?? g.mech;
  if (!e.levelled || e.shots <= 0 || e.cd > 0 || g.salvo.t <= e.cd) return;
  if (!clearShot(g, e.z, target.z, e.x, target.x)) return;
  e.shots--;
  const [fx, fz] = forward(e.yaw);
  shoot(g, {
    ours: false,
    from: [e.x + fx * 1.4, e.y + 1.7, e.z + fz * 1.4],
    to: [target.x, target.y + (target === g.mech ? 2.2 : 0.9), target.z],
    speed: 38,
    spread: 0.9,
    damage: 3.6,
    pressure: 1.5,
  });
  g.emit('gruntGun', e);
  e.cd = 0.2;
}
function stepGrunt(g: Game, e: Enemy, dist: number, dt: number): void {
  if (e.drop) {
    dropDown(g, e, e.drop, dt);
    return;
  }
  walkGrunt(g, e, dist, dt);
  const target = targetOf(g, e, GRUNT.menShare);
  e.yaw += angDiff(e.yaw, yawTo(e.x, e.z, target.x, target.z)) * Math.min(1, dt * 7);
  fireGrunt(g, e, dist);
}

// A bomb on legs: it runs at the nearest, and the raised shield stops it.
function stepHound(g: Game, e: Enemy, dist: number, dt: number): void {
  const m = g.mech;
  let victim: { x: number; z: number } = m;
  let near = dist - 3;
  for (const t of g.march?.trucks ?? []) {
    const d = Math.hypot(t.x - e.x, t.z - e.z);
    if (t.dead || d >= near) continue;
    near = d;
    victim = t;
  }
  for (const p of everyone(g)) {
    if (p.dead) continue;
    const d = Math.hypot(p.x - e.x, p.z - e.z);
    if (d < near) {
      near = d;
      victim = p;
    }
  }
  const d = Math.hypot(victim.x - e.x, victim.z - e.z) || 1;
  e.yaw += angDiff(e.yaw, yawTo(e.x, e.z, victim.x, victim.z)) * Math.min(1, dt * 5);
  const [fx, fz] = forward(e.yaw);
  e.vx = damp(e.vx, fx * HOUND_SPEED, 5, dt);
  e.vz = damp(e.vz, fz * HOUND_SPEED, 5, dt);
  e.x += e.vx * dt;
  const nz = e.z + e.vz * dt;
  if (!wallStops(g, e.x, e.z, nz, 1)) e.z = nz;
  e.near = d;
  const [mx, mz] = forward(m.yaw);
  const rx = e.x - m.x;
  const rz = e.z - m.z;
  const ahead = rx * mx + rz * mz;
  const aside = Math.abs(rx * -mz + rz * mx);
  if (m.guard > 0.6 && ahead > 0 && ahead < 3.7 && aside < 3) {
    e.hp = 0;
    g.kills++;
    m.took += PRESSURE.hound;
    m.press = Math.min(100, m.press + PRESSURE.hound);
    m.push = 6;
    g.emit('block', { x: e.x, y: e.y + 1.4, z: e.z, pressure: PRESSURE.hound, shell: true, k: m.press / 100 });
    g.emit('boom', { x: e.x, z: e.z, s: 1.1, mortar: false });
  } else if (d < 1.9 || dist < 2.4) {
    e.hp = 0;
    g.emit('boom', { x: e.x, z: e.z, s: 1.3, mortar: false });
    if (dist < 4.4) hurtMech(g, 10, e.x, e.z);
    blast(g, { x: e.x, z: e.z, r: 3.8, enemy: 0, men: 48 });
  }
}

// it wants the wounded, or the lorry in front, or else the middle of the squad
function ramGoal(g: Game): [number, number] {
  if (!g.march) return [HOME.x, HOME.z - 2];
  const lead = g.march.trucks.find(t => !t.dead);
  return lead ? [lead.x, lead.z - 3] : [g.mech.x, g.mech.z + 5];
}
// Their own moving wall, with a charge behind it: rifles do nothing, the mech's shield can only hold it.
function stepRam(g: Game, e: Enemy, dist: number, dt: number): void {
  const m = g.mech;
  const c = g.focus ?? m;
  const [tx, tz] = ramGoal(g);
  const d = Math.hypot(tx - e.x, tz - e.z);
  const held = dist < 3.4 && m.guard > 0.6 && Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, e.x, e.z))) < 0.9;
  const speed = held ? RAM.heldSpeed : RAM.speed;
  if (!e.overBags && g.mission === 'church' && e.z > CHURCH_Z - 4) {
    e.overBags = true;
    g.emit('ramOver', e);
    say(g, 'sergeant', 'ramOver', 2.6, true);
  }
  e.yaw = yawTo(e.x, e.z, c.x, c.z);
  const way = { x: tx, z: tz };
  byTheHole(g, e, way);
  const toGo = Math.hypot(way.x - e.x, way.z - e.z);
  if (d > 0.8 && toGo > 0.05) {
    e.x += ((way.x - e.x) / toGo) * speed * dt;
    e.z += ((way.z - e.z) / toGo) * speed * dt;
  }
  e.vx = speed;
  if (d >= 1.2) return;
  e.hp = 0;
  g.emit('ramBlow', { x: e.x, z: e.z });
  blast(g, { x: e.x, z: e.z, r: RAM.blast, enemy: 0, men: RAM.men });
  if (dist < 7) hurtMech(g, 30, e.x, e.z);
}

function stepTank(g: Game, e: Enemy, dist: number, dt: number): void {
  const m = g.mech;
  const want = Math.max(m.z - TANK.keep, e.stop);
  e.vz = damp(e.vz, (e.z < want - 1 ? 1 : 0) * 3.4, 2, dt);
  const nz = e.z + e.vz * dt;
  if (!wallStops(g, e.x, e.z, nz, TANK.half)) e.z = nz;
  e.turret += clamp(angDiff(e.turret, yawTo(e.x, e.z, m.x, m.z)), -1.1 * dt, 1.1 * dt);
  e.yaw = Math.PI;
  if (dist >= TANK.range) return;
  if (e.cd <= 0 && e.lock <= 0) {
    e.lock = TANK.lockSec;
    g.emit('tankAim', e);
  }
  if (e.lock <= 0) return;
  e.lock -= dt;
  if (e.lock > 0) return;
  e.lock = 0;
  e.cd = TANK.reload;
  const [fx, fz] = forward(e.turret);
  shoot(g, {
    ours: false,
    from: [e.x + fx * 5, e.y + 2.35, e.z + fz * 5],
    to: [m.x, m.y + 2, m.z],
    speed: 72,
    spread: 0.4,
    damage: 20,
    pressure: 27,
    shell: true,
  });
  g.emit('tankGun', { x: e.x + fx * 5.2, z: e.z + fz * 5.2, y: e.y + 2.4 });
}

// One man in a window: a thin line on one of ours, then a single shot. The shield on the line stops it.
function stepSniper(g: Game, e: Enemy, dist: number, dt: number): void {
  const target = targetOf(g, e, 1);
  e.yaw = yawTo(e.x, e.z, target.x, target.z);
  if (dist > SNIPER.range || !clearShot(g, e.z, target.z, e.x, target.x)) {
    e.lock = 0;
    return;
  }
  if (e.lock <= 0) {
    if (e.cd > 0) return;
    e.target = pickTarget(g, e, 1);
    e.lock = SNIPER.aimSec;
    g.emit('sniperAim', e);
    return;
  }
  e.lock -= dt;
  if (e.lock > 0) return;
  e.lock = 0;
  e.cd = SNIPER.reload * between(0.8, 1.3);
  shoot(g, {
    ours: false,
    from: [e.x, e.y + e.lift + 1.4, e.z],
    to: [target.x, target.y + 1, target.z],
    speed: 95,
    spread: 0,
    damage: SNIPER.damage,
    pressure: SNIPER.pressure,
  });
  g.emit('snipe', e);
}
// A barge keeps level with the mech and rakes the bridge from the side.
function stepBarge(g: Game, e: Enemy, dist: number, dt: number): void {
  const m = g.mech;
  e.vz = damp(e.vz, clamp(m.z - 6 - e.z, -1, 1) * 5, 1, dt);
  e.z = onRiver(e.z + e.vz * dt);
  const u = (e.t + e.offset) % BARGE.cycle;
  e.warm = u > BARGE.cycle - NEST.warm ? (u - BARGE.cycle + NEST.warm) / NEST.warm : 0;
  e.firing = u < BARGE.fire && dist < 60;
  if (u < e.cycleWas) e.target = pickTarget(g, e, BARGE.menShare);
  e.cycleWas = u;
  const target = targetOf(g, e, BARGE.menShare);
  e.yaw = yawTo(e.x, e.z, target.x, target.z);
  if (!e.firing || e.cd > 0) return;
  e.cd = NEST.everySec;
  const sweep = Math.sin(e.t * 2.7) * 2;
  const [fx, fz] = forward(e.yaw);
  shoot(g, {
    ours: false,
    from: [e.x + fx * 1.5, e.y + e.lift + 2.3, e.z + fz * 1.5],
    to: [target.x, target.y + (target === m ? 2.4 : 1), target.z + sweep],
    speed: 54,
    spread: 1,
    damage: BARGE.damage,
    pressure: 0.7,
  });
  g.emit('bargeGun', e);
}

function stepSalvo(g: Game, dt: number): void {
  const m = g.mech;
  const line = g.enemies.filter(
    e => e.kind === 'grunt' && !e.drop && Math.hypot(e.x - m.x, e.z - m.z) < SALVO.range,
  ).length;
  const s = g.salvo;
  s.t += dt;
  if (s.st === 'rest' && s.t > SALVO.rest && line) {
    s.st = 'aim';
    s.t = 0;
    s.line = line;
    g.emit('salvo', { n: line });
    if (!g.flags.salvoSeen) {
      g.flags.salvoSeen = true;
      if (!g.march) say(g, 'sergeant', 'firstSalvo', 4, true); // (nobody needs telling by then)
    }
  } else if (s.st === 'aim' && s.t > SALVO.aim) {
    s.st = 'fire';
    s.t = 0;
  } else if (s.st === 'fire' && s.t > SALVO.fire) {
    s.st = 'rest';
    s.t = 0;
  }
}
const STEP: Record<Enemy['kind'], (g: Game, e: Enemy, dist: number, dt: number) => void> = {
  nest: stepNest,
  grunt: stepGrunt,
  hound: stepHound,
  ram: stepRam,
  tank: stepTank,
  target: () => {}, // it only stands there
  sniper: stepSniper,
  barge: stepBarge,
};
export function stepFoes(g: Game, dt: number): void {
  const m = g.mech;
  stepSalvo(g, dt);
  let n = 0;
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    e.t += dt;
    e.cd -= dt;
    e.flash = Math.max(0, e.flash - dt * 7);
    if (e.doom && g.t > e.doom) {
      g.emit('doomed', e);
      hurtEnemy(g, e, 9999, 'charge');
      continue;
    }
    STEP[e.kind](g, e, Math.hypot(m.x - e.x, m.z - e.z), dt);
    if (e.kind !== 'nest') {
      e.y = groundY(e.x, e.z);
      if (e.z > m.z + (e.siege || g.mission !== 'beach' ? 60 : 24)) continue; // left behind
    }
    g.enemies[n++] = e;
  }
  g.enemies.length = n;
}
