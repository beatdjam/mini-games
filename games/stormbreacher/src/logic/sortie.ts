// A sortie: how it starts, one step of it, and how it goes on after a defeat.
import { WALLS } from '../data/field.ts';
import { MECH, SQUAD } from '../data/tune.ts';
import { stepBeach, stepCut } from './beach.ts';
import { stepBullets } from './bullets.ts';
import { emptyNight, retryChurch, setUpChurch, stepChurch } from './church.ts';
import { addMan } from './combat.ts';
import { setUpDrill, stepDrill } from './drill.ts';
import { stepFoes } from './foes.ts';
import { idleGun, stepGateGun, stepWon } from './gateGun.ts';
import { retryMarch, setUpMarch, stepMarch } from './march.ts';
import { stepMech } from './mech.ts';
import { stepMortars } from './mortar.ts';
import { stepBlowing, stepSappers } from './sappers.ts';
import { stepSquad } from './squad.ts';
import type { Controls, Emit, Game, Mech, Mission } from './types.ts';

const newMech = (): Mech => ({
  x: 0,
  y: 0,
  z: 8.4,
  yaw: 0,
  vx: 0,
  vz: 0,
  hp: MECH.hp,
  hurtT: 9,
  guard: 0,
  press: 0,
  took: 0,
  over: 0,
  broken: 0,
  dashT: 0,
  dashWait: 0,
  dashX: 0,
  dashZ: 0,
  push: 0,
  charge: null,
  fireBuffer: 0,
  fireWas: false,
  shell: false,
});
// `roster`: who comes along from the mission before; `gone`: those who fell in all of them so far
export function newSortie(
  mission: Mission,
  emit: Emit,
  roster: readonly string[] = [],
  gone: readonly string[] = [],
): Game {
  const g: Game = {
    emit,
    mission,
    phase: 'play',
    why: null,
    t: 0,
    clock: 0,
    slow: 1,
    slowT: 0,
    cut: null,
    cutSeen: false,
    zone: 0,
    zoneWas: -1,
    zoneT: 0,
    trickle: null,
    flags: {},
    kills: 0,
    lostMen: 0,
    deaths: 0,
    fallen: [],
    gone,
    mech: newMech(),
    men: [],
    wounded: [],
    enemies: [],
    bullets: [],
    zones: [],
    walls: WALLS.map((w, id) => ({
      id,
      z: w.z,
      height: w.height,
      opens: w.opens,
      gap: null,
      parts: w.parts.map(p => ({ ...p, cx: (p.x0 + p.x1) / 2, alive: true, fuse: w.opens === 'charge' ? 1 : 0 })),
    })),
    held: 30,
    mortar: { on: false, t: 3, every: 3.6 },
    gun: idleGun(),
    thrown: null,
    mark: null,
    salvo: { st: 'rest', t: 0, line: 0 },
    sappers: null,
    blowing: null,
    pick: null,
    dry: 0,
    checkpoint: { x: 0, z: 3, zone: 0, men: 0, flags: {} },
    night: emptyNight(),
    march: null,
    lesson: { n: 0, t: 0 },
    focus: null,
    objective: null,
  };
  if (mission === 'church') setUpChurch(g, roster);
  else if (mission === 'drill') setUpDrill(g, SQUAD.start);
  else if (mission !== 'beach') setUpMarch(g, mission, roster);
  else for (let i = 0; i < SQUAD.start; i++) addMan(g, ((i % 3) - 1) * 1.3, 11.4 + Math.floor(i / 3) * 1.45);
  return g;
}

// One step of the fight. `real` is the time that passed; a heavy hit slows the time inside it.
export function stepSortie(g: Game, controls: Controls, real: number): void {
  if (g.slowT > 0) {
    g.slowT -= real;
    if (g.slowT <= 0) g.slow = 1;
  }
  const dt = real * (g.slowT > 0 ? g.slow : 1);
  g.t += dt;
  if (g.phase === 'play' && !g.cut) g.clock += real;
  stepCut(g, real);
  if (g.phase === 'lost') {
    stepBullets(g, dt);
    stepSquad(g, dt);
    return;
  }
  const held = !!g.cut || g.phase !== 'play';
  const yaw = g.phase === 'won' ? 0 : g.mech.yaw;
  const c: Controls = held ? { mx: 0, mz: 0, yaw, fire: false, guard: false, dash: false, aim: null } : controls;
  if (g.mission === 'church') stepChurch(g, dt);
  else if (g.mission === 'drill') stepDrill(g, dt);
  else {
    if (g.mission === 'beach') stepBeach(g, dt);
    else stepMarch(g, g.mission, dt);
    stepSappers(g, dt);
    stepBlowing(g, dt);
  }
  stepMech(g, c, dt);
  if (!g.cut || g.phase === 'won') {
    stepBullets(g, dt);
    stepFoes(g, dt);
    stepMortars(g, dt);
  }
  stepSquad(g, dt);
  stepGateGun(g, dt);
  if (g.phase === 'won') stepWon(g, real);
}

// Back to the last line taken, with a squad of at least eight.
export function retrySortie(g: Game): void {
  const c = g.checkpoint;
  const m = g.mech;
  g.salvo = { st: 'rest', t: 0, line: 0 };
  g.enemies.length = 0;
  g.bullets.length = 0;
  g.zones.length = 0;
  Object.assign(m, {
    x: c.x,
    z: c.z,
    vx: 0,
    vz: 0,
    yaw: 0,
    hp: MECH.hp,
    hurtT: 9,
    press: Math.min(45, g.deaths * 15),
    over: 0,
    broken: 0,
    charge: null,
    dashT: 0,
    guard: 0,
    push: 0,
    shell: false,
  });
  g.phase = 'play';
  g.why = null;
  g.cut = null;
  g.slow = 1;
  g.slowT = 0;
  g.gun = idleGun();
  g.thrown = null;
  if (g.mission === 'church') retryChurch(g);
  else if (g.mission !== 'beach' && g.mission !== 'drill') retryMarch(g);
  else retryBeach(g);
  g.emit('retry', null);
}
function retryBeach(g: Game): void {
  const c = g.checkpoint;
  g.men = g.men.filter(p => !p.dead);
  while (g.men.length < Math.max(SQUAD.afterRetry, c.men)) addMan(g, 0, 0);
  g.men.forEach((p, i) => {
    p.x = c.x + ((i % 3) - 1) * 1.3;
    p.z = c.z + 4 + Math.floor(i / 3) * 1.5;
    p.hp = SQUAD.hp;
    p.task = 'follow';
  });
  g.zone = c.zone;
  g.zoneWas = -1;
  g.dry = 0;
  g.sappers = null;
  g.blowing = null;
  g.flags = { ...c.flags };
  g.mortar.on = false;
  g.mortar.t = 5;
  const w = g.walls[c.zone];
  // the hole is still there: go on from it
  if (w?.gap && w.opens === 'sappers') g.blowing = { wall: w, part: w.gap, t: 0, lit: false };
  // knocked down around the blast: the charge has to be set again
  for (const line of g.walls) {
    if (line.gap || line.opens !== 'sappers') continue;
    for (const p of line.parts) if (p.fuse >= 1) p.fuse = 0.5;
  }
}
