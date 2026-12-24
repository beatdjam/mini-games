// Who gets hurt by what: shots, blasts, and what follows when someone falls.
import { ENEMIES, type EnemyKind, MECH, PRESSURE, SQUAD } from '../data/tune.ts';
import { between, roll } from './dice.ts';
import { forward, yawTo } from './math.ts';
import { nextOfSquad } from './roster.ts';
import { footY, groundY } from './terrain.ts';
import type { DamageSource, Drop, Enemy, Game, LostWhy, Man, Objective, Speaker, Truck, Wounded } from './types.ts';

let nextId = 1;
export const newId = (): number => nextId++;

export const alive = (g: Game): Man[] => g.men.filter(m => !m.dead);
export const everyone = (g: Game): (Man | Wounded)[] => (g.wounded.length ? [...g.men, ...g.wounded] : g.men);
export const isLying = (p: Man | Wounded): p is Wounded => 'outside' in p;
export const count = (g: Game, kind: EnemyKind): number => g.enemies.filter(e => e.kind === kind && e.hp > 0).length;

// the enemy's shield that is nearest to its goal, as the second mark
export function markRam(g: Game, o: Objective): void {
  const ram = g.enemies.filter(e => e.kind === 'ram' && e.hp > 0).sort((a, b) => b.z - a.z)[0];
  if (ram) o.alt = { key: g.mech.press >= PRESSURE.minCharge ? 'ramReady' : 'ramWait', x: ram.x, z: ram.z };
}
export function say(g: Game, who: Speaker, key: string, sec: number, now = false): void {
  g.emit('radio', { who, key, sec, now });
}

// One of the men says it, by name: those who have been there longest first, and another one at every `turn`.
export function chat(g: Game, key: string, turn: number, sec = 3.6): void {
  const men = alive(g);
  const old = men.filter(m => m.vet);
  const from = old.length ? old : men;
  if (from.length) g.emit('radio', { who: 'man', name: from[turn % from.length].name, key, sec, now: false });
}
export function addMan(g: Game, x: number, z: number, name = nextOfSquad(g)): Man {
  const m: Man = {
    id: newId(),
    name,
    slot: 0,
    x,
    z,
    y: footY(x, z),
    yaw: 0,
    hp: SQUAD.hp,
    maxHp: SQUAD.hp,
    vet: false,
    speed: 0,
    crouch: 1,
    aiming: false,
    aimHold: 0,
    task: 'follow',
    cd: between(0.5, 2),
    dead: false,
    deadT: 0,
    gx: x,
    gz: z,
    fear: 0,
    until: 0,
    rushUntil: 0,
    spot: 0,
    farT: 0,
    load: null,
    hooked: false,
  };
  g.men.push(m);
  return m;
}

export interface SpawnOptions {
  hp?: number;
  t?: number;
  cd?: number;
  gx?: number;
  gz?: number;
  hold?: number;
  flank?: number;
  siege?: number;
  drop?: Drop;
  lift?: number;
  offset?: number;
  range?: number;
  stop?: number;
}
export function spawnEnemy(g: Game, kind: EnemyKind, x: number, z: number, o: SpawnOptions = {}): Enemy {
  const def = ENEMIES[kind];
  const t = between(0, 1);
  const cd = between(0.8, 2.2);
  roll(); // keeps the sequence of draws of the recorded runs (test/integration/pins.test.ts)
  const hp = o.hp ?? def.hp;
  const e: Enemy = {
    id: newId(),
    kind,
    x,
    z,
    y: groundY(x, z),
    yaw: Math.PI,
    vx: 0,
    vz: 0,
    hp,
    maxHp: hp,
    r: def.r,
    h: def.h,
    t: o.t ?? t,
    cd: o.cd ?? cd,
    flash: 0,
    target: null,
    doom: 0,
    gx: o.gx ?? x,
    gz: o.gz ?? z,
    hold: o.hold ?? 0,
    flank: o.flank ?? 0,
    siege: o.siege ?? 0,
    shots: 0,
    levelled: false,
    drop: o.drop ?? null,
    lift: o.lift ?? 0,
    offset: o.offset ?? 0,
    range: o.range ?? 78,
    cycleWas: 0,
    warm: 0,
    firing: false,
    stop: o.stop ?? 0,
    turret: Math.PI,
    lock: 0,
    overBags: false,
    near: 99,
  };
  g.enemies.push(e);
  return e;
}

export interface Shot {
  ours: boolean;
  from: [number, number, number];
  to: [number, number, number];
  speed: number;
  spread: number;
  damage: number;
  pressure: number;
  shell?: boolean;
}
export function shoot(g: Game, s: Shot): void {
  const [x, y, z] = s.from;
  const dx = s.to[0] - x + between(-1, 1) * s.spread;
  const dy = s.to[1] - y + between(-0.5, 0.5) * s.spread;
  const dz = s.to[2] - z + between(-1, 1) * s.spread;
  const l = Math.hypot(dx, dy, dz);
  g.bullets.push({
    x,
    y,
    z,
    vx: (dx / l) * s.speed,
    vy: (dy / l) * s.speed,
    vz: (dz / l) * s.speed,
    ours: s.ours,
    damage: s.damage,
    pressure: s.pressure,
    life: s.ours ? 1.1 : 2.6,
    shell: !!s.shell,
    passed: false,
  });
}

export function lose(g: Game, why: LostWhy): void {
  if (g.phase !== 'play') return;
  g.phase = 'lost';
  g.why = why;
  g.deaths++;
  g.emit('lost', { why });
}

export function hurtMech(g: Game, amount: number, fromX: number, fromZ: number): void {
  const m = g.mech;
  if (m.charge || g.cut || g.phase !== 'play' || m.dashT > 0) return;
  const damage = g.mission === 'drill' ? 0 : amount * (1 - Math.min(MECH.mercyMax, g.deaths * MECH.mercy));
  m.hp -= damage;
  m.hurtT = 0;
  g.emit('hurt', { damage, yaw: yawTo(m.x, m.z, fromX, fromZ) });
  if (m.hp <= 0) lose(g, 'mech');
}

export function hurtMan(g: Game, p: Man | Wounded, damage: number): void {
  if (p.dead || g.cut || g.mission === 'drill') return;
  // those left outside lie low until the squad goes for them
  if (isLying(p) && p.outside && g.night.part < 2) return;
  p.hp -= damage * (!isLying(p) && p.task === 'assault' ? 0.45 : 1);
  p.fear = 1;
  if (p.hp > 0) return;
  p.dead = true;
  p.deadT = 0;
  g.lostMen++;
  g.fallen.push(p.name);
  g.emit('manDown', p);
  const left = alive(g).length;
  if (left === 6 && !isLying(p)) say(g, 'sergeant', 'halfLost', 3);
  if (left === 0) lose(g, 'squad');
}

export function hurtEnemy(g: Game, e: Enemy, amount: number, src: DamageSource): void {
  if (e.hp <= 0) return;
  let damage = amount;
  if (src !== 'charge') {
    if (e.kind === 'ram') {
      e.flash = Math.max(e.flash, 0.25);
      g.emit('ramSpat', e);
      return;
    }
    if (e.kind === 'nest') damage *= 0.32;
    if (e.kind === 'tank') {
      // armour in front
      const [fx, fz] = forward(e.yaw);
      const dx = g.mech.x - e.x;
      const dz = g.mech.z - e.z;
      if ((dx * fx + dz * fz) / Math.hypot(dx, dz) > 0.35) damage *= 0.35;
    }
  }
  e.hp -= damage;
  e.flash = 1;
  if (e.hp > 0) return;
  g.kills++;
  g.emit('kill', { e, src });
  if (e.kind === 'nest' && src !== 'charge' && !e.doom) {
    g.mech.press = Math.min(99, g.mech.press + PRESSURE.nest);
    g.emit('salvage', { n: PRESSURE.nest });
    if (!g.flags.salvage) {
      g.flags.salvage = true;
      say(g, 'hq', 'salvage', 3.4);
    }
  }
  if (e.kind === 'hound') blast(g, { x: e.x, z: e.z, r: 3.6, enemy: 26, men: 0 });
}

export function hurtTruck(g: Game, t: Truck, damage: number): void {
  if (t.dead || g.phase !== 'play') return;
  t.hp -= damage;
  if (t.hp > 0) return;
  t.dead = true;
  t.speed = 0;
  g.emit('truckLost', t);
  if (g.march?.trucks.every(o => o.dead)) lose(g, 'convoy');
}
export function blast(g: Game, b: { x: number; z: number; r: number; enemy: number; men: number }): void {
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - b.x, e.z - b.z) - e.r;
    if (d < b.r) hurtEnemy(g, e, b.enemy * (1 - (Math.max(0, d) / b.r) * 0.5), 'blast');
  }
  if (!b.men) return;
  for (const t of g.march?.trucks ?? []) if (Math.hypot(t.x - b.x, t.z - b.z) < b.r + 1.5) hurtTruck(g, t, b.men * 0.6);
  for (const m of everyone(g)) {
    const d = Math.hypot(m.x - b.x, m.z - b.z);
    if (d < b.r) hurtMan(g, m, b.men * (1 - (d / b.r) * 0.6));
  }
}
