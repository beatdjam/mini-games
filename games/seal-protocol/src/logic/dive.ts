// One dive into the school: how it begins, and one step of it
import { createRng } from '@engine/core/index.ts';
import type { Rng } from '@engine/core/index.ts';
import { CALMS, KINDS, PLACES, SEALS } from '../data/ids.ts';
import type { Lesson, PlaceId } from '../data/ids.ts';
import type { School } from '../data/school/types.ts';
import { ANOMALY, DIRECTOR } from '../data/tune.ts';
import { newAnomaly, updateAnomaly } from './anomaly.ts';
import { updateDirector } from './director.ts';
import { updateFoes } from './foes.ts';
import { layProps } from './layout.ts';
import { mindOf } from './mind.ts';
import { allCandidates } from './notebook.ts';
import { newPlayer, updatePlayer } from './player.ts';
import { walkLengths } from './path.ts';
import { updateCase } from './seal.ts';
import { roomOf, spotVec } from './space.ts';
import { isOver, setStage } from './state.ts';
import type { Controls, Game, GameEvent, Protocol } from './types.ts';

export { choose } from './notebook.ts';
export { leads } from './leads.ts';
export { collapse } from './director.ts';
export { stare, watched } from './watch.ts';
export { altarPlace, altarUse, canChant, missing, sealStep, sealTune } from './seal.ts';

// The place on the ground floor that is nearest to walk to
function nearPlace(school: School): PlaceId {
  const open = PLACES.filter(p => school.places[p].level === 0);
  const ways = walkLengths(
    school,
    spotVec(school, school.start),
    open.map(p => spotVec(school, school.places[p])),
  );
  return open[ways.indexOf(Math.min(...ways))];
}
function drawTruth(rng: Rng, school: School, lesson: Lesson): Game['truth'] {
  const kinds = lesson === 1 ? KINDS.slice(0, 1) : lesson === 2 ? KINDS.slice(1) : KINDS;
  const truth = { kind: rng.pick(kinds), bind: rng.pick(SEALS), calm: rng.pick(CALMS), place: rng.pick(PLACES) };
  return lesson === 1 ? { ...truth, place: nearPlace(school) } : truth;
}
// `lesson`: how much is left to find out. In the first one the relic is carried and the place is known, in the second
// the place is known.
export function newDive(seed: number, school: School, emit: (e: GameEvent) => void, lesson: Lesson = 3): Game {
  const rng = createRng(seed);
  const truth = drawTruth(rng, school, lesson);
  const lit: Game['lit'] = {};
  for (const r of school.rooms) if (r.lamps && r.start) lit[r.id] = true;
  const left = allCandidates();
  const chosen: Protocol = { kind: null, bind: null, calm: null, place: null };
  if (lesson < 3) {
    left.place = [truth.place];
    chosen.place = truth.place;
  }
  if (lesson < 2) {
    left.calm = [truth.calm];
    chosen.calm = truth.calm;
  }
  const g: Game = {
    ...{ seed, rng, t: 0, stage: 'enter', school, p: newPlayer(school), foes: [], anomaly: newAnomaly(truth.kind) },
    ...{ taint: 0, truth, left, chosen, clues: [], props: layProps(school, rng, truth, lesson), lit },
    ...{ relics: lesson < 2 ? [truth.calm] : [], loot: [], altar: null, near: null, kills: 0 },
    emit,
  };
  const m = mindOf(g);
  m.lesson = lesson;
  m.spawnT = DIRECTOR.first;
  m.anomaly.waitT = rng.rand(ANOMALY.signEvery[0], ANOMALY.signEvery[1]);
  return g;
}
// One step of the rules (STEP in data/tune.ts)
export function step(g: Game, c: Controls, dt: number): void {
  if (isOver(g)) return;
  g.t += dt;
  updatePlayer(g, c, dt);
  if (isOver(g)) return;
  updateFoes(g, dt);
  updateAnomaly(g, dt);
  if (isOver(g)) return;
  updateCase(g, dt);
  updateDirector(g, dt);
  if (g.stage === 'enter' && roomOf(g.school, g.p.x, g.p.z, g.p.y)?.kind !== 'yard') setStage(g, 'search');
  // what sounded in this step has been heard by all
  mindOf(g).sounds.length = 0;
}
