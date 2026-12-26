// The sealing: the altar, the binding that rounds build up, the chant, and what a wrong protocol does
import type { AmmoId, PlaceId } from '../data/ids.ts';
import { ANOMALY, BODY, SEAL, SEAL_LESSON, TAINT, YOBIGOE } from '../data/tune.ts';
import type { SealTune } from '../data/tune.ts';
import { earshot, flat, offAngle, sameFloor } from './geom.ts';
import { makeNoise, mindOf } from './mind.ts';
import { pickLast, placeVec, ruleOut, SLOTS } from './notebook.ts';
import { addTaint, setStage } from './state.ts';
import { isOut } from './watch.ts';
import type { BindFault, Controls, Game, SealStep, Slot } from './types.ts';

export const sealTune = (g: Game): SealTune => SEAL_LESSON[mindOf(g).lesson];
// The chosen place, when the player stands there with the chosen relic and no altar is there yet
export function altarPlace(g: Game): PlaceId | null {
  const { place, calm } = g.chosen;
  if (!place || !calm || !g.relics.includes(calm) || g.altar?.place === place || g.stage === 'leave') return null;
  const at = placeVec(g, place);
  return flat(g.p, at) <= SEAL.altarReach && sameFloor(g.p, at) ? place : null;
}
export function setAltar(g: Game, place: PlaceId): void {
  // the chant that was done goes along to another place, and a closed case stays closed
  g.altar = {
    place,
    ...placeVec(g, place),
    chant: g.altar?.chant ?? 0,
    candles: false,
    caseShut: g.altar?.caseShut ?? 0,
  };
  addTaint(g, Math.max(0, TAINT.altar - g.taint));
  mindOf(g).risen = 0;
  const m = mindOf(g).anomaly;
  const a = g.anomaly;
  // one that walks about far away goes, to come again near the altar
  if (['roam', 'hunt', 'reel'].includes(a.state) && earshot(a, g.altar) > ANOMALY.appear[1]) {
    a.state = 'gone';
    a.stateT = 0;
    m.waitT = ANOMALY.altarRest;
    g.emit({ type: 'anomaly', what: 'gone' });
  } else if (['hidden', 'sign', 'gone'].includes(a.state)) m.waitT = Math.min(m.waitT, ANOMALY.altarRest);
  g.emit({ type: 'altar', place });
  setStage(g, 'seal');
}
// What is still missing before rounds can bind: a slot to pick, the relic to carry, or the altar at the chosen place
export function missing(g: Game): Slot | 'relic' | 'altar' | null {
  const slot = SLOTS.find(s => g.chosen[s] === null);
  if (slot) return slot;
  if (g.chosen.calm && !g.relics.includes(g.chosen.calm)) return 'relic';
  return g.altar && g.altar.place === g.chosen.place ? null : 'altar';
}
// while the player keeps this near to the altar, the anomaly does not leave
export const isSealing = (g: Game): boolean => !!g.altar && flat(g.p, g.altar) < SEAL.near && sameFloor(g.p, g.altar);
export const inField = (g: Game): boolean =>
  !!g.altar && flat(g.anomaly, g.altar) <= SEAL.field && sameFloor(g.anomaly, g.altar);

function breakLoose(g: Game): void {
  const wrong = SLOTS.filter(s => g.chosen[s] !== g.truth[s]);
  const slot = g.rng.pick(wrong);
  const was = g.chosen[slot] ?? '';
  const a = g.anomaly;
  g.emit({ type: 'wrong', slot, was });
  g.chosen[slot] = null;
  ruleOut(g, slot, was);
  pickLast(g, slot);
  a.bind = 0;
  // (longer each time)
  if (g.altar) g.altar.caseShut = SEAL.shutSec * (1 + a.wrath);
  a.wrath = Math.min(1, a.wrath + SEAL.wrath);
  addTaint(g, TAINT.wrong);
  // the shades come at once
  const m = mindOf(g);
  m.risen = 0;
  m.spawnT = 0;
  a.state = 'gone';
  a.stateT = 0;
  m.anomaly.dazeT = 0;
  m.anomaly.waitT = ANOMALY.altarRest;
  g.emit({ type: 'anomaly', what: 'rage' });
}
const chosenRounds = (g: Game): number => {
  const kind = g.chosen.bind;
  return kind ? g.p.reserve[kind] + (g.p.ammo === kind ? g.p.mag : 0) : 0;
};
// What `use` does at a standing altar: the candles first for hikui, whom they draw, and else the case, until the chosen
// rounds are full. While the anomaly is bound the chant comes before the case.
export function altarUse(g: Game): 'spare' | 'candles' | null {
  const { altar, p } = g;
  if (!altar || g.stage !== 'seal' || canChant(g)) return null;
  if (flat(p, altar) > SEAL.chantReach || !sameFloor(p, altar)) return null;
  const candles = !altar.candles && g.anomaly.state !== 'bound' ? 'candles' : null;
  // (with too few rounds left to bind it, luring it is no use)
  if (candles && g.chosen.kind === 'hikui' && chosenRounds(g) > SEAL.low) return candles;
  const open = !altar.caseShut;
  return open && g.chosen.bind && chosenRounds(g) < SEAL.spare ? 'spare' : candles;
}
export function updateCase(g: Game, dt: number): void {
  if (g.altar?.caseShut) g.altar.caseShut = Math.max(0, g.altar.caseShut - dt);
}
export function useAltar(g: Game, what: 'spare' | 'candles'): void {
  if (!g.altar) return;
  if (what === 'candles') {
    g.altar.candles = true;
    g.emit({ type: 'candles', on: true });
  } else if (g.chosen.bind) {
    const rounds = SEAL.spare - chosenRounds(g);
    g.p.reserve[g.chosen.bind] += rounds;
    g.emit({ type: 'spare', ammo: g.chosen.bind, rounds });
  }
}
// A shade put down at the sealing feeds the binding: more time while it holds, a little of it before
export function feed(g: Game, by: number): void {
  const a = g.anomaly;
  if (g.stage !== 'seal' || !isSealing(g) || missing(g) || !isOut(g)) return;
  const holds = a.state === 'bound';
  const to = holds
    ? Math.min(100, a.bind + SEAL.feedSec * sealTune(g).hold)
    : Math.min(SEAL.feedMax, a.bind + SEAL.feed);
  const gain = to - a.bind;
  if (gain <= 0) return;
  a.bind = to;
  g.emit({ type: 'fed', by, gain });
}
// the candles go out: eaten, or torn away by the binding that broke
export function snuff(g: Game): void {
  if (!g.altar?.candles) return;
  g.altar.candles = false;
  g.emit({ type: 'eaten', at: { x: g.altar.x, y: g.altar.y, z: g.altar.z }, room: null });
  g.emit({ type: 'candles', on: false });
}
// Why a hit with `ammo` does not bind in full now; null when it does, or when the altar is not ready for it
export function bindFault(g: Game, ammo: AmmoId): BindFault | null {
  if (missing(g)) return null;
  if (ammo !== g.chosen.bind) return 'ammo';
  if (!inField(g)) return 'far';
  return g.anomaly.state === 'bound' || g.anomaly.open > 0 ? null : 'closed';
}
// A round of `ammo` hit the anomaly
export function bindHit(g: Game, ammo: AmmoId): void {
  const a = g.anomaly;
  if (ammo === 'ball' || ammo !== g.chosen.bind || missing(g) || !inField(g)) return;
  const shut = SEAL.shut[a.kind];
  const share = a.state === 'bound' ? SEAL.held : shut + (1 - shut) * a.open;
  a.bind = Math.min(100, a.bind + sealTune(g).perHit * share);
  if (a.bind < 100 || a.state === 'bound') return;
  if (SLOTS.some(s => g.chosen[s] !== g.truth[s])) {
    breakLoose(g);
    return;
  }
  a.state = 'bound';
  mindOf(g).anomaly.dazeT = 0;
  a.stateT = 0;
  a.goal = null;
  mindOf(g).risen = 0;
  g.emit({ type: 'anomaly', what: 'bound' });
}
// The one thing to do next, once the altar stands and nothing is missing
export function sealStep(g: Game): SealStep | null {
  const { altar, p, anomaly: a } = g;
  if (!altar || g.stage !== 'seal' || missing(g)) return null;
  if (a.state === 'bound') {
    if (flat(p, altar) > SEAL.chantReach || !sameFloor(p, altar)) return 'near';
    return offAngle(p, a) > SEAL.chantCone ? 'face' : 'chant';
  }
  if ((p.doing === 'reload' ? p.nextAmmo : p.ammo) !== g.chosen.bind) return 'ammo';
  return isOut(g) && inField(g) ? 'bind' : 'lure';
}
export const canChant = (g: Game): boolean => sealStep(g) === 'chant';
// Holds the chant while `use` is held; true while the player chants
export function updateChant(g: Game, c: Controls, dt: number): boolean {
  const p = g.p;
  const m = mindOf(g);
  const on = c.use && canChant(g) && (p.doing === 'none' || p.doing === 'chant');
  if (!on || !g.altar) {
    if (p.doing === 'chant') {
      p.doing = 'none';
      // a key still held does not go on to light the candles
      m.useHeld = !canChant(g);
    }
    return false;
  }
  if (p.doing !== 'chant') {
    p.doing = 'chant';
    p.doFor = sealTune(g).chantSec;
    m.chantT = 0;
  }
  g.altar.chant += dt;
  p.doT = g.altar.chant;
  m.chantT -= dt;
  if (m.chantT <= 0) {
    m.chantT = SEAL.chantCalls;
    m.sounds.push({ at: { x: p.x, y: p.y + BODY.eye, z: p.z }, loud: YOBIGOE.chant, byPlayer: true, what: 'chant' });
  }
  const { chantSec } = sealTune(g);
  if (g.altar.chant < chantSec) return true;
  g.altar.chant = chantSec;
  p.doing = 'none';
  m.useHeld = true;
  g.anomaly.state = 'sealed';
  g.anomaly.stateT = 0;
  g.emit({ type: 'anomaly', what: 'sealed' });
  makeNoise(g, g.altar, 40, 'break', false);
  setStage(g, 'leave');
  return false;
}
