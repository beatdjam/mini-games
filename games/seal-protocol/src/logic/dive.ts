// One dive into the school: how it begins, and one step of it
import { createRng } from '@engine/core/index.ts';
import { CALMS, KINDS, PLACES, SEALS } from '../data/ids.ts';
import type { School } from '../data/school/types.ts';
import { ANOMALY, DIRECTOR } from '../data/tune.ts';
import { newAnomaly, updateAnomaly } from './anomaly.ts';
import { updateDirector } from './director.ts';
import { updateFoes } from './foes.ts';
import { layProps } from './layout.ts';
import { mindOf } from './mind.ts';
import { allCandidates } from './notebook.ts';
import { newPlayer, updatePlayer } from './player.ts';
import { roomOf } from './space.ts';
import { isOver, setStage } from './state.ts';
import type { Controls, Game, GameEvent } from './types.ts';

export { choose } from './notebook.ts';
export { collapse } from './director.ts';
export { stare, watched } from './watch.ts';
export { altarPlace, altarUse, canChant, missing } from './seal.ts';

export function newDive(seed: number, school: School, emit: (e: GameEvent) => void): Game {
  const rng = createRng(seed);
  const truth = { kind: rng.pick(KINDS), bind: rng.pick(SEALS), calm: rng.pick(CALMS), place: rng.pick(PLACES) };
  const lit: Game['lit'] = {};
  for (const r of school.rooms) if (r.lamps && r.start) lit[r.id] = true;
  const g: Game = {
    ...{ seed, rng, t: 0, stage: 'enter', school, p: newPlayer(school), foes: [], anomaly: newAnomaly(truth.kind) },
    ...{ taint: 0, truth, left: allCandidates(), chosen: { kind: null, bind: null, calm: null, place: null } },
    ...{ clues: [], props: layProps(school, rng, truth), lit, relics: [], loot: [], altar: null, near: null, kills: 0 },
    emit,
  };
  const m = mindOf(g);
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
  updateDirector(g, dt);
  if (g.stage === 'enter' && roomOf(g.school, g.p.x, g.p.z, g.p.y)?.kind !== 'yard') setStage(g, 'search');
  // what sounded in this step has been heard by all
  mindOf(g).sounds.length = 0;
}
