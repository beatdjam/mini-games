// The mech: a wall that walks. Shut, the shield takes the fire and the squad reloads behind it; open, they shoot.
import { MECH, PRESSURE, VOLLEY } from '../data/tune.ts';
import { startCharge, stepCharge } from './charge.ts';
import { alive, hurtMech } from './combat.ts';
import { between } from './dice.ts';
import { lockOn } from './lock.ts';
import { angDiff, clamp, damp, forward } from './math.ts';
import { moveMech } from './move.ts';
import type { Controls, Game } from './types.ts';
import { giveBack } from './walker.ts';
import { slowDown } from './walls.ts';

const FIRE_BUFFER = 0.22; // a press this long before the shield is up still counts (s)

// The squad waited behind the shield: they fire together, the harder the more it took.
function openVolley(g: Game): void {
  const m = g.mech;
  if (m.guardT <= 0.5 || m.broken > 0 || m.took <= 2) return;
  g.volleyK = Math.min(1, m.took / VOLLEY.fullAt);
  g.volley = VOLLEY.sec + VOLLEY.secPerK * g.volleyK;
  for (const p of g.men)
    if (!p.dead && p.task !== 'plant' && p.task !== 'fetch' && p.task !== 'cheer') p.cd = between(0, 0.16);
  g.emit('volley', { k: g.volleyK });
}
function stepShield(g: Game, c: Controls, dt: number): void {
  const m = g.mech;
  const want = c.guard && m.broken <= 0 && !m.charge && g.phase === 'play';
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
    openVolley(g);
  }
  g.volley = Math.max(0, g.volley - dt);
  m.guardT = up ? m.guardT + dt : 0;
}
// At 100 it is worth the most, for as long as the plates last.
function stepPressure(g: Game, caught: boolean, dt: number): void {
  const m = g.mech;
  if (m.loaded) m.over = Math.min(m.over, PRESSURE.critSec * 0.4);
  if (caught) return;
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
// Lets go of what is in the shield. Returns true when the walking battery's shell went back (nothing else this step).
function release(g: Game, c: Controls, caught: boolean): boolean {
  const m = g.mech;
  if (caught) g.gun.st = 'release';
  else if (m.loaded && giveBack(g, c.yaw)) return true;
  else if (m.press >= PRESSURE.minCharge) {
    m.yaw = c.yaw;
    startCharge(g, ...forward(c.yaw));
  } else g.emit('deny', { need: PRESSURE.minCharge });
  return false;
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
  stepPressure(g, caught, dt);
  if (m.charge) {
    stepCharge(g, m.charge, dt);
    return;
  }
  if (c.fire && !m.fireWas && c.guard) m.fireBuffer = FIRE_BUFFER;
  m.fireBuffer -= dt;
  if (m.fireBuffer > 0 && c.guard && m.guard > 0.6) {
    m.fireBuffer = 0;
    if (release(g, c, caught)) {
      m.fireWas = true;
      return;
    }
  }
  m.fireWas = c.fire;
  if (c.dash && m.dashWait <= 0 && !caught) startDash(g, c);
  walk(g, c, caught, dt);
  lockOn(g, c);
  const near = alive(g).some(p => Math.hypot(p.x - m.x, p.z - m.z) < 12);
  if (m.hurtT > MECH.repairAfter && near && m.hp < MECH.hp) m.hp = Math.min(MECH.hp, m.hp + MECH.repair * dt);
}
