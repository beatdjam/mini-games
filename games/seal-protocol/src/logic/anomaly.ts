// The anomaly's comings and goings, its blow, and the binding running out. How it moves is in rules.ts.
import { ANOMALY, FOE, SEAL, TAINT, BODY } from '../data/tune.ts';
import { above, eyeOf, flat, sameFloor, vec } from './geom.ts';
import { mindOf, newWalker } from './mind.ts';
import { walkLength } from './path.ts';
import { RULES } from './rules.ts';
import { sees, spotVec } from './space.ts';
import { addTaint, hurtPlayer, levelOf } from './state.ts';
import type { Anomaly, AnomalyState, Game, GameEvent, Vec } from './types.ts';
import { walkTo } from './walker.ts';
import { watched } from './watch.ts';

type Word = Extract<GameEvent, { type: 'anomaly' }>['what'];
const ALTAR_NEAR = 20; // m: while the player keeps this near to the altar, the anomaly does not leave

export function newAnomaly(kind: Anomaly['kind']): Anomaly {
  return { kind, x: 0, y: 0, z: 0, yaw: 0, state: 'hidden', stateT: 0, bind: 0, wrath: 0, charge: 0, goal: null };
}
function setState(g: Game, state: AnomalyState, word?: Word): void {
  g.anomaly.state = state;
  g.anomaly.stateT = 0;
  if (word) g.emit({ type: 'anomaly', what: word });
}
const sealing = (g: Game): boolean => !!g.altar && flat(g.p, g.altar) < ALTAR_NEAR && sameFloor(g.p, g.altar);

function leave(g: Game, waitT: number): void {
  const m = mindOf(g).anomaly;
  m.waitT = waitT;
  g.anomaly.goal = null;
  g.anomaly.bind = 0;
  setState(g, 'gone', 'gone');
}
// a spot out of the player's sight, near enough to be met: null when there is none
function hiddenSpot(g: Game, near: number, far: number): Vec | null {
  const eye = eyeOf(g.p);
  const spots = g.rng.shuffle(g.school.spots.anomaly.map(spotVec)).filter(s => !sees(g.school, eye, above(s, 1.5)));
  let best: Vec | null = null;
  let bestMiss = Infinity;
  for (const s of spots) {
    const d = walkLength(g.school, s, g.p);
    if (d === Infinity) continue;
    const miss = Math.max(near - d, d - far, 0);
    if (miss < bestMiss) {
      best = s;
      bestMiss = miss;
    }
    if (miss === 0) break;
  }
  return best;
}
function appear(g: Game): void {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  const at = hiddenSpot(g, ANOMALY.appear[0], ANOMALY.appear[1]);
  if (!at) {
    m.waitT = 1;
    return;
  }
  Object.assign(a, at);
  a.goal = null;
  if (a.kind !== 'hikui') a.charge = 0;
  m.walker = newWalker();
  Object.assign(m, { stayT: ANOMALY.staySec, stareT: 0, slowT: 0, hurt: 0, eatT: 0, seenT: 99, stroll: null });
  setState(g, 'roam', 'appear');
}
function away(g: Game, dt: number): void {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  m.waitT -= dt;
  if (a.state === 'sign' && a.stateT > ANOMALY.signSec) setState(g, 'hidden');
  if (m.waitT > 0) return;
  if (levelOf(g.taint) > 0 || g.altar) {
    appear(g);
    return;
  }
  m.waitT = g.rng.rand(ANOMALY.signEvery[0], ANOMALY.signEvery[1]);
  const at = hiddenSpot(g, ANOMALY.signNear[0], ANOMALY.signNear[1]);
  if (!at) return;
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
  leave(g, g.rng.rand(ANOMALY.goneSec[0], ANOMALY.goneSec[1]));
}
function come(g: Game, dt: number): void {
  const a = g.anomaly;
  const m = mindOf(g).anomaly;
  m.stayT -= dt;
  m.slowT -= dt;
  m.hurtT -= dt;
  if (m.stayT <= 0 && levelOf(g.taint) < 2 && !sealing(g)) {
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
  if (a.state !== 'reel' && plan.hunts !== (a.state === 'hunt'))
    setState(g, plan.hunts ? 'hunt' : 'roam', plan.hunts ? 'hunt' : undefined);
  const slow = a.state === 'reel' ? ANOMALY.reelSpeed : m.slowT > 0 ? ANOMALY.hitSpeed : 1;
  const speed = plan.speed * slow * (1 + ANOMALY.wrathSpeed * a.wrath);
  if (plan.goal && speed > 0) walkTo(g, a, m.walker, plan.goal, speed, BODY.r, dt);
  if (!plan.touches || a.state === 'reel' || !sameFloor(a, g.p) || flat(a, g.p) > ANOMALY.reach) return;
  setState(g, 'strike', 'strike');
}
export function updateAnomaly(g: Game, dt: number): void {
  const a = g.anomaly;
  a.stateT += dt;
  if (a.state === 'sealed') return;
  if (a.state === 'bound') {
    a.bind -= SEAL.hold * dt;
    if (a.bind > 0) return;
    a.bind = 0;
    setState(g, 'hunt', 'loose');
    return;
  }
  a.bind = Math.max(0, a.bind - SEAL.slip * dt);
  if (a.state === 'hidden' || a.state === 'sign' || a.state === 'gone') away(g, dt);
  else if (a.state === 'strike') blow(g);
  else come(g, dt);
  if (mindOf(g).anomaly.hurtT <= -FOE.reelWithin) mindOf(g).anomaly.hurt = 0;
}
