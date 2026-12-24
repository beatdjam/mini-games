// The mech: a wall that walks. The shield catches the enemy's fire, and throws it back when it is let go.
import { GATE_Z } from '../data/field.ts';
import { MECH, PRESSURE, RETURN } from '../data/tune.ts';
import { chargeReach, startCharge, stepCharge } from './charge.ts';
import { alive, hurtMech, shoot } from './combat.ts';
import { between } from './dice.ts';
import { lockOn } from './lock.ts';
import { angDiff, clamp, damp, forward, yawTo } from './math.ts';
import { moveMech } from './move.ts';
import { throwShell } from './shell.ts';
import type { Controls, Enemy, Game } from './types.ts';
import { clearShot, slowDown } from './walls.ts';

const FIRE_BUFFER = 0.22; // a press this long before the shield is up still counts (s)

// Lets the shield go: what it caught in this stand flies back at whoever stands in front, the more the more it took.
function throwBack(g: Game): void {
  const m = g.mech;
  if (m.broken > 0 || m.took <= RETURN.least) return;
  const k = Math.min(1, m.took / RETURN.fullAt);
  const [fx, fz] = forward(m.yaw);
  const aside = (e: Enemy): number => Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, e.x, e.z)));
  const targets = g.enemies
    .filter(e => e.hp > 0 && aside(e) < RETURN.cone && Math.hypot(e.x - m.x, e.z - m.z) < RETURN.range)
    .filter(e => clearShot(g, m.z, e.z, m.x, e.x))
    .filter(e => g.mission !== 'drill' || e.kind === 'target') // the drill's gun is one of ours
    .sort((a, b) => aside(a) - aside(b));
  const rounds = Math.round(RETURN.rounds + RETURN.roundsPerK * k);
  for (let i = 0; i < rounds; i++) {
    const side = between(-MECH.shieldHalf, MECH.shieldHalf) * 0.8;
    const up = between(1, 4);
    const x = m.x + fx * MECH.shieldOut - fz * side;
    const z = m.z + fz * MECH.shieldOut + fx * side;
    const e = targets[i % Math.max(1, targets.length)];
    const wide = m.yaw + between(-RETURN.cone, RETURN.cone) * 0.6;
    const to: [number, number, number] = e
      ? [e.x + e.vx * 0.1, e.y + e.h * 0.55 + e.lift, e.z + e.vz * 0.1]
      : [x - Math.sin(wide) * 30, m.y + 1.5, z - Math.cos(wide) * 30];
    const damage = RETURN.damage + RETURN.damagePerK * k;
    shoot(g, { ours: true, from: [x, m.y + up, z], to, speed: 110, spread: 0.6, damage, pressure: 0 });
  }
  m.push = Math.max(m.push, 2 + 5 * k);
  g.emit('returnFire', { k });
}
function stepShield(g: Game, c: Controls, dt: number): void {
  const m = g.mech;
  // (while the shell pushes it back the mech holds on by itself)
  const want = (c.guard || g.gun.st === 'catch') && m.broken <= 0 && !m.charge && g.phase === 'play';
  m.broken = Math.max(0, m.broken - dt);
  const was = m.guard > 0.5;
  m.guard = clamp(m.guard + (want ? dt * 6.5 : -dt * 5), 0, 1);
  const up = m.guard > 0.5;
  if (up && !was) {
    m.took = 0;
    g.emit('guard', { up: true });
  }
  if (!up && was) {
    g.emit('guard', { up: false });
    if (m.shell) throwShell(g);
    else throwBack(g);
  }
}
// At 100 it is worth the most, for as long as the plates last.
function stepPressure(g: Game, dt: number): void {
  const m = g.mech;
  if (m.shell) m.press = Math.min(m.press, 99); // it does not burst with a great shell on it
  if (m.press < 100) {
    m.over = 0;
    return;
  }
  m.over += dt;
  g.emit('crit', { k: m.over / PRESSURE.critSec });
  if (m.over <= PRESSURE.critSec) return;
  m.press = 0;
  m.over = 0;
  m.broken = PRESSURE.brokenSec;
  m.guard = 0;
  m.push = 16;
  slowDown(g, 0.15, 0.12);
  g.emit('shatter', null);
  hurtMech(g, PRESSURE.burstDamage, m.x, m.z - 1);
}
// The cracked gate gives way to a charge from near enough; that one is the last of the mission (logic/gateGun.ts).
function breaksGate(g: Game, c: Controls): boolean {
  const m = g.mech;
  const need = g.walls[g.zone]?.parts[0].need ?? 0;
  if (g.gun.st !== 'cracked' || m.press < need) return false;
  const near = Math.hypot(m.x, m.z - GATE_Z) < chargeReach(m.press) + 2;
  return near && Math.abs(angDiff(c.yaw, yawTo(m.x, m.z, 0, GATE_Z))) < 0.6;
}
function release(g: Game, c: Controls): void {
  const m = g.mech;
  if (m.shell) throwShell(g);
  else if (g.gun.st === 'catch') return;
  else if (breaksGate(g, c)) g.gun.st = 'release';
  else if (m.press >= PRESSURE.minCharge) {
    m.yaw = c.yaw;
    startCharge(g, ...forward(c.yaw));
  } else g.emit('deny', { need: PRESSURE.minCharge });
}
function startDash(g: Game, c: Controls): void {
  const m = g.mech;
  const tilt = Math.hypot(c.mx, c.mz);
  const l = tilt || 1;
  const mx = c.mx / l;
  const mz = tilt < 0.1 ? 1 : c.mz / l;
  const s = Math.sin(c.yaw);
  const co = Math.cos(c.yaw);
  m.dashX = mx * co - mz * s;
  m.dashZ = -mx * s - mz * co;
  m.dashT = MECH.dashSec;
  m.dashWait = MECH.dashWait;
  g.emit('dash', null);
}
function walk(g: Game, c: Controls, caught: boolean, dt: number): void {
  const m = g.mech;
  let tx = 0;
  let tz = 0;
  const tilt = Math.hypot(c.mx, c.mz);
  if (tilt > 0.05 && !caught) {
    const s = Math.sin(c.yaw);
    const co = Math.cos(c.yaw);
    const speed = (Math.min(1, tilt) / tilt) * (m.guard > 0.4 ? MECH.guardWalk : MECH.walk) * (c.mz < -0.3 ? 0.75 : 1);
    tx = (c.mx * co - c.mz * s) * speed;
    tz = (-c.mx * s - c.mz * co) * speed;
  }
  if (m.dashT > 0) {
    m.dashT -= dt;
    tx = m.dashX * MECH.dash;
    tz = m.dashZ * MECH.dash;
    m.vx = tx;
    m.vz = tz;
  }
  m.vx = damp(m.vx, tx, 9, dt);
  m.vz = damp(m.vz, tz, 9, dt);
  m.push = damp(m.push, 0, 5, dt);
  const [fx, fz] = forward(m.yaw);
  moveMech(g, (m.vx - fx * m.push) * dt, (m.vz - fz * m.push) * dt);
}

export function stepMech(g: Game, c: Controls, dt: number): void {
  const m = g.mech;
  m.hurtT += dt;
  m.dashWait -= dt;
  stepShield(g, c, dt);
  const turn = m.charge ? 0 : m.guard > 0.5 ? 3.4 : 9;
  m.yaw += clamp(angDiff(m.yaw, c.yaw), -turn * dt, turn * dt);
  const caught = g.gun.st === 'catch' || g.gun.st === 'hold';
  stepPressure(g, dt);
  if (m.charge) {
    stepCharge(g, m.charge, dt);
    return;
  }
  if (c.fire && !m.fireWas && c.guard) m.fireBuffer = FIRE_BUFFER;
  m.fireBuffer -= dt;
  if (m.fireBuffer > 0 && c.guard && m.guard > 0.6) {
    m.fireBuffer = 0;
    release(g, c);
  }
  m.fireWas = c.fire;
  if (c.dash && m.dashWait <= 0 && !caught) startDash(g, c);
  walk(g, c, caught, dt);
  lockOn(g, c);
  const near = alive(g).some(p => Math.hypot(p.x - m.x, p.z - m.z) < 12);
  if (m.hurtT > MECH.repairAfter && near && m.hp < MECH.hp) m.hp = Math.min(MECH.hp, m.hp + MECH.repair * dt);
}
