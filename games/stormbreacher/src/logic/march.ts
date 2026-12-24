// The marches: a mission told in parts (logic/marches.ts), each a place to begin again. The squad comes along by name.
import { FIRST_ROSTER, RECRUIT_NAMES } from '../data/names.ts';
import { type MarchId, ROUTES, wallIdOf } from '../data/routes.ts';
import { MARCH, NEST } from '../data/tune.ts';
import { stepCannons } from './cannon.ts';
import { addMan, alive, newId, spawnEnemy } from './combat.ts';
import { damp } from './math.ts';
import { LEGS, LORRIES } from './marches.ts';
import { groundY } from './terrain.ts';
import type { Game, March, MarchCheckpoint, Truck } from './types.ts';
import { nextWall } from './walls.ts';

export const MARCH_ZONE = 30;
const LANE_X = 3; // the lorries keep to one side, the men to the other

function muster(g: Game, men: { name: string; vet: boolean }[]): void {
  g.men = [];
  men.forEach((who, i) => {
    const m = addMan(g, g.mech.x + ((i % 3) - 1) * 1.3, g.mech.z + 4 + Math.floor(i / 3) * 1.5);
    m.name = who.name;
    m.vet = who.vet;
    m.maxHp = who.vet ? MARCH.vetHp : MARCH.recruitHp;
    m.hp = m.maxHp;
  });
}
function checkpointOf(g: Game, march: Omit<March, 'checkpoint'>): MarchCheckpoint {
  return {
    part: march.part,
    x: g.mech.x,
    z: g.mech.z,
    men: g.men.filter(m => !m.dead).map(m => ({ name: m.name, vet: m.vet })),
    trucks: march.trucks.map(t => ({ ...t })),
    walls: g.walls.map(w => ({ open: !!w.gap, alive: w.parts.map(p => p.alive) })),
    fallen: [...g.fallen],
    lost: g.lostMen,
  };
}
export function setUpMarch(g: Game, id: MarchId, roster: readonly string[]): void {
  const { startZ, walls } = ROUTES[id];
  Object.assign(g.mech, { x: 0, z: startZ, yaw: 0 });
  g.zone = MARCH_ZONE;
  g.held = 9999;
  g.walls = walls.map((w, i) => ({
    id: wallIdOf(id, i),
    z: w.z,
    height: w.height,
    opens: w.opens,
    gap: null,
    parts: w.parts.map(p => ({ ...p, cx: (p.x0 + p.x1) / 2, alive: true, fuse: w.opens === 'charge' ? 1 : 0 })),
  }));
  const vets = (roster.length ? roster : FIRST_ROSTER).slice(0, 12);
  const fresh = RECRUIT_NAMES.filter(name => !vets.includes(name)).slice(0, Math.max(0, MARCH.men - vets.length));
  muster(g, [...vets.map(name => ({ name, vet: true })), ...fresh.map(name => ({ name, vet: false }))]);
  const trucks: Truck[] = Array.from({ length: LORRIES[id] }, (_, i) => {
    const z = startZ + MARCH.truckGap * (i + 1);
    return {
      id: newId(),
      x: LANE_X,
      z,
      y: groundY(LANE_X, z),
      hp: MARCH.truckHp,
      maxHp: MARCH.truckHp,
      dead: false,
      speed: 0,
    };
  });
  const march = {
    id,
    part: 0,
    t: 0,
    flags: {},
    trickle: 5,
    quiet: MARCH.quietSec,
    gunSide: 1,
    trucks,
    cannons: [],
    thrownAt: null,
  };
  g.march = { ...march, checkpoint: checkpointOf(g, march) };
  LEGS[id][0].enter?.(g, g.march);
}

// The lorries follow the mech, stop at a line that is shut, and never go back.
function driveTrucks(g: Game, march: March, dt: number): void {
  const wall = nextWall(g);
  let ahead = g.mech.z;
  for (const t of march.trucks) {
    if (t.dead) continue;
    const stop = Math.max(ahead + MARCH.truckGap, wall ? wall.z + 9 : -Infinity);
    t.speed = damp(t.speed, t.z > stop ? MARCH.truckSpeed : 0, 2, dt);
    t.z -= t.speed * dt;
    t.y = groundY(t.x, t.z);
    ahead = t.z;
  }
}
// A line that asks for pressure must never be left with nobody to give it: a gunner mans the gun behind it.
function keepFire(g: Game, march: March, dt: number): void {
  const need = g.objective?.need ?? 0;
  const wall = nextWall(g);
  const silent = !!need && !g.enemies.some(e => e.kind === 'nest' || e.kind === 'tank');
  march.quiet = silent ? march.quiet + dt : 0;
  if (!wall || march.quiet < MARCH.quietSec) return;
  march.quiet = 0;
  spawnEnemy(g, 'nest', march.gunSide * 4.6, wall.z - 8, { offset: NEST.cycle - NEST.warm, range: 70 });
  march.gunSide *= -1;
}
function nextPart(g: Game, march: March, id: MarchId): void {
  march.part++;
  march.t = 0;
  march.flags = {};
  march.trickle = 6;
  march.quiet = MARCH.quietSec;
  march.cannons = march.cannons.filter(c => c.st === 'dead');
  g.emit('part', { n: march.part });
  const leg = LEGS[id][march.part];
  if (!leg) {
    arrive(g);
    return;
  }
  for (const m of g.men) if (!m.dead) m.hp = m.maxHp;
  march.checkpoint = checkpointOf(g, march);
  leg.enter?.(g, march);
}
function arrive(g: Game): void {
  g.phase = 'won';
  g.gun.st = 'done';
  g.gun.t = 0;
  g.mech.shell = false;
  g.mech.press = 0;
  for (const e of g.enemies) e.hp = 0;
  g.bullets.length = 0;
  g.zones.length = 0;
  // they come up on both sides of the mech
  alive(g).forEach((m, i) => {
    m.task = 'cheer';
    m.gx = g.mech.x + (i % 2 ? 1 : -1) * (2.7 + Math.floor(i / 2) * 1.25);
    m.gz = g.mech.z + (i % 3) * 0.9 - 0.4;
  });
  g.emit('arrived', null);
}
export function stepMarch(g: Game, id: MarchId, dt: number): void {
  const { march } = g;
  if (!march || g.phase !== 'play') return;
  march.t += dt;
  const leg = LEGS[id][march.part];
  g.objective = leg.step(g, march, dt);
  const ram = g.enemies.filter(e => e.kind === 'ram' && e.hp > 0).sort((a, b) => b.z - a.z)[0];
  if (ram) g.objective.alt = { key: g.mech.press >= 20 ? 'ramReady' : 'ramWait', x: ram.x, z: ram.z };
  driveTrucks(g, march, dt);
  stepCannons(g, march, dt);
  keepFire(g, march, dt);
  if (leg.done(g, march)) nextPart(g, march, id);
}
// The lines stand as they did when the part began. A charge that was already burning is half lost: it is set again.
function closeWalls(g: Game, c: MarchCheckpoint): void {
  g.walls.forEach((w, i) => {
    const was = c.walls[i];
    if (!was.open) w.gap = null;
    w.parts.forEach((p, k) => {
      p.alive = was.alive[k];
      if (p.alive && w.opens === 'sappers') p.fuse = Math.min(p.fuse, 0.5);
    });
  });
}
// A lorry lost on the way stays lost, unless it was the last. The others are patched up to half.
function patchTrucks(march: March): void {
  const none = march.trucks.every(t => t.dead);
  march.trucks = march.checkpoint.trucks.map((was, i) => {
    const now = none ? was : march.trucks[i];
    return { ...was, dead: now.dead, hp: now.dead ? 0 : Math.max(now.hp, was.maxHp * 0.5) };
  });
}
export function retryMarch(g: Game, id: MarchId): void {
  const { march } = g;
  if (!march) return;
  const c = march.checkpoint;
  Object.assign(g.mech, { x: c.x, z: c.z });
  const men = c.men.slice();
  const spare = RECRUIT_NAMES.filter(name => !men.some(m => m.name === name));
  for (let i = 0; men.length < MARCH.minMen; i++)
    men.push({ name: spare[(g.deaths * 3 + i) % spare.length], vet: false });
  muster(g, men);
  g.fallen = [...c.fallen];
  g.lostMen = c.lost;
  g.zone = MARCH_ZONE;
  g.sappers = null;
  g.blowing = null;
  closeWalls(g, c);
  patchTrucks(march);
  Object.assign(march, { part: c.part, t: 0, flags: {}, trickle: 5, quiet: 0 });
  march.cannons = [];
  LEGS[id][c.part].enter?.(g, march);
}
