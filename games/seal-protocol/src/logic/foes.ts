// The shades: the enemies that rounds can put down
import { turnToward, yawToward } from '@engine/core/index.ts';
import type { AmmoId, FoeKind } from '../data/ids.ts';
import { BODY, FOE, FOE_TUNE, GUN } from '../data/tune.ts';
import { above, earshot, eyeOf, flat, offAngle, sameFloor, vec } from './geom.ts';
import { mindOf, newWalker } from './mind.ts';
import type { FoeMind } from './mind.ts';
import { moveBody, roomAt, sees, spotVec } from './space.ts';
import { hurtPlayer } from './state.ts';
import type { Foe, FoeState, Game, Vec } from './types.ts';
import { walkTo } from './walker.ts';

const BACK = 0.5; // a stroll's share of the speed
const STROLL = 14; // m: how far off the next place to stroll to may be
const APART = 0.75; // m between two shades

function setState(f: Foe, s: FoeState): void {
  f.state = s;
  f.stateT = 0;
}
export function foeMind(g: Game, f: Foe): FoeMind {
  const all = mindOf(g).foes;
  let m = all.get(f.id);
  if (!m) {
    m = {
      walker: newWalker(),
      ...{ goal: null, sureT: 0, sees: false, lookT: 0, restT: 0, landed: false, hurt: 0, hurtT: 0 },
    };
    all.set(f.id, m);
  }
  return m;
}
export function addFoe(g: Game, kind: FoeKind, at: Vec, yaw: number): Foe {
  const m = mindOf(g);
  const hp = FOE_TUNE[kind].hp;
  const f: Foe = {
    ...{ id: m.nextFoe++, kind, x: at.x, y: at.y, z: at.z, yaw, hp, maxHp: hp, state: 'rise', stateT: 0 },
    shroud: kind === 'veil' ? 1 : 0,
  };
  g.foes.push(f);
  g.emit({ type: 'foe', what: 'rise', id: f.id, at: vec(f) });
  return f;
}
// whether something in the dark could make the player out
export function inLight(g: Game): boolean {
  const room = roomAt(g.school, g.p.x, g.p.z, g.p.y);
  return g.p.torch || mindOf(g).flashT > 0 || (room !== null && !!g.lit[room]);
}
function canSee(g: Game, f: Foe): boolean {
  const far = (inLight(g) ? FOE.sight : FOE.sightDark) * (g.p.crouch > 0.5 ? FOE.sightDown : 1);
  if (flat(f, g.p) > far) return false;
  return sees(g.school, above(f, FOE_TUNE[f.kind].tall * 0.9), eyeOf(g.p));
}

// A round of `ammo` that flies along `yaw` hits the shade; returns what it hit
export function shootFoe(g: Game, f: Foe, ammo: AmmoId, head: boolean, from: Vec): 'foe' | 'head' | 'shroud' {
  const t = FOE_TUNE[f.kind];
  const m = foeMind(g, f);
  let damage = GUN.damage * (head ? GUN.head : 1);
  const cloth = f.shroud > 0 && offAngle(f, from) < FOE.clothCone;
  if (cloth) {
    f.shroud = Math.max(0, f.shroud - (ammo === 'iron' ? FOE.tearIron : FOE.tearOther));
    damage *= FOE.clothFront;
  }
  f.hp -= damage;
  m.hurt = (m.hurtT > 0 ? m.hurt : 0) + damage;
  m.hurtT = FOE.reelWithin;
  m.goal = vec(g.p);
  m.sureT = FOE.memory;
  if (f.hp <= 0) {
    f.hp = 0;
    setState(f, 'dead');
    // it goes down with a cry, which draws yobigoe off the gun
    mindOf(g).sounds.push({ at: vec(f), loud: FOE.cry, byPlayer: false, what: 'fall' });
    g.kills++;
    g.emit({ type: 'foe', what: 'dead', id: f.id, at: vec(f) });
  } else if (m.hurt >= t.reelAt && f.state !== 'reel' && f.state !== 'rise') {
    m.hurt = 0;
    setState(f, 'reel');
    g.emit({ type: 'foe', what: 'reel', id: f.id, at: vec(f) });
  }
  return cloth ? 'shroud' : head ? 'head' : 'foe';
}

function strollGoal(g: Game, f: Foe): Vec | null {
  const near = g.school.spots.foe
    .map(s => spotVec(g.school, s))
    .filter(s => sameFloor(s, f) && flat(s, f) < STROLL && flat(s, f) > 2);
  return near.length ? g.rng.pick(near) : null;
}
function sense(g: Game, f: Foe, m: FoeMind, dt: number): void {
  m.lookT -= dt;
  if (m.lookT <= 0) {
    m.lookT = FOE.lookEvery;
    m.sees = canSee(g, f);
  }
  for (const s of mindOf(g).sounds)
    if (s.byPlayer && earshot(s.at, f) <= s.loud) {
      m.goal = vec(s.at);
      m.sureT = Math.max(m.sureT, FOE.memory);
    }
  // the chant draws them all
  if (m.sees || g.p.doing === 'chant') {
    m.goal = vec(g.p);
    m.sureT = FOE.memory;
  }
  m.sureT -= dt;
}
function walk(g: Game, f: Foe, m: FoeMind, dt: number): void {
  const t = FOE_TUNE[f.kind];
  const p = g.p;
  if (m.sees && m.restT <= 0 && sameFloor(f, p) && flat(f, p) < t.reach) {
    setState(f, 'wind');
    m.landed = false;
    g.emit({ type: 'foe', what: 'wind', id: f.id, at: vec(f) });
    return;
  }
  if (!m.goal) m.goal = strollGoal(g, f);
  if (!m.goal) return;
  // it stands off a little while its arm is tired
  const close = m.sees && flat(f, p) < t.reach * 0.6;
  const speed = close ? 0 : t.speed * (m.sureT > 0 ? 1 : BACK);
  const left = walkTo(g, f, m.walker, m.goal, speed, BODY.r, dt);
  if (m.sees) f.yaw = turnToward(f.yaw, yawToward(p.x - f.x, p.z - f.z), 6 * dt);
  if (left < 0.5 || (m.sureT <= 0 && m.walker.stuckT > 0.5)) m.goal = m.sees ? vec(p) : null;
}
function strike(g: Game, f: Foe, m: FoeMind, dt: number): void {
  const t = FOE_TUNE[f.kind];
  const p = g.p;
  moveBody(g.school, f, -Math.sin(f.yaw) * t.lunge * dt, -Math.cos(f.yaw) * t.lunge * dt, BODY.r);
  if (!m.landed && flat(f, p) < t.touch && sameFloor(f, p) && offAngle(f, p) < 1.1 && canSee(g, f)) {
    m.landed = true;
    hurtPlayer(g, f.kind, t.damage, f);
  }
  if (f.stateT < t.strike) return;
  m.restT = t.rest;
  setState(f, 'walk');
}
function updateFoe(g: Game, f: Foe, dt: number): void {
  const m = foeMind(g, f);
  const t = FOE_TUNE[f.kind];
  f.stateT += dt;
  m.restT -= dt;
  m.hurtT -= dt;
  if (f.state === 'dead') return;
  sense(g, f, m, dt);
  if (f.state === 'rise' && f.stateT >= FOE.riseSec) setState(f, 'walk');
  else if (f.state === 'reel' && f.stateT >= FOE.reelSec) setState(f, 'walk');
  else if (f.state === 'walk') walk(g, f, m, dt);
  else if (f.state === 'wind') {
    f.yaw = turnToward(f.yaw, yawToward(g.p.x - f.x, g.p.z - f.z), 3 * dt);
    if (f.stateT < t.wind) return;
    setState(f, 'strike');
    g.emit({ type: 'foe', what: 'strike', id: f.id, at: vec(f) });
  } else if (f.state === 'strike') strike(g, f, m, dt);
}
function keepApart(g: Game): void {
  for (let i = 0; i < g.foes.length; i++)
    for (let j = i + 1; j < g.foes.length; j++) {
      const a = g.foes[i];
      const b = g.foes[j];
      const d = flat(a, b);
      if (d >= APART || a.state === 'dead' || b.state === 'dead' || !sameFloor(a, b)) continue;
      const k = d < 1e-4 ? 0 : ((APART - d) / d) * 0.1;
      moveBody(g.school, a, (a.x - b.x) * k, (a.z - b.z) * k, BODY.r);
      moveBody(g.school, b, (b.x - a.x) * k, (b.z - a.z) * k, BODY.r);
    }
}
export function updateFoes(g: Game, dt: number): void {
  for (const f of g.foes) updateFoe(g, f, dt);
  keepApart(g);
  const gone = g.foes.filter(f => f.state === 'dead' && f.stateT > FOE.deadSec);
  if (!gone.length) return;
  for (const f of gone) mindOf(g).foes.delete(f.id);
  g.foes = g.foes.filter(f => !gone.includes(f));
}
