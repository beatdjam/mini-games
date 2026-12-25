// The first meetings with the anomaly: seen, touched, and got away from. The two say what they noticed, not the rule;
// only after a second touch does Seo spell it out.
import { flat, sameFloor } from '../../logic/geom.ts';
import type { Game, GameEvent } from '../../logic/types.ts';
import { isOut, watched } from '../../logic/watch.ts';

const SEEN_SEC = 0.7; // in the player's view for this long
const SEEN_FAR = 24; // m
const CLOSE = 9; // m: a hunt that came this near and led to nothing was got away from

export interface Meetings {
  on: (e: GameEvent, g: Game) => void;
  tick: (g: Game, dt: number) => void;
  reset: () => void;
}
// `once` says a talk if it was not said yet; `now` cuts in
export function createMeetings(once: (key: string, now: boolean) => void): Meetings {
  let seenT = 0;
  let touches = 0;
  let nearest = Infinity;
  let touched = false; // in this visit
  let seen = false; // she has told of the first sight
  return {
    on(e, g) {
      const { kind } = g.anomaly;
      if (e.type === 'hurt' && e.by === 'anomaly') {
        touches++;
        touched = true;
        once(touches === 1 ? `touch-${kind}` : `tell-${kind}`, true);
      }
      if (e.type !== 'anomaly') return;
      if (e.what === 'sign') once('sign', false);
      if (e.what === 'appear') {
        nearest = Infinity;
        touched = false;
      }
      if (e.what === 'gone' && seen && !touched && nearest < CLOSE && !g.altar) once(`dodge-${kind}`, false);
    },
    tick(g, dt) {
      if (!isOut(g)) return;
      const a = g.anomaly;
      if (a.state === 'hunt' && sameFloor(a, g.p)) nearest = Math.min(nearest, flat(a, g.p));
      seenT = watched(g) && flat(a, g.p) < SEEN_FAR ? seenT + dt : 0;
      // (at the altar there is no time for it)
      if (seenT <= SEEN_SEC || g.altar) return;
      seen = true;
      once(`see-${a.kind}`, true);
    },
    reset() {
      seenT = 0;
      touches = 0;
      nearest = Infinity;
      touched = false;
      seen = false;
    },
  };
}
