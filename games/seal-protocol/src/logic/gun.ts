// The rifle: its aim, its rounds and what they meet
import type { AmmoId } from '../data/ids.ts';
import { ANOMALY, FOE, FOE_TUNE, GUN, MOVE, POOL, TAINT } from '../data/tune.ts';
import { eyeOf, flat, lookDir, vec } from './geom.ts';
import { makeNoise, mindOf } from './mind.ts';
import { addClue, prove, ruleOut } from './notebook.ts';
import { ray } from './space.ts';
import { addTaint } from './state.ts';
import { bindFault, bindHit, feed } from './seal.ts';
import { shootFoe } from './foes.ts';
import type { Controls, Foe, Game, GameEvent, Prop, Vec } from './types.ts';
import { isOut } from './watch.ts';

const DRY_WAIT = 0.4; // s between two clicks of an empty gun

const ammoLeft = (g: Game, kind: AmmoId): number => g.p.reserve[kind] + (g.p.ammo === kind ? g.p.mag : 0);

// Begins to put a magazine of `kind` in; what is left of the old one goes back
export function startReload(g: Game, kind: AmmoId): boolean {
  const p = g.p;
  if (p.doing !== 'none' && p.doing !== 'heal') return false;
  if (kind === p.ammo && (p.mag >= GUN.mag || !p.reserve[kind])) return false;
  if (!ammoLeft(g, kind)) {
    g.emit({ type: 'dry' });
    return false;
  }
  p.doing = 'reload';
  p.doT = 0;
  p.doFor = kind === p.ammo ? GUN.reloadSec : GUN.swapSec;
  p.nextAmmo = kind;
  g.emit({ type: 'reload', phase: 'start', ammo: kind });
  return true;
}
export function endReload(g: Game): void {
  const p = g.p;
  p.reserve[p.ammo] += p.mag;
  p.ammo = p.nextAmmo;
  p.mag = Math.min(GUN.mag, p.reserve[p.ammo]);
  p.reserve[p.ammo] -= p.mag;
  p.doing = 'none';
  g.emit({ type: 'reload', phase: 'end', ammo: p.ammo });
}

// where a line enters an upright body, or Infinity
function meetBody(o: Vec, d: Vec, at: Vec, r: number, tall: number): number {
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-9) return Infinity;
  const ox = o.x - at.x;
  const oz = o.z - at.z;
  const b = ox * d.x + oz * d.z;
  const disc = b * b - a * (ox * ox + oz * oz - r * r);
  if (disc < 0) return Infinity;
  const t = Math.max(0, (-b - Math.sqrt(disc)) / a);
  if (t === 0 && b > 0) return Infinity;
  const y = o.y + d.y * t;
  return y >= at.y && y <= at.y + tall ? t : Infinity;
}
function meetBall(o: Vec, d: Vec, at: Vec, r: number): number {
  const ox = o.x - at.x;
  const oy = o.y - at.y;
  const oz = o.z - at.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const disc = b * b - (ox * ox + oy * oy + oz * oz - r * r);
  return disc < 0 || b > 0 ? Infinity : -b - Math.sqrt(disc);
}
function headOf(f: Foe): Vec {
  const t = FOE_TUNE[f.kind];
  // the crawler's head leads its body
  const lead = f.kind === 'crawler' ? 0.45 : 0;
  return { x: f.x - Math.sin(f.yaw) * lead, y: f.y + t.tall - t.head, z: f.z - Math.cos(f.yaw) * lead };
}
function washPool(g: Game, pool: Prop, ammo: AmmoId): void {
  if (ammo === 'ball') return;
  const all = mindOf(g).poolHits;
  const hits = all.get(pool.id) ?? {};
  all.set(pool.id, hits);
  hits[ammo] = (hits[ammo] ?? 0) + 1;
  if (hits[ammo] !== POOL.rounds) return;
  if (ammo === g.truth.bind) {
    pool.done = true;
    const clue = g.left.bind.length > 1 ? prove(g, 'bind', ammo) : null;
    g.emit({ type: 'found', prop: pool, clue });
  } else if (ruleOut(g, 'bind', ammo)) g.emit({ type: 'found', prop: pool, clue: addClue(g, 'bind', ammo, ammo) });
}

type HitKind = Extract<GameEvent, { type: 'shot' }>['hit'];
// Sends one round along `dir` and lets it work
export function sendRound(g: Game, from: Vec, dir: Vec, ammo: AmmoId): void {
  const wall = ray(g.school, from, dir, GUN.range);
  let d = wall.d;
  let foe: Foe | null = null;
  let head = false;
  let anomaly = false;
  for (const f of g.foes) {
    if (f.state === 'dead') continue;
    const t = FOE_TUNE[f.kind];
    const h = meetBall(from, dir, headOf(f), t.head);
    const b = meetBody(from, dir, f, t.r, t.tall - t.head * 1.5);
    const near = Math.min(h, b);
    if (near >= d) continue;
    d = near;
    foe = f;
    head = h < b + 0.1;
  }
  const a = g.anomaly;
  if (isOut(g)) {
    const t = meetBody(from, dir, a, ANOMALY.r, ANOMALY.tall);
    if (t < d) {
      d = t;
      foe = null;
      anomaly = true;
    }
  }
  const to = { x: from.x + dir.x * d, y: from.y + dir.y * d, z: from.z + dir.z * d };
  const pool =
    foe || anomaly || wall.what !== 'floor'
      ? undefined
      : g.props.find(p => p.kind === 'pool' && !p.done && flat(p, to) < POOL.r && Math.abs(p.y - to.y) < 0.5);
  const hit: HitKind = foe
    ? shootFoe(g, foe, ammo, head, from)
    : anomaly
      ? 'anomaly'
      : pool
        ? 'pool'
        : wall.what === 'none'
          ? 'none'
          : 'wall';
  const why = anomaly ? bindFault(g, ammo) : null;
  g.emit({ type: 'shot', ammo, from: vec(from), to, hit, ...(why && { why }) });
  if (foe?.state === 'dead') feed(g, foe.id);
  if (pool) washPool(g, pool, ammo);
  if (!anomaly) return;
  const m = mindOf(g).anomaly;
  m.slowT = ANOMALY.hitSec;
  m.hurt = (m.hurtT > 0 ? m.hurt : 0) + GUN.damage;
  m.hurtT = FOE.reelWithin;
  bindHit(g, ammo);
}

export function updateSpread(g: Game, dt: number): void {
  const p = g.p;
  const m = mindOf(g);
  const walk = Math.min(1, Math.hypot(p.vx, p.vz) / MOVE.walk);
  const still = GUN.hip + (GUN.sights - GUN.hip) * p.aim + GUN.moving * walk * (1 - p.aim * 0.67);
  // what the last rounds added runs out
  p.spread = Math.max(still, Math.min(p.spread, still + GUN.bloomMax) - GUN.bloomDecay * dt);
  // what is over from the last step counts for the next round, so that the pace does not hang on the step
  m.fireT = Math.max(-dt, m.fireT - dt);
  m.flashT = Math.max(0, m.flashT - dt);
}
export function updateTrigger(g: Game, c: Controls): void {
  const p = g.p;
  const m = mindOf(g);
  if (!c.fire || m.fireT > 1e-6 || p.doing !== 'none') return;
  if (p.mag <= 0) {
    m.fireT = DRY_WAIT;
    if (!startReload(g, p.ammo)) g.emit({ type: 'dry' });
    return;
  }
  m.fireT += GUN.every;
  m.flashT = GUN.flashSec;
  p.mag--;
  // evenly over the disc of the spread
  const r = p.spread * Math.sqrt(g.rng.next());
  const turn = g.rng.next() * Math.PI * 2;
  const dir = lookDir(p.yaw + Math.cos(turn) * r, p.pitch + Math.sin(turn) * r);
  p.spread += GUN.bloom;
  p.kick = {
    up: GUN.kickUp + (GUN.kickUpAimed - GUN.kickUp) * p.aim,
    side: (g.rng.next() - 0.5) * 2 * GUN.kickSide,
  };
  sendRound(g, eyeOf(p), dir, p.ammo);
  makeNoise(g, p, GUN.loud, 'shot');
  addTaint(g, TAINT.shot);
}
