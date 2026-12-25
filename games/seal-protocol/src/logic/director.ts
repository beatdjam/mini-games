// How crowded the school is: the taint creeping up, and the shades that rise with it
import type { FoeKind } from '../data/ids.ts';
import { FOES } from '../data/ids.ts';
import { DIRECTOR, FOE, LEAVE, TAINT } from '../data/tune.ts';
import { addFoe, foeMind } from './foes.ts';
import { above, eyeOf, flat, vec } from './geom.ts';
import { mindOf } from './mind.ts';
import { walkLengths } from './path.ts';
import { sees, spotVec } from './space.ts';
import { addTaint, levelOf, setStage } from './state.ts';
import type { Game } from './types.ts';

const RETRY = 2; // s until the next look for a spot, when there was none

function drawKind(g: Game): FoeKind {
  const mix = DIRECTOR.mix[levelOf(g.taint)];
  let roll = g.rng.next() * FOES.reduce((sum, k) => sum + mix[k], 0);
  for (const k of FOES) {
    roll -= mix[k];
    if (roll < 0) return k;
  }
  return 'shade';
}
function rise(g: Game): boolean {
  const eye = eyeOf(g.p);
  const spots = g.school.spots.foe
    .map(s => ({ yaw: s.yaw, at: spotVec(g.school, s) }))
    .filter(s => flat(s.at, g.p) >= DIRECTOR.near || Math.abs(s.at.y - g.p.y) > 1)
    .filter(s => !sees(g.school, eye, above(s.at, 1.5)));
  const ways = walkLengths(
    g.school,
    g.p,
    spots.map(s => s.at),
    DIRECTOR.far,
  );
  const open = spots.filter((_, i) => ways[i] >= DIRECTOR.near && ways[i] < Infinity);
  if (!open.length) return false;
  const s = g.rng.pick(open);
  const f = addFoe(g, drawKind(g), s.at, s.yaw);
  // it comes toward where the player is now, and loses the way if the player goes quietly
  foeMind(g, f).goal = vec(g.p);
  return true;
}
const chanting = (g: Game): boolean => !!g.altar && g.altar.chant > 0;
export function foesWanted(g: Game): number {
  if (g.stage === 'leave') return DIRECTOR.leaveWant;
  const { lesson } = mindOf(g);
  const more = (g.altar ? DIRECTOR.onAltar[lesson] : 0) + (chanting(g) ? DIRECTOR.onChant[lesson] : 0);
  return Math.min(FOE.max, DIRECTOR.want[levelOf(g.taint)] + more);
}
export function updateDirector(g: Game, dt: number): void {
  const m = mindOf(g);
  if (g.stage === 'leave') {
    m.leaveT += dt;
    // the school comes down on whoever is still inside; not a blow, so nothing is broken off
    if (m.leaveT > LEAVE.sec) {
      g.p.hp = Math.max(0, g.p.hp - LEAVE.drain * dt);
      if (g.p.hp <= 0) setStage(g, 'dead');
    }
  } else addTaint(g, TAINT.perSec * dt);
  const holds = g.anomaly.state === 'bound';
  const every =
    g.stage === 'leave'
      ? DIRECTOR.leaveEvery
      : holds
        ? DIRECTOR.chantEvery[m.lesson]
        : DIRECTOR.every[levelOf(g.taint)];
  g.foes = g.foes.filter(f => flat(f, g.p) < DIRECTOR.lost || foeMind(g, f).sureT > 0);
  // whoever only waits, at the altar too, is not worn down
  const free = g.stage === 'leave' || holds;
  const rare = !free && m.risen >= DIRECTOR.budget[levelOf(g.taint)] ? DIRECTOR.rare : 1;
  m.spawnT -= dt;
  if (g.foes.filter(f => f.state !== 'dead').length >= foesWanted(g)) {
    // a pause after the next one falls
    m.spawnT = Math.max(m.spawnT, every * DIRECTOR.breath);
    return;
  }
  if (m.spawnT > 0) return;
  if (!rise(g)) {
    m.spawnT = RETRY;
    return;
  }
  m.risen++;
  m.spawnT = every * rare * g.rng.rand(0.8, 1.2);
}
// 0..1: how near the school is to coming down, after the sealing
export const collapse = (g: Game): number => (g.stage === 'leave' ? Math.min(1, mindOf(g).leaveT / LEAVE.sec) : 0);
