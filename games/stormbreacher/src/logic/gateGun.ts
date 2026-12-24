// The last beat of the beach: no charge goes through the gate, but the fortress gun's own shell does. Catch it, throw it
// back, and the gate is gone; the mech and the squad pour in.
import { GATE_Z } from '../data/field.ts';
import { GATE_GUN } from '../data/tune.ts';
import { alive, hurtEnemy, hurtMan, hurtMech, say } from './combat.ts';
import { between, roll } from './dice.ts';
import { angDiff, clamp, damp, forward, yawTo } from './math.ts';
import { moveMech } from './move.ts';
import { catchShell, shellLands, throwShell } from './shell.ts';
import { groundY } from './terrain.ts';
import type { Game } from './types.ts';
import { slowDown } from './walls.ts';

const GATE_WALL = 3;
const OPEN_SEC = 1.5; // from the blast until the mech runs in

export const idleGun = (): Game['gun'] => ({ st: 'idle', t: 0, x: 0, z: 0, fx: 0, fz: 0, left: 0 });

function track(g: Game, dt: number): void {
  g.gun.x = damp(g.gun.x, g.mech.x, 5, dt);
  g.gun.z = damp(g.gun.z, g.mech.z, 5, dt);
}
function idle(g: Game, dt: number): void {
  const { gun, mech: m } = g;
  track(g, dt);
  if (m.z >= -186 || gun.t <= 0 || (gun.t <= 6 && m.z >= -200) || g.zoneT <= 11) return;
  gun.st = 'aim';
  gun.t = 0;
  gun.x = m.x;
  gun.z = m.z;
  g.emit('gunAim', null);
  say(g, 'hq', 'gunAim', 5.4, true);
}
// it loads another
function again(g: Game): void {
  g.gun.st = 'idle';
  g.gun.t = -3;
  say(g, 'sergeant', 'gunAgain', 4);
}
function next(g: Game, st: Game['gun']['st'], event: 'holdReady'): void {
  g.gun.st = st;
  g.gun.t = 0;
  g.emit(event, null);
}
function fire(g: Game): void {
  const { gun, mech: m } = g;
  const caught = m.guard > 0.7 && Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, 0, GATE_Z))) < 0.7;
  g.emit('gunFire', { x: m.x, z: m.z });
  if (caught) {
    gun.st = 'catch';
    gun.t = 0;
    catchShell(g);
    g.zones.length = 0;
    for (const e of g.enemies) if (e.kind !== 'nest') hurtEnemy(g, e, 999, 'charge');
    g.bullets = g.bullets.filter(b => b.ours);
    g.emit('caught', null);
    slowDown(g, 0.25, 0.7);
    return;
  }
  g.emit('boom', { x: m.x, z: m.z, s: 3.4, mortar: false });
  hurtMech(g, 58, 0, GATE_Z);
  for (const p of g.men) if (Math.hypot(p.x - m.x, p.z - m.z) < 9) hurtMan(g, p, roll() < 0.5 ? 60 : 12);
  if (g.phase === 'play') again(g);
}
// its own shell takes the gate, and with it everyone who held it
function burst(g: Game): void {
  const w = g.walls[GATE_WALL];
  w.parts[0].alive = false;
  w.gap = w.parts[0];
  g.zone = GATE_WALL + 1;
  g.gun.st = 'open';
  g.gun.t = 0;
  g.phase = 'won';
  g.mech.press = 0;
  for (const e of g.enemies) e.hp = 0;
  g.bullets.length = 0;
  g.zones.length = 0;
  g.emit('gate', null);
  slowDown(g, 0.16, 1.1);
}
function runIn(g: Game): void {
  const { gun, mech: m } = g;
  const x = clamp(m.x, -4, 4);
  m.yaw = yawTo(m.x, m.z, x, GATE_Z);
  [gun.fx, gun.fz] = forward(m.yaw);
  gun.st = 'fly';
  gun.t = 0;
  gun.left = Math.hypot(m.x - x, m.z - GATE_Z) + 7;
  g.emit('finalCharge', null);
  slowDown(g, 0.1, 0.25);
}
export function stepGateGun(g: Game, dt: number): void {
  const { gun, mech: m } = g;
  if (g.zone !== GATE_WALL || g.phase !== 'play') return;
  gun.t += dt;
  if (gun.st === 'idle') idle(g, dt);
  else if (gun.st === 'aim') {
    track(g, dt);
    m.z = Math.min(m.z, -171);
    if (gun.t > GATE_GUN.aimSec) fire(g);
  } else if (gun.st === 'catch') {
    moveMech(g, 0, Math.max(0, 1 - gun.t / 2.1) * 5.4 * dt);
    m.yaw += angDiff(m.yaw, yawTo(m.x, m.z, 0, GATE_Z)) * Math.min(1, dt * 3);
    if (gun.t > 2.1) next(g, 'hold', 'holdReady');
  } else if (gun.st === 'hold') {
    if (gun.t > GATE_GUN.holdSec) throwShell(g);
    if (m.shell) return;
    if (g.thrown !== null) gun.st = 'back';
    else again(g); // thrown past the gate
  } else if (gun.st === 'back') {
    if (!shellLands(g, dt)) return;
    burst(g);
  }
}

// Runs once the sortie is won: the gate falls, the mech runs in through the smoke, and the squad follows.
export function stepWon(g: Game, dt: number): void {
  const { gun, mech: m } = g;
  if (gun.st !== 'fly') {
    gun.t += dt;
    if (gun.st === 'open' && gun.t > OPEN_SEC) runIn(g);
    if (gun.st !== 'done') return;
    m.guard = Math.max(0, m.guard - dt * 2);
    return;
  }
  const d = Math.min(gun.left, 62 * dt * (g.slowT > 0 ? g.slow : 1));
  m.x += gun.fx * d;
  m.z += gun.fz * d;
  m.y = groundY(m.x, m.z);
  m.vx = gun.fx * 9;
  m.vz = gun.fz * 9;
  m.guard = 1;
  gun.left -= d;
  if (gun.left > 0) return;
  gun.st = 'done';
  gun.t = 0;
  m.guard = 0;
  g.emit('wonStop', null);
  alive(g).forEach((p, i) => {
    p.task = 'cheer';
    p.x = clamp(((i % 4) - 1.5) * 3.6 + between(-0.6, 0.6), -7, 7);
    p.z = GATE_Z + 13 + i * 2.3;
    p.gx = clamp(m.x + (i % 2 ? 1 : -1) * between(2.8, 6), -7, 7);
    p.gz = GATE_Z - 34 - between(0, 14);
  });
}
