// Mission 2, until dawn: nothing to take, eight wounded men to keep. Each part asks for a different way to stand.
import { CHURCH_Z, HOME } from '../data/field.ts';
import { FIRST_ROSTER, WOUNDED_NAMES } from '../data/names.ts';
import { CHURCH, type EnemyKind, MAX_ENEMIES } from '../data/tune.ts';
import { addMan, count, lose, newId, say, spawnEnemy, chat } from './combat.ts';
import { between, roll } from './dice.ts';
import { clamp, damp, yawTo } from './math.ts';
import { postAt } from './night.ts';
import { freeNames, recruits } from './roster.ts';
import { groundY } from './terrain.ts';
import type { Game, Night, Objective, Wounded } from './types.ts';
import { newWalker, stepWalker } from './walker.ts';

export const CHURCH_ZONE = 10;
const RESCUE = 2; // the part in which the four outside are brought in
const DARK = 3;
const MECH_Z = CHURCH_Z - 4.5;

export const emptyNight = (): Night => ({
  part: 0,
  t: 0,
  flags: {},
  beat: -1,
  toFetch: 0,
  fetched: 0,
  dark: 0,
  walker: null,
  ramSeen: false,
  checkpoint: { part: 0, men: [], wounded: [], fallen: [], lost: 0 },
});
function layDown(g: Game, i: number, name: string, x: number, z: number, outside: boolean): void {
  g.wounded.push({
    id: newId(),
    name,
    x,
    z,
    y: groundY(x, z),
    yaw: between(-0.4, 0.4) + (i % 2 ? 0 : 3.1),
    hp: CHURCH.woundedHp,
    dead: false,
    deadT: 0,
    fear: 0,
    outside,
    by: 0,
  });
}
function postMen(g: Game, men: { name: string; vet: boolean }[]): void {
  men.forEach((who, i) => {
    const p = postAt(i, men.length);
    const m = addMan(g, p.x, p.z, who.name);
    m.vet = who.vet;
    m.maxHp = who.vet ? CHURCH.vetHp : CHURCH.recruitHp;
    m.hp = m.maxHp;
    m.task = 'post';
  });
}
function save(g: Game): void {
  g.night.checkpoint = {
    part: g.night.part,
    men: g.men.filter(m => !m.dead).map(m => ({ name: m.name, vet: m.vet })),
    wounded: g.wounded.filter(w => !w.dead).map(w => ({ ...w })),
    fallen: [...g.fallen],
    lost: g.lostMen,
  };
}
// `roster`: the names of those who came through the beach
export function setUpChurch(g: Game, roster: readonly string[]): void {
  Object.assign(g.mech, { x: 0, z: MECH_Z, yaw: 0 });
  g.walls = [];
  g.zone = CHURCH_ZONE;
  g.held = 9999;
  g.focus = { x: 0, z: CHURCH_Z - 2 };
  const vets = (roster.length ? roster : FIRST_ROSTER).slice(0, 12);
  const fresh = recruits(g, CHURCH.men - vets.length, vets);
  postMen(g, [...vets.map(name => ({ name, vet: true })), ...fresh.map(name => ({ name, vet: false }))]);
  for (let i = 0; i < 4; i++) layDown(g, i, WOUNDED_NAMES[i], -3.6 + i * 2.4, HOME.z + (i % 2) * 1.6, false);
  const outside: [number, number][] = [
    [-13, 23],
    [-4.5, 28],
    [6, 27],
    [14.5, 22],
  ];
  outside.forEach(([x, far], i) => layDown(g, 4 + i, WOUNDED_NAMES[4 + i], x, CHURCH_Z - far, true));
  save(g);
}
export function retryChurch(g: Game): void {
  const c = g.night.checkpoint;
  Object.assign(g.mech, { x: 0, z: MECH_Z, yaw: 0, press: Math.min(45, g.deaths * 15) });
  g.fallen = [...c.fallen];
  g.lostMen = c.lost;
  const names = c.men.map(m => m.name);
  const fresh = recruits(g, CHURCH.minMen - names.length, names);
  g.men = [];
  postMen(g, [...c.men, ...fresh.map(name => ({ name, vet: false }))]);
  g.wounded = c.wounded.map(w => ({ ...w, hp: CHURCH.woundedHp, by: 0 }));
  // others are carried in, so a thin night can still be held
  const there = g.wounded.map(w => w.name);
  freeNames(g, WOUNDED_NAMES, CHURCH.minWounded - there.length, there).forEach((name, i) =>
    layDown(g, i, name, -3.6 + i * 2.4, HOME.z + 1.6 + (i % 2) * 1.6, false),
  );
  g.zone = CHURCH_ZONE;
  const { ramSeen } = g.night;
  g.night = { ...emptyNight(), part: c.part, dark: c.part === DARK ? 1 : 0, ramSeen, checkpoint: c };
}

// Attackers walk in out of the dark along an arc: angle 0 is dead ahead.
const ARC = 0.35;
function comeIn(g: Game, kind: EnemyKind, n: number, angle: number): void {
  for (let i = 0; i < n; i++) {
    if (g.enemies.length > MAX_ENEMIES) return;
    const a = angle + between(-ARC, ARC);
    const r = between(38, 44);
    const x = clamp(Math.sin(a) * r, -32, 32);
    const z = CHURCH_Z - Math.cos(a) * r;
    if (kind !== 'grunt') {
      spawnEnemy(g, kind, x, z, { t: i * 0.3 });
      continue;
    }
    const gx = Math.sin(a) * between(17, 25);
    const gz = CHURCH_Z - Math.cos(a) * between(17, 25);
    spawnEnemy(g, 'grunt', x, z, { gx, gz, flank: a, cd: between(1.5, 3), hp: CHURCH.gruntHp });
  }
  g.emit('siege', { side: Math.sign(angle) || 1, x: Math.sin(angle) * 30, z: CHURCH_Z - Math.cos(angle) * 30 });
}
function sendRam(g: Game, angle: number): void {
  const r = 40;
  spawnEnemy(g, 'ram', clamp(Math.sin(angle) * r, -32, 32), CHURCH_Z - Math.cos(angle) * r);
  g.emit('ram', null);
  if (g.night.ramSeen) return;
  g.night.ramSeen = true;
  say(g, 'sergeant', 'ram', 4.2, true);
}

function once(g: Game, key: string, when: boolean, run: () => void): void {
  if (g.night.flags[key] || !when) return;
  g.night.flags[key] = true;
  run();
}
function nextPart(g: Game): void {
  const n = g.night;
  n.part++;
  n.t = 0;
  n.flags = {};
  n.beat = -1;
  n.toFetch = 0;
  n.fetched = 0;
  for (const m of g.men) if (!m.dead) m.hp = m.maxHp;
  save(g);
}
const quiet = (g: Game): boolean => g.enemies.length < 3 && !count(g, 'ram');

function arrive(g: Game): Objective {
  const { t } = g.night;
  once(g, 'stay', t > 0.6, () => say(g, 'sergeant', 'churchStay', 3.6));
  once(g, 'dawn', t > 4.8, () => say(g, 'hq', 'churchDawn', 3.4));
  if (t > 7) nextPart(g);
  return { key: 'church', x: 0, z: CHURCH_Z - 24 };
}
function front(g: Game): Objective {
  const { t } = g.night;
  once(g, 'first', true, () => {
    comeIn(g, 'grunt', 6, 0);
    say(g, 'sergeant', 'front', 2);
  });
  once(g, 'left', t > 8, () => comeIn(g, 'grunt', 6, -0.55));
  once(g, 'ram', t > 11, () => sendRam(g, 0.12));
  once(g, 'hounds', t > 15, () => {
    comeIn(g, 'hound', 4, 0.6);
    say(g, 'sergeant', 'houndsRight', 2);
  });
  once(g, 'right', t > 20, () => comeIn(g, 'grunt', 6, 0.55));
  once(g, 'chat', t > 23, () => chat(g, 'churchChat1', 1));
  once(g, 'last', t > 27, () => {
    comeIn(g, 'hound', 4, -0.7);
    comeIn(g, 'grunt', 5, 0);
  });
  if (t > 34 && (quiet(g) || t > 46)) nextPart(g);
  return { key: 'front', x: 0, z: CHURCH_Z - 22, dawn: 0.02 + Math.min(1, t / 34) * 0.23 };
}

// one man for each: run out, take him by the collar, drag him home
function carry(g: Game): void {
  for (const w of g.wounded) {
    if (!w.outside || w.dead) continue;
    let m = g.men.find(q => q.id === w.by && !q.dead);
    if (!m) {
      const far = (q: { x: number; z: number }): number => Math.hypot(q.x - w.x, q.z - w.z);
      m = g.men.filter(q => !q.dead && q.task === 'post').sort((a, b) => far(a) - far(b))[0];
      if (!m) continue;
      w.by = m.id;
      m.task = 'fetch';
      m.load = w;
      m.hooked = false;
      g.emit('fetchGo', { man: m, wounded: w });
    }
    if (!m.hooked) {
      m.gx = w.x;
      m.gz = w.z + 0.9;
      if (Math.hypot(m.x - w.x, m.z - w.z) < 1.5) {
        m.hooked = true;
        g.emit('hook', w);
      }
      continue;
    }
    m.gx = clamp(w.x * 0.25, -4, 4);
    m.gz = HOME.z - 1;
    const d = Math.hypot(m.x - w.x, m.z - w.z);
    if (d > 1.05) {
      const k = (d - 1.05) / d;
      w.x += (m.x - w.x) * k;
      w.z += (m.z - w.z) * k;
      w.yaw = yawTo(m.x, m.z, w.x, w.z);
    }
    w.y = groundY(w.x, w.z);
    if (w.z <= HOME.z - 3.2) continue;
    w.outside = false;
    w.by = 0;
    g.night.fetched++;
    m.task = 'post';
    m.load = null;
    g.emit('home', w);
  }
}
const middle = (of: Wounded[]): { x: number; z: number } =>
  of.length
    ? { x: of.reduce((a, w) => a + w.x / of.length, 0), z: of.reduce((a, w) => a + w.z / of.length, 0) }
    : { x: 0, z: CHURCH_Z - 10 };
function rescue(g: Game, dt: number): Objective {
  const n = g.night;
  const { t } = n;
  once(g, 'outside', t > 1.5, () => {
    say(g, 'sergeant', 'outside', 4, true);
    g.emit('fetch', null);
  });
  once(g, 'ram', t > 8, () => sendRam(g, roll() < 0.5 ? -0.5 : 0.5));
  if (t > 3) carry(g);
  g.trickle = (g.trickle ?? 3) - dt;
  if (t > 5 && g.trickle < 0) {
    g.trickle = 4.8;
    const side = roll() < 0.5 ? -1 : 1;
    if (count(g, 'grunt') < 7) comeIn(g, 'grunt', 4, side * between(0.1, 0.9));
    if (roll() < 0.4) comeIn(g, 'hound', 2, -side * 0.6);
  }
  const out = g.wounded.filter(w => w.outside && !w.dead);
  if (!n.toFetch) n.toFetch = out.length;
  const home = { done: n.fetched, all: n.toFetch, left: out.length };
  if (t > 4 && !out.length) nextPart(g);
  return { key: out.some(w => w.by) ? 'rescue' : 'left', ...middle(out), home };
}
// No lamps: the shield is the only light, and it burns on what it catches.
function dark(g: Game): Objective {
  const n = g.night;
  const { t } = n;
  once(g, 'dark', t > 0.4, () => {
    g.emit('dark', null);
    say(g, 'sergeant', 'dark', 2.6, true);
  });
  once(g, 'light', t > 3.4, () => say(g, 'sergeant', 'light', 4));
  once(g, 'chat', t > 15, () => chat(g, 'churchChat2', 3));
  const beat = Math.floor((t - 3) / 5.4);
  if (t > 3 && t < 34 && n.beat !== beat) {
    n.beat = beat;
    const side = beat % 2 ? 1 : -1;
    comeIn(g, 'grunt', 6, side * between(0.2, 0.95));
    if (beat === 1 || beat === 4) sendRam(g, -side * 0.35);
    if (beat % 3 === 2) comeIn(g, 'hound', 3, -side * 0.5);
  }
  if (t > 36 && (quiet(g) || t > 48)) nextPart(g);
  return { key: 'dark', x: 0, z: CHURCH_Z - 20, dawn: 0.5 + Math.min(1, t / 36) * 0.22 };
}
function battery(g: Game, dt: number): Objective {
  const n = g.night;
  const { t } = n;
  once(g, 'walker', t > 1.5, () => {
    n.walker = newWalker();
    g.emit('walker', null);
    say(g, 'sergeant', 'walker', 3.4, true);
  });
  const w = n.walker;
  once(g, 'ram', !!w && w.hits === 1 && w.st === 'walk', () => sendRam(g, w && w.x > 0 ? -0.6 : 0.6));
  once(g, 'line', t > 6.5, () => say(g, 'hq', 'walkerLine', 4.2));
  g.trickle = (g.trickle ?? 6) - dt;
  if (w && g.trickle < 0) {
    g.trickle = 8;
    if (count(g, 'grunt') < 7) comeIn(g, 'grunt', 5, (roll() < 0.5 ? -1 : 1) * between(0.35, 0.8));
  }
  if (!w) return { key: 'rumble', x: 0, z: CHURCH_Z - 30 };
  stepWalker(g, w, dt);
  const key = g.mech.shell ? 'walkerBack' : w.st === 'aim' ? 'walkerAim' : 'walker';
  return { key, x: w.x, z: w.z, hits: w.hits };
}
const PARTS = [arrive, front, rescue, dark, battery];
export function stepChurch(g: Game, dt: number): void {
  if (g.phase !== 'play') return;
  const n = g.night;
  n.t += dt;
  n.dark = damp(n.dark, n.part === DARK ? 1 : 0, 1.6, dt);
  if (!g.wounded.some(w => !w.dead)) {
    lose(g, 'wounded');
    return;
  }
  const objective = PARTS[n.part](g, dt);
  g.objective = objective;
  const ram = g.enemies.filter(e => e.kind === 'ram' && e.hp > 0).sort((a, b) => b.z - a.z)[0];
  if (ram) objective.alt = { key: g.mech.press >= 20 ? 'ramReady' : 'ramWait', x: ram.x, z: ram.z };
}
export const isRescuing = (g: Game): boolean => g.mission === 'church' && g.night.part === RESCUE;
