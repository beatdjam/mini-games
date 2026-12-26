// Plays a whole dive with a bot, for the tests and for looking at the balance
import type { School } from '../../src/data/school/types.ts';
import { STEP } from '../../src/data/tune.ts';
import type { KindId, Lesson } from '../../src/data/ids.ts';
import { newDive, step } from '../../src/logic/dive.ts';
import { flat } from '../../src/logic/geom.ts';
import type { Game, GameEvent, Slot } from '../../src/logic/types.ts';
import { watched } from '../../src/logic/watch.ts';
import { newBot, think } from './bot.ts';
import type { Bot, Style } from './bot.ts';

export interface RunOptions {
  school: School;
  seed: number;
  style: Style;
  lesson?: Lesson;
  kind?: KindId; // instead of the one that the seed picks
  wise?: boolean;
  swaps?: boolean; // changes its rounds for every shade at the altar
  slip?: Slot; // picks this one wrong at first
  maxSec?: number;
  each?: (g: Game, b: Bot) => void;
}
export interface RunResult {
  g: Game;
  end: 'sealed' | 'left' | 'dead' | 'stuck';
  t: number;
  altarT: number; // when the first altar was set (0: never)
  sealT: number; // when it was sealed
  clues: number;
  wrongs: number;
  turns: number; // how often it went from shooting to chanting
  blows: number; // by the anomaly
  hits: number; // by shades
  shots: number;
  // while an altar stands
  binds: number; // how often it was bound
  fells: number; // shades put down
  loads: number; // magazines put in
  spares: number; // times the case was used
  cuts: number; // chants broken off with a shade near while the binding still held
  roundsLeft: number; // of the chosen kind, at the end
  opens: number; // how often the anomaly was open while an altar stood
  shownT: number; // when it was first in the player's view (0: never)
  events: Partial<Record<GameEvent['type'], number>>;
}
const chosenRounds = (g: Game): number =>
  g.chosen.bind ? g.p.reserve[g.chosen.bind] + (g.p.ammo === g.chosen.bind ? g.p.mag : 0) : 0;
type Work = Pick<RunResult, 'binds' | 'fells' | 'loads' | 'spares' | 'cuts'>;
function countWork(g: Game, e: GameEvent, work: Work): void {
  if (e.type === 'anomaly' && e.what === 'bound') work.binds++;
  else if (e.type === 'foe' && e.what === 'dead') work.fells++;
  else if (e.type === 'reload' && e.phase === 'end') work.loads++;
  else if (e.type === 'spare') work.spares++;
  else if (e.type === 'chant' && !e.on && g.anomaly.state === 'bound') {
    if (g.foes.some(f => f.state !== 'dead' && flat(f, g.p) < 5)) work.cuts++;
  }
}
export function runDive(o: RunOptions): RunResult {
  const r = {
    altarT: 0,
    sealT: 0,
    wrongs: 0,
    turns: 0,
    blows: 0,
    hits: 0,
    shots: 0,
    opens: 0,
    shownT: 0,
    roundsLeft: 0,
  };
  const work = { binds: 0, fells: 0, loads: 0, spares: 0, cuts: 0 };
  let shot = false;
  const events: RunResult['events'] = {};
  const g: Game = newDive(
    o.seed,
    o.school,
    e => {
      if (g.altar && g.stage === 'seal') countWork(g, e, work);
      events[e.type] = (events[e.type] ?? 0) + 1;
      if (e.type === 'altar' && !r.altarT) r.altarT = g.t;
      else if (e.type === 'wrong') r.wrongs++;
      else if (e.type === 'chant' && e.on) {
        if (shot) r.turns++;
        shot = false;
      } else if (e.type === 'shot') {
        r.shots++;
        shot = true;
      } else if (e.type === 'hurt') r[e.by === 'anomaly' ? 'blows' : 'hits']++;
      else if (e.type === 'anomaly' && e.what === 'open') r.opens += g.altar ? 1 : 0;
      else if (e.type === 'anomaly' && e.what === 'sealed') {
        r.sealT = g.t;
        r.roundsLeft = chosenRounds(g);
      }
    },
    o.lesson,
  );
  if (o.kind) {
    g.truth.kind = o.kind;
    g.anomaly.kind = o.kind;
    for (const p of g.props) if (p.kind === 'trace') p.what = o.kind;
  }
  const b = newBot(g, o.style, o.seed, o.wise ?? true);
  b.slip = o.slip ?? null;
  b.swaps = o.swaps ?? false;
  const steps = (o.maxSec ?? 1500) / STEP;
  for (let i = 0; i < steps && g.stage !== 'out' && g.stage !== 'dead'; i++) {
    step(g, think(g, b, STEP), STEP);
    if (!r.shownT && watched(g)) r.shownT = g.t;
    o.each?.(g, b);
  }
  if (!r.sealT) r.roundsLeft = chosenRounds(g);
  const sealed = g.anomaly.state === 'sealed';
  const end = g.stage === 'dead' ? 'dead' : g.stage !== 'out' ? 'stuck' : sealed ? 'sealed' : 'left';
  return { g, end, t: g.t, clues: g.clues.length, events, ...r, ...work };
}
