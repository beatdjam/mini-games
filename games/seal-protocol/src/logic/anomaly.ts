// The anomaly's comings and goings, its blow, and the binding running out. How it moves is in rules.ts.
import { ANOMALY, BLOW_LESSON, BODY, FOE, GRACE, MIKAERI, SEAL, SHOW, TAINT } from '../data/tune.ts';
import { above, eyeOf, flat, lookDir, offAngle, sameFloor, vec } from './geom.ts';
import { mindOf, newWalker } from './mind.ts';
import { canStand, walkLengths } from './path.ts';
import { RULES } from './rules.ts';
import { isSealing, sealTune, snuff } from './seal.ts';
import { floorAt, moveBody, ray, sees, spotVec } from './space.ts';
import { addTaint, hurtPlayer, levelOf } from './state.ts';
import { turnToward, yawToward } from '@engine/core/index.ts';
import type { Anomaly, AnomalyState, Game, GameEvent, Vec } from './types.ts';
import { walkTo } from './walker.ts';
import { isOut, watched } from './watch.ts';

type Word = Extract<GameEvent, { type: 'anomaly' }>['what'];

export function newAnomaly(kind: Anomaly['kind']): Anomaly {
  return {
    kind,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    state: 'hidden',
    stateT: 0,
    bind: 0,
    wrath: 0,
    charge: 0,
    open: 0,
    goal: null,
  };
}
function setState(g: Game, state: AnomalyState, word?: Word): void {
  g.anomaly.state = state;
  g.anomaly.stateT = 0;
  if (word) g.emit({ type: 'anomaly', what: word });
}
function setOpen(g: Game, open: boolean): void {
  const a = g.anomaly;
  if (open === a.open > 0) return;
  a.open = open ? 1 : 0;
  g.emit({ type: 'anomaly', what: open ? 'open' : 'shut' });
}
function leave(g: Game, waitT: number): void {
  const m = mindOf(g).anomaly;
  m.waitT = waitT;
  g.anomaly.goal = null;
  // what was bound goes on slipping away while it is gone
  setState(g, 'gone', 'gone');
}
// a spot out of the player's sight, near enough to be met: null when there is none
function hiddenSpot(g: Game, near: number, far: number): Vec | null {
  const eye = eyeOf(g.p);
  const spots = g.rng
    .shuffle(g.school.spots.anomaly.map(s => spotVec(g.school, s)))
    .filter(s => !sees(g.school, eye, above(s, 1.5)));
  const misses = walkLengths(g.school, g.p, spots).map(d => Math.max(near - d, d - far, 0));
  const best = Math.min(...misses);
  return best < Infinity ? spots[misses.indexOf(best)] : null;
}
function appear(g: Game): void {
  const m = mindOf(g).anomaly;
  const at = hiddenSpot(g, ANOMALY.appear[0], ANOMALY.appear[1]);
  if (!at) {
    m.waitT = 1;
    return;
  }
  comeIn(g, at, ANOMALY.staySec);
}
function comeIn(g: Game, at: Vec, stayT: number): void {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  Object.assign(a, at);
  a.goal = null;
  if (a.kind !== 'hikui') a.charge = 0;
  m.walker = newWalker();
  Object.assign(m, {
    stayT,
    stareT: 0,
    slowT: 0,
    hurt: 0,
    eatT: 0,
    seenT: 99,
    stroll: null,
    openT: 0,
    creepT: 0,
    dazeT: 0,
  });
  setState(g, 'roam', 'appear');
}
// A place in the player's view for the first sight. One of the spots at first; later whatever lies ahead.
function openSpot(g: Game): Vec | null {
  const eye = eyeOf(g.p);
  const inView = (s: Vec): boolean =>
    flat(s, g.p) >= SHOW.far[0] && flat(s, g.p) <= SHOW.far[1] && sees(g.school, eye, above(s, 1.5));
  const spots = g.school.spots.anomaly
    .map(s => spotVec(g.school, s))
    .filter(s => sameFloor(s, g.p) && offAngle(g.p, s) < SHOW.cone && inView(s));
  if (spots.length) return g.rng.pick(spots);
  if (mindOf(g).anomaly.dueT < SHOW.after + SHOW.late) return null;
  let best: Vec | null = null;
  for (let off = -MIKAERI.cone; off <= MIKAERI.cone; off += MIKAERI.cone / 6) {
    const dir = lookDir(g.p.yaw + off, 0);
    const d = Math.min(SHOW.far[1], ray(g.school, eye, dir, SHOW.far[1], true).d - 0.7);
    if (d <= SHOW.least + 1 || (best && d <= flat(best, g.p))) continue;
    const at = { x: g.p.x + dir.x * d, y: g.p.y, z: g.p.z + dir.z * d };
    at.y = floorAt(g.school, at.x, at.z, g.p.y);
    if (sameFloor(at, g.p) && canStand(g.school, at)) best = at;
  }
  return best;
}
// whether its first sight begins now
function shows(g: Game, dt: number): boolean {
  const m = mindOf(g).anomaly;
  if (m.show !== 'wait' || !(g.clues.length || g.altar)) return false;
  m.dueT += dt;
  if (m.dueT < SHOW.after) return false;
  m.showT -= dt;
  if (m.showT > 0) return false;
  m.showT = SHOW.every;
  // in a small room there is no far place in view: it comes from outside, and may go unseen a few times
  const walled = m.dueT > SHOW.after + SHOW.late + SHOW.walled;
  const at = openSpot(g) ?? (walled ? hiddenSpot(g, ANOMALY.appear[0], ANOMALY.appear[1]) : null);
  if (!at) return false;
  m.show = 'on';
  m.showT = 0;
  comeIn(g, at, SHOW.sec);
  return true;
}
// It goes again before it can touch the player. Not seen, it will come once more.
function endShow(g: Game): boolean {
  const m = mindOf(g).anomaly;
  if (m.stayT > 0 && flat(g.anomaly, g.p) > SHOW.least) return false;
  if (m.showT < SHOW.seen) m.tries++;
  m.show = m.showT >= SHOW.seen || m.tries >= SHOW.tries ? 'done' : 'wait';
  m.showT = SHOW.every;
  leave(g, g.altar ? ANOMALY.altarRest : g.rng.rand(ANOMALY.signEvery[0], ANOMALY.signEvery[1]));
  return true;
}
// Whether it may come near by now. Not before the player has seen it from afar, and had the time to find something.
function mayVisit(g: Game): boolean {
  if (mindOf(g).anomaly.show !== 'done') return false;
  if (g.altar) return true;
  return levelOf(g.taint) > 0 && g.t >= GRACE.sec && g.clues.length >= GRACE.clues;
}
function away(g: Game, dt: number): void {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  // a wrong protocol sent it away in the middle of its first sight: it has been met
  if (m.show === 'on') m.show = 'done';
  if (shows(g, dt)) return;
  m.waitT -= dt;
  if (a.state === 'sign' && a.stateT > ANOMALY.signSec) setState(g, 'hidden');
  if (m.waitT > 0) return;
  if (mayVisit(g)) {
    appear(g);
    return;
  }
  m.waitT = g.rng.rand(ANOMALY.signEvery[0], ANOMALY.signEvery[1]);
  const at = hiddenSpot(g, ANOMALY.signNear[0], ANOMALY.signNear[1]);
  if (!at || !g.clues.length) return;
  Object.assign(a, at);
  setState(g, 'sign', 'sign');
}
function blow(g: Game): void {
  const a = g.anomaly;
  const p = g.p;
  // caught by the eye in the middle of its blow, it stands still again
  if (a.kind === 'mikaeri' && watched(g)) {
    setState(g, 'hunt');
    return;
  }
  if (a.stateT < ANOMALY.windSec) return;
  const d = flat(a, p);
  if (d > ANOMALY.blowReach || !sameFloor(a, p) || !sees(g.school, above(a, 1.4), eyeOf(p))) {
    setState(g, 'hunt');
    return;
  }
  const mind = mindOf(g);
  const k = d > 0.01 ? ANOMALY.push / d : 0;
  mind.pushX = (p.x - a.x) * k;
  mind.pushZ = (p.z - a.z) * k;
  hurtPlayer(g, 'anomaly', ANOMALY.damage, a);
  addTaint(g, TAINT.blow);
  if (a.kind === 'hikui' && p.torch) {
    p.torch = false;
    g.emit({ type: 'eaten', at: vec(p), room: null });
    g.emit({ type: 'torch', on: false });
  }
  if (!isSealing(g)) {
    leave(g, g.rng.rand(ANOMALY.goneSec[0], ANOMALY.goneSec[1]));
    return;
  }
  const m = mind.anomaly;
  const { dazeSec, rest } = BLOW_LESSON[mind.lesson];
  m.dazeT = dazeSec;
  m.restT = rest;
  m.before = 'roam';
  a.bind *= ANOMALY.blowKeeps;
  a.goal = null;
  if (a.kind === 'yobigoe') a.charge = 0;
  setState(g, 'reel', 'reel');
}
// Turned away and backing off after its own blow, no farther than just outside the field
function daze(g: Game, dt: number): void {
  const a = g.anomaly;
  setOpen(g, false);
  if (a.kind === 'mikaeri' && watched(g)) return;
  const d = Math.max(0.01, flat(a, g.p));
  const x = (a.x - g.p.x) / d;
  const z = (a.z - g.p.z) / d;
  a.yaw = turnToward(a.yaw, yawToward(x, z), 5 * dt);
  const step = ANOMALY.dazeSpeed * dt;
  const next = { x: a.x + x * step, y: a.y, z: a.z + z * step };
  if (g.altar && flat(next, g.altar) > SEAL.field + ANOMALY.dazeBack) return;
  moveBody(g.school, a, x * step, z * step, BODY.r);
}
function come(g: Game, dt: number): void {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  m.stayT -= dt;
  m.slowT -= dt;
  m.hurtT -= dt;
  m.restT -= dt;
  if (m.dazeT > 0) {
    m.dazeT -= dt;
    daze(g, dt);
    if (m.dazeT <= 0) setState(g, m.before);
    return;
  }
  if (m.show === 'on') {
    if (watched(g)) m.showT += dt;
    if (endShow(g)) return;
  }
  if (m.stayT <= 0 && levelOf(g.taint) < 2 && !isSealing(g)) {
    leave(g, g.rng.rand(ANOMALY.restSec[0], ANOMALY.restSec[1]));
    return;
  }
  if (m.hurt >= ANOMALY.reelAt && m.hurtT > 0 && a.state !== 'reel') {
    m.hurt = 0;
    m.before = a.state === 'hunt' ? 'hunt' : 'roam';
    setState(g, 'reel', 'reel');
  }
  if (a.state === 'reel' && a.stateT > ANOMALY.reelSec) setState(g, m.before);
  const plan = RULES[a.kind](g, dt);
  setOpen(g, plan.open);
  if (a.state !== 'reel' && plan.hunts !== (a.state === 'hunt'))
    setState(g, plan.hunts ? 'hunt' : 'roam', plan.hunts ? 'hunt' : undefined);
  const slow = a.state === 'reel' ? ANOMALY.reelSpeed : m.slowT > 0 ? ANOMALY.hitSpeed : 1;
  const speed = plan.speed * slow * (1 + ANOMALY.wrathSpeed * a.wrath);
  if (plan.goal && speed > 0) walkTo(g, a, m.walker, plan.goal, speed, BODY.r, dt);
  if (
    m.show === 'on' ||
    !plan.touches ||
    m.restT > 0 ||
    a.state === 'reel' ||
    !sameFloor(a, g.p) ||
    flat(a, g.p) > ANOMALY.reach
  )
    return;
  setState(g, 'strike', 'strike');
}
export function updateAnomaly(g: Game, dt: number): void {
  const a = g.anomaly;
  a.stateT += dt;
  if (!isOut(g) || a.state === 'bound' || a.state === 'strike') setOpen(g, false);
  if (a.state === 'sealed') return;
  if (a.state === 'bound') {
    a.bind -= sealTune(g).hold * dt;
    if (a.bind > 0) return;
    a.bind = 0;
    setState(g, 'hunt', 'loose');
    snuff(g);
    return;
  }
  if (mindOf(g).anomaly.dazeT <= 0) a.bind = Math.max(0, a.bind - SEAL.slip * dt);
  if (a.state === 'hidden' || a.state === 'sign' || a.state === 'gone') away(g, dt);
  else if (a.state === 'strike') blow(g);
  else come(g, dt);
  if (mindOf(g).anomaly.hurtT <= -FOE.reelWithin) mindOf(g).anomaly.hurt = 0;
}
