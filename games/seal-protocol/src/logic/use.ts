// What the hand reaches: the things lying about, the lamps, the altar and the way out
import type { AmmoId, CalmId } from '../data/ids.ts';
import { CALMS } from '../data/ids.ts';
import { SEAL, SUPPLY, TAINT, USE } from '../data/tune.ts';
import type { SupplyId } from '../data/tune.ts';
import { above, eyeOf, flat, offAngle, sameFloor } from './geom.ts';
import { mindOf } from './mind.ts';
import { addClue, ruleOut, traceClue } from './notebook.ts';
import { altarPlace, altarUse, setAltar, useAltar } from './seal.ts';
import { roomAt, sees } from './space.ts';
import { addTaint, setStage } from './state.ts';
import type { Clue, Controls, Game, Prop } from './types.ts';

const isCalm = (s: string): s is CalmId => (CALMS as readonly string[]).includes(s);
const isSupply = (s: string): s is SupplyId => s in SUPPLY;

const WORK_SEC = { spare: SEAL.spareSec, candles: SEAL.candleSec };

function reachable(g: Game, prop: Prop): boolean {
  if (prop.done || prop.kind === 'pool' || !sameFloor(prop, g.p)) return false;
  if (prop.kind === 'exit' && prop.what === 'back' && g.stage !== 'leave') return false;
  return flat(prop, g.p) <= (prop.kind === 'exit' ? USE.exitReach : USE.reach);
}
export function findNear(g: Game): Prop | null {
  let best: Prop | null = null;
  let bestScore = Infinity;
  for (const prop of g.props) {
    if (!reachable(g, prop)) continue;
    // what the player faces comes first; a switch only when there is nothing else
    const score = flat(prop, g.p) + offAngle(g.p, prop) * 0.5 + (prop.kind === 'switch' ? 2 : 0);
    if (score >= bestScore) continue;
    // not through a wall
    if (roomAt(g.school, g.p.x, g.p.z, g.p.y) !== prop.room && !sees(g.school, eyeOf(g.p), above(prop, 1))) continue;
    best = prop;
    bestScore = score;
  }
  return best;
}
function takeSupply(g: Game, what: string): void {
  if (!isSupply(what)) return;
  if (what === 'bandage') g.p.bandages += SUPPLY.bandage;
  else {
    const ammo: AmmoId = what;
    g.p.reserve[ammo] += SUPPLY[what];
  }
}
export function finishProp(g: Game, prop: Prop): void {
  if (prop.kind === 'exit') {
    setStage(g, 'out');
    return;
  }
  if (prop.kind === 'switch') {
    const on = !g.lit[prop.room];
    g.lit[prop.room] = on;
    g.emit({ type: 'lamp', room: prop.room, on });
    return;
  }
  let clue: Clue | null = null;
  if (prop.kind === 'trace') clue = traceClue(g, prop.what);
  else if (prop.kind === 'paper') {
    if (ruleOut(g, 'calm', prop.what)) clue = addClue(g, 'calm', prop.what, prop.what);
  } else if (prop.kind === 'relic' && isCalm(prop.what)) {
    g.relics.push(prop.what);
    mindOf(g).risen = 0;
    addTaint(g, TAINT.relic);
  } else if (prop.kind === 'supply') takeSupply(g, prop.what);
  else if (prop.kind === 'loot') g.loot.push(prop.what);
  prop.done = true;
  if (g.stage === 'enter') setStage(g, 'search');
  g.emit({ type: 'found', prop, clue });
}
export function updateUse(g: Game, c: Controls, dt: number): void {
  const p = g.p;
  const m = mindOf(g);
  g.near = findNear(g);
  if (!c.use) m.useHeld = false;
  const place = altarPlace(g);
  // a thing lying about comes before the altar, and the altar before a switch
  const work = place || (g.near && g.near.kind !== 'switch') ? null : altarUse(g);
  const id = place ? 'altar' : (work ?? g.near?.id ?? null);
  if (!c.use || m.useHeld || !id || (p.doing !== 'none' && p.doing !== 'use')) {
    if (p.doing === 'use') p.doing = 'none';
    m.using = null;
    return;
  }
  if (p.doing !== 'use' || m.using !== id) {
    p.doing = 'use';
    p.doT = 0;
    p.doFor = place ? SEAL.altarSec : work ? WORK_SEC[work] : (g.near?.need ?? 0);
    m.using = id;
  }
  p.doT += dt;
  if (p.doT < p.doFor) return;
  p.doing = 'none';
  m.useHeld = true;
  m.using = null;
  if (place) setAltar(g, place);
  else if (work) useAltar(g, work);
  else if (g.near) finishProp(g, g.near);
}
