// Ways into the game for checks and screenshots (the dev server only):
//   #view-auto             a bot plays a dive (test/bots/)
//   #view-seal             begins just before the sealing: the protocol is right, the relic is at hand
//   ?seed=<n>              the layout and the answer of every dive
//   ?kind=<mikaeri|…>      the first seed from there whose anomaly is this one
//   ?fps                   shows the frames drawn in a second
import { showFps } from '@engine/core/index.ts';
import type { App } from '../app/boot.ts';
import { KINDS, type KindId } from '../data/ids.ts';
import { KUZE } from '../data/school/kuze.ts';
import { STEP } from '../data/tune.ts';
import { levelBase } from '../logic/space.ts';
import { choose, newDive } from '../logic/dive.ts';
import type { Game } from '../logic/types.ts';

const SEED_TRIES = 500;
const seedFor = (kind: KindId, from: number): number => {
  for (let seed = from; seed < from + SEED_TRIES; seed++)
    if (newDive(seed, KUZE, () => {}).truth.kind === kind) return seed;
  return from;
};
// everything is found out, and the player stands at the place
export function readyToSeal(g: Game): Game {
  const { truth, p, school } = g;
  g.left = { kind: [truth.kind], bind: [truth.bind], calm: [truth.calm], place: [truth.place] };
  choose(g, 'kind', truth.kind);
  choose(g, 'bind', truth.bind);
  choose(g, 'calm', truth.calm);
  choose(g, 'place', truth.place);
  g.relics.push(truth.calm);
  for (const q of g.props) if (q.kind === 'relic' && q.what === truth.calm) q.done = true;
  const s = school.places[truth.place];
  Object.assign(p, { x: s.x, y: levelBase(s.level), z: s.z, yaw: s.yaw, ammo: truth.bind, nextAmmo: truth.bind });
  g.stage = 'search';
  return g;
}
export function initDev(app: App): void {
  Object.assign(window, { __seal: app });
  const ask = new URLSearchParams(location.search);
  if (ask.has('fps')) showFps();
  const seed = ask.has('seed') ? Number(ask.get('seed')) : null;
  const kind = KINDS.find(k => k === ask.get('kind'));
  app.next.seed = kind ? seedFor(kind, seed ?? 1) : seed;
  if (location.hash === '#view-seal') {
    app.next.make = n => readyToSeal(newDive(n, KUZE, app.view.emit));
    app.start();
  }
  if (location.hash === '#view-auto')
    import('../../test/bots/bot.ts').then(({ newBot, think }) => {
      let bot: ReturnType<typeof newBot> | null = null;
      let dive: Game | null = null;
      app.pilot = g => {
        if (!bot || dive !== g) bot = newBot(g, 'careful', g.seed);
        dive = g;
        return think(g, bot, STEP);
      };
      app.start();
    });
}
