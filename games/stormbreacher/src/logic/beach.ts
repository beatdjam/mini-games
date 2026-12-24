// Mission 1, the landing: what comes in each zone, what is said, and where the objective points.
import { GATE_Z } from '../data/field.ts';
import { SQUAD } from '../data/tune.ts';
import { alive, count, say, spawnEnemy } from './combat.ts';
import { between, roll } from './dice.ts';
import { clamp, damp } from './math.ts';
import type { Game, Objective, WallPart } from './types.ts';
import { nextWall } from './walls.ts';
import { gruntWave, houndWave } from './waves.ts';

const HELD_TO = [30, -44, -98, -178, -260]; // the ground behind this z is ours, by zone
const CUT_SEC = 5.2;
const NEST_X = [-21, 0.5]; // the two machine guns on the sea wall
const NEST_Z = -77.5;
const GATE_NEST_X = 15.5; // and one on each side of the gate
const GATE_NEST_Z = GATE_Z + 6.5;

function once(g: Game, key: string, when: boolean, run: () => void): void {
  if (g.flags[key] || !when) return;
  g.flags[key] = true;
  run();
}
function seaWallNests(g: Game, range?: number): void {
  spawnEnemy(g, 'nest', NEST_X[0], NEST_Z, { offset: 0, range });
  spawnEnemy(g, 'nest', NEST_X[1], NEST_Z, { offset: 2.1, range });
}
function startMortars(g: Game, every: number): void {
  g.mortar.on = true;
  g.mortar.every = every;
}

// Nothing left to fire at the shield would leave the wire or the cracked gate shut, so someone climbs back to a gun.
function refillGuns(g: Game, dt: number): void {
  const w = nextWall(g);
  const m = g.mech;
  const cracked = g.gun.st === 'cracked';
  if (!w || (w.opens !== 'charge' && !cracked)) return;
  const need = Math.min(...w.parts.map(p => p.need));
  const firing = g.enemies.some(e => (e.kind === 'nest' && !e.doom) || e.kind === 'tank');
  g.dry = m.press >= need || firing || g.sappers || m.z > w.z + 60 ? 0 : g.dry + dt;
  if (g.dry <= 3.2) return;
  g.dry = 0;
  if (cracked) spawnEnemy(g, 'nest', m.x < 0 ? GATE_NEST_X : -GATE_NEST_X, GATE_NEST_Z, { offset: 3.2, range: 52 });
  else spawnEnemy(g, 'nest', m.x < -10 ? NEST_X[1] : NEST_X[0], NEST_Z, { offset: 3.2, range: 92 });
  once(g, 'newGunner', true, () => say(g, 'sergeant', 'newGunner', 3.2, true));
}

function wire(g: Game): Objective {
  const m = g.mech;
  once(g, 'guns', true, () => seaWallNests(g, 92));
  once(g, 'ramp', g.zoneT > 0.4, () => say(g, 'sergeant', 'ramp', 3.2));
  once(g, 'pressure', g.zoneT > 5, () => say(g, 'hq', 'pressure', 4));
  once(g, 'raise', m.hp < 82 && !g.flags.raised, () => say(g, 'sergeant', 'raise', 3, true));
  if (m.guard > 0.5) g.flags.raised = true;
  once(g, 'wireGuard', m.z < -14, () => {
    for (const x of [-9, -3, 4, 10]) spawnEnemy(g, 'grunt', x, -33, { gx: x, gz: -32, hold: 9 });
  });
  once(g, 'mortar', g.zoneT > 17, () => {
    startMortars(g, 8.5);
    say(g, 'sergeant', 'mortar', 3.2);
  });
  once(g, 'enough', m.press > 40 && m.z < -14, () => say(g, 'hq', 'enough', 3));
  return { key: 'wire', x: clamp(m.x, -20, 20), z: -38, need: 25 };
}

// The crack the mark points at: the nearer one, with some give so it does not flicker between the two.
function pickCrack(g: Game, zone: number, give: number): [near: WallPart, other: WallPart] {
  const [a, b] = g.walls[zone].parts;
  const x = g.mech.x;
  const nearer = Math.abs(a.cx - x) < Math.abs(b.cx - x) ? a : b;
  const held = g.pick && g.pick.zone === zone ? g.pick.part : null;
  if (!held || Math.abs(held.cx - x) > Math.abs(a.cx + b.cx - held.cx - x) + give) g.pick = { zone, part: nearer };
  const part = [a, b].find(p => p.fuse >= 1) ?? g.pick?.part ?? nearer;
  return [part, part === a ? b : a];
}
// while the sappers are at a wall the objective is theirs
function sapperObjective(g: Game): Objective | null {
  if (g.blowing) {
    const { part, wall, lit } = g.blowing;
    return lit ? { key: 'blast', x: part.cx, z: wall.z + 2 } : { key: 'sweep', x: part.cx, z: wall.z - 8 };
  }
  if (!g.sappers) return null;
  const { part, wall } = g.sappers;
  return { key: 'sappers', x: part.cx, z: wall.z + 2, fuse: part.fuse };
}
function trickling(g: Game, dt: number, from: number): boolean {
  if (!g.sappers && !g.blowing) g.trickle = (g.trickle ?? 3) - dt;
  return (g.trickle ?? 3) < 0 && g.zoneT > from;
}

function seaWall(g: Game, dt: number): Objective {
  once(g, 'seaWall', g.zoneT > 0.6, () => {
    gruntWave(g, 6);
    say(g, 'sergeant', 'seaWall', 3.4);
    startMortars(g, 8);
    if (!g.enemies.some(e => e.kind === 'nest')) seaWallNests(g);
  });
  once(g, 'seaHounds', g.zoneT > 9, () => {
    if (g.sappers) return;
    houndWave(g, 3, 1);
    say(g, 'sergeant', 'hounds', 3);
  });
  if (trickling(g, dt, 6)) {
    g.trickle = 9;
    if (count(g, 'grunt') < 5) {
      const aside = g.zoneT > 14 && roll() < 0.4;
      gruntWave(g, 4, { flank: aside ? (roll() < 0.5 ? 0.9 : -0.9) : 0 });
    }
    if (g.zoneT > 18) houndWave(g, 2);
  }
  const [crack, other] = pickCrack(g, 1, 6);
  return sapperObjective(g) ?? { key: 'toCrack', x: crack.cx, z: -80, alt: { key: 'crack', x: other.cx, z: -80 } };
}

const landing = { fromZ: -140, landZ: -118, height: 0.5 };
function innerWall(g: Game, dt: number): Objective {
  once(g, 'secondWave', g.zoneT > 5.4, () => {
    if (g.cutSeen) {
      gruntWave(g, 6, landing);
      return;
    }
    g.cutSeen = true;
    g.emit('cut', null);
    g.cut = { t: 0 };
    say(g, 'hq', 'secondWave', 5, true);
  });
  once(g, 'tank', g.zoneT > 11.5, () => {
    spawnEnemy(g, 'tank', 2, -158, { stop: -128, cd: 3.4 });
    say(g, 'sergeant', 'tank', 3.6, true);
  });
  once(g, 'innerHounds', g.zoneT > 20, () => {
    houndWave(g, 3, -1);
    startMortars(g, 9);
  });
  once(g, 'innerWall', g.flags.tank && !count(g, 'tank') && g.zoneT > 14, () => {
    spawnEnemy(g, 'nest', -21.5, -160.5, { offset: 0 });
    say(g, 'hq', 'innerWall', 5);
  });
  once(g, 'moreHounds', g.zoneT > 34, () => houndWave(g, 4));
  once(g, 'secondTank', g.zoneT > 75 && !count(g, 'tank'), () => {
    spawnEnemy(g, 'tank', -5, -160, { stop: -140, cd: 2 });
  });
  if (trickling(g, dt, 12)) {
    g.trickle = 8;
    if (count(g, 'grunt') < 7) {
      const z = g.mech.z;
      const landZ = Math.max(z - between(20, 28), -160);
      gruntWave(g, 5, { fromZ: z - 40, landZ, height: 0.5, flank: [0, 0, 0.95, -0.95][Math.floor(roll() * 4)] });
    }
    if (g.zoneT > 40 && roll() < 0.5) houndWave(g, 2);
  }
  const [crack, other] = pickCrack(g, 2, 8);
  const work = sapperObjective(g);
  if (work) return work;
  const tank = g.enemies.find(e => e.kind === 'tank');
  if (tank) return { key: 'tank', x: tank.x, z: tank.z, need: 50 };
  if (!g.flags.innerWall) return { key: 'stand', x: 0, z: -112 };
  const thin = crack.need < 50;
  return {
    key: thin ? 'toThin' : 'toThick',
    x: crack.cx,
    z: -163,
    alt: { key: thin ? 'thick' : 'thin', x: other.cx, z: -163 },
  };
}

function gate(g: Game, dt: number): Objective {
  once(g, 'gate', g.zoneT > 1, () => {
    for (const m of alive(g)) m.hp = SQUAD.hp;
    spawnEnemy(g, 'nest', -GATE_NEST_X, GATE_NEST_Z, { offset: 0, range: 52 });
    spawnEnemy(g, 'nest', GATE_NEST_X, GATE_NEST_Z, { offset: 2.1, range: 52 });
    gruntWave(g, 4, { fromZ: -200, landZ: -190, height: 0.5 });
    say(g, 'sergeant', 'gate', 3);
  });
  g.mortar.on = false;
  g.trickle = (g.trickle ?? 3) - dt;
  if (g.trickle < 0 && (g.gun.st === 'idle' || g.gun.st === 'cracked')) {
    g.trickle = 9;
    if (count(g, 'grunt') < 4) gruntWave(g, 3, { fromZ: -215, landZ: Math.max(g.mech.z - 22, -222), height: 0.5 });
  }
  const at = { x: 0, z: GATE_Z };
  if (g.gun.st === 'idle') return { key: 'gate', ...at };
  if (g.gun.st === 'aim') return { key: 'gateAim', ...at };
  if (g.gun.st === 'cracked') return { key: 'gateCrack', ...at, need: g.walls[g.zone].parts[0].need };
  return { key: 'gateBack', ...at };
}

// the cutscene of the second wave going down; the fight waits for it
export function stepCut(g: Game, dt: number): void {
  if (!g.cut) return;
  g.cut.t += dt;
  if (g.cut.t < CUT_SEC) return;
  g.cut = null;
  say(g, 'sergeant', 'alone', 4);
  gruntWave(g, 6, landing);
}
const ZONES = [wire, seaWall, innerWall, gate];
export function stepBeach(g: Game, dt: number): void {
  g.zoneT += dt;
  if (g.zone !== g.zoneWas) {
    g.zoneWas = g.zone;
    g.zoneT = 0;
    g.trickle = 3;
  }
  g.held = damp(g.held, HELD_TO[g.zone], 1.2, dt);
  if (g.phase !== 'play') return;
  if (!g.cut && g.zoneT > 4) refillGuns(g, dt);
  const zone = ZONES[g.zone];
  if (zone) g.objective = zone(g, dt);
}
