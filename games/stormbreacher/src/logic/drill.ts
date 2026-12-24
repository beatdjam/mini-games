// The drill, the night before the landing: one thing at a time, each done by hand before the next begins. Nothing here
// hurts, so a mistake only costs another try.
import { DRILL } from '../data/field.ts';
import { DRILL_TUNE } from '../data/tune.ts';
import { addMan, count, say, spawnEnemy } from './combat.ts';
import { angDiff, yawTo } from './math.ts';
import { catchShell, shellLands, throwShell } from './shell.ts';
import type { Game, Objective } from './types.ts';

export const DRILL_ZONE = 20;

export function setUpDrill(g: Game, men: number): void {
  Object.assign(g.mech, { x: 0, z: DRILL.mechZ, yaw: 0 });
  g.zone = DRILL_ZONE;
  g.held = 9999;
  g.focus = { x: 0, z: DRILL.mechZ };
  const { wallZ, need } = DRILL;
  const part = { x0: -5, x1: 5, cx: 0, need, alive: true, fuse: 1 };
  g.walls = [{ id: DRILL.wallId, z: wallZ, height: 5, opens: 'charge', gap: null, parts: [part] }];
  // the squad looks on from behind
  for (let i = 0; i < men; i++) {
    const m = addMan(g, ((i % 6) - 2.5) * 1.7, DRILL.mechZ + 5.5 + Math.floor(i / 6) * 1.5);
    m.task = 'watch';
  }
}
function next(g: Game): void {
  g.lesson.n++;
  g.lesson.t = 0;
  g.emit('lesson', { n: g.lesson.n });
}
// true in the first step of a lesson
const begins = (g: Game, dt: number): boolean => g.lesson.t <= dt;

function greet(g: Game, dt: number): Objective {
  if (begins(g, dt)) say(g, 'sergeant', 'drillGreet', 4.4);
  if (g.lesson.t > 5) next(g);
  return { key: 'drillWait', x: 0, z: DRILL.wallZ };
}
function take(g: Game, dt: number): Objective {
  if (begins(g, dt)) {
    spawnEnemy(g, 'nest', DRILL.nestX, DRILL.nestZ, { offset: 3, range: 99, hp: 1e6 });
    say(g, 'sergeant', 'drillTake', 4, true);
  }
  if (g.mech.press >= DRILL_TUNE.take) next(g);
  return { key: 'drillTake', x: DRILL.nestX, z: DRILL.nestZ, need: DRILL_TUNE.take };
}
function throwing(g: Game, dt: number): Objective {
  if (begins(g, dt)) {
    for (const [x, z] of DRILL.targets) spawnEnemy(g, 'target', x, z);
    say(g, 'sergeant', 'drillThrow', 4.4, true);
  }
  const left = count(g, 'target');
  if (!left) next(g);
  return { key: 'drillThrow', x: 0, z: DRILL.targets[0][1], targets: left };
}
function charge(g: Game, dt: number): Objective {
  if (begins(g, dt)) say(g, 'sergeant', 'drillCharge', 4.4, true);
  if (g.walls[0].gap) {
    g.enemies = [];
    next(g);
  }
  return { key: 'drillCharge', x: 0, z: DRILL.wallZ, need: DRILL.need };
}
// An old field gun fires one great shell after another until one comes back to it.
function shell(g: Game, dt: number): Objective {
  const { gun, mech: m } = g;
  if (begins(g, dt)) {
    gun.st = 'idle';
    gun.t = 0;
    say(g, 'sergeant', 'drillShell', 4.6, true);
  }
  gun.t += dt;
  const at = { x: 0, z: DRILL.cannonZ };
  if (gun.st === 'idle' && gun.t > DRILL_TUNE.reload && m.z < DRILL.wallZ - 2) {
    gun.st = 'aim';
    gun.t = 0;
    g.emit('gunAim', null);
  } else if (gun.st === 'aim' && gun.t > DRILL_TUNE.aim) {
    const face = Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, at.x, at.z)));
    g.emit('gunFire', { x: m.x, z: m.z });
    gun.t = 0;
    gun.st = 'idle';
    m.push = 16;
    if (m.guard > 0.7 && face < 0.75) {
      catchShell(g);
      gun.st = 'hold';
      g.emit('caught', null);
    } else {
      g.emit('boom', { x: m.x, z: m.z, s: 1.6, mortar: false });
      say(g, 'sergeant', 'drillMissed', 3.4, true);
    }
  } else if (gun.st === 'hold') {
    if (gun.t > DRILL_TUNE.hold) throwShell(g);
    if (!m.shell) {
      gun.st = g.thrown === null ? 'idle' : 'back';
      gun.t = 0;
    }
  } else if (gun.st === 'back' && shellLands(g, dt)) {
    gun.st = 'cracked';
    g.emit('drillHit', null);
    next(g);
  }
  if (m.shell) return { key: 'drillBack', ...at };
  if (m.z >= DRILL.wallZ - 2) return { key: 'drillThrough', x: 0, z: DRILL.wallZ - 6 };
  return { key: 'drillShell', ...at };
}
function end(g: Game, dt: number): Objective {
  if (begins(g, dt)) say(g, 'sergeant', 'drillEnd', 4.4, true);
  if (g.lesson.t > 5) {
    g.phase = 'won';
    g.gun.st = 'done';
    g.gun.t = 0;
    g.bullets.length = 0;
  }
  return { key: 'drillWait', x: 0, z: DRILL.cannonZ };
}
const LESSONS = [greet, take, throwing, charge, shell, end];
export function stepDrill(g: Game, dt: number): void {
  if (g.phase !== 'play') return;
  g.lesson.t += dt;
  g.objective = LESSONS[g.lesson.n](g, dt);
}
