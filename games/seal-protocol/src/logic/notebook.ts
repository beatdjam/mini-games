// The notebook: what the clues have crossed off, and the protocol being put together
import { CALMS, KINDS, PLACES, SEALS } from '../data/ids.ts';
import type { PlaceId } from '../data/ids.ts';
import { BELL, NEEDED, TAINT } from '../data/tune.ts';
import { earshot, flat, sameFloor, vec } from './geom.ts';
import { mindOf } from './mind.ts';
import { spotVec } from './space.ts';
import { addTaint } from './state.ts';
import type { Candidates, Clue, Game, Protocol, Slot, Vec } from './types.ts';

export const SLOTS: readonly Slot[] = ['kind', 'bind', 'calm', 'place'];
export const allCandidates = (): Candidates => ({
  kind: [...KINDS],
  bind: [...SEALS],
  calm: [...CALMS],
  place: [...PLACES],
});
const listOf = (g: Game, slot: Slot): string[] => g.left[slot];

// Picks one for a slot (null clears it). Anything may be picked, even what a clue crossed off.
export function choose<S extends Slot>(g: Game, slot: S, value: Protocol[S]): void {
  g.chosen[slot] = value;
}
// picks the last one left by itself
export function pickLast(g: Game, slot: Slot): void {
  if (g.left[slot].length !== 1) return;
  if (slot === 'kind') g.chosen.kind = g.left.kind[0];
  else if (slot === 'bind') g.chosen.bind = g.left.bind[0];
  else if (slot === 'calm') g.chosen.calm = g.left.calm[0];
  else g.chosen.place = g.left.place[0];
}
function settle(g: Game, slot: Slot, before: number): void {
  if (g.left[slot].length !== 1 || before <= 1) return;
  pickLast(g, slot);
  g.emit({ type: 'solved', slot });
}
// Crosses a candidate off; false when it was off already. The truth is never crossed off.
export function ruleOut(g: Game, slot: Slot, id: string): boolean {
  const list = listOf(g, slot);
  const i = list.indexOf(id);
  if (i < 0 || g.truth[slot] === id) return false;
  const before = list.length;
  list.splice(i, 1);
  settle(g, slot, before);
  return true;
}
export function addClue(g: Game, slot: Slot, what: string, ruledOut: string | null): Clue {
  const clue: Clue = { slot, what, ruledOut, t: g.t };
  g.clues.push(clue);
  const m = mindOf(g);
  m.risen = 0;
  addTaint(g, TAINT.clues[m.lesson] / NEEDED[m.lesson]);
  return clue;
}
// a clue that names the truth itself
export function prove(g: Game, slot: Slot, what: string): Clue {
  const list = listOf(g, slot);
  const before = list.length;
  list.splice(0, before, g.truth[slot]);
  settle(g, slot, before);
  return addClue(g, slot, what, null);
}

// A mark crosses off a kind that is still open: the first of the wrong ones, in the order of the list
export function traceClue(g: Game, what: string): Clue | null {
  const out = g.left.kind.find(k => k !== g.truth.kind);
  if (!out) return null;
  ruleOut(g, 'kind', out);
  return addClue(g, 'kind', what, out);
}

export const placeVec = (g: Game, place: PlaceId): Vec => spotVec(g.school, g.school.places[place]);
export const bellAnswer = (g: Game, at: Vec): number =>
  Math.max(0, 1 - earshot(at, placeVec(g, g.truth.place)) / BELL.reach);
// What a ring here tells: a place whose distance does not fit the answer is crossed off, the worst fit first. Standing
// at a place always settles that one.
export function hearBell(g: Game, at: Vec): Clue | null {
  const m = mindOf(g);
  const true_ = placeVec(g, g.truth.place);
  if (flat(at, true_) < BELL.at && sameFloor(at, true_))
    return g.left.place.length > 1 ? prove(g, 'place', 'bell') : null;
  const here = g.left.place.find(p => flat(at, placeVec(g, p)) < BELL.at && sameFloor(at, placeVec(g, p)));
  let out = here ?? null;
  if (!out && !m.rings.some(r => earshot(r, at) < BELL.apart)) {
    const heard = earshot(at, true_);
    let worst = BELL.slack;
    for (const p of g.left.place) {
      const miss = Math.abs(earshot(at, placeVec(g, p)) - heard);
      if (miss <= worst) continue;
      worst = miss;
      out = p;
    }
  }
  if (!out || !ruleOut(g, 'place', out)) return null;
  m.rings.push(vec(at));
  return addClue(g, 'place', 'bell', out);
}
