// Seo names the next room: after each clue, and when nothing has come of the search for a while. Every wording is used
// once in a dive, and when they are used up he is silent; the line at the top left still stands.
import type { Game } from '../../logic/types.ts';
import { nameOf } from './clueText.ts';
import type { Aim, Job } from './guide.ts';
import type { Radio } from './radio.ts';
import { roomNameFrom } from './rooms.ts';

const WORDINGS: Record<Job, number> = { trace: 3, pool: 3, paper: 4, bell: 2, relic: 2, altar: 0, leave: 0 }; // go-<job><n>
const STUCK_LINES = 4; // stuck<n>
const STUCK_SEC = 60;
const STUCK_MORE = 25; // s longer each time
const PAUSE = 0.8; // s of silence before he goes on

export interface Directions {
  tick: (g: Game, aim: Aim | null, calm: boolean, dt: number) => void;
  found: () => void; // a clue: the next room is due
  told: (aim: Aim) => void; // the room was named in another way
  reset: () => void;
}
export function createDirections(radio: Radio): Directions {
  const used: Partial<Record<string, number>> = {};
  let due = false;
  let named = ''; // the job and the room he spoke of last
  let still = 0; // s without progress
  let mark = '';
  let times = 0; // he has spoken up without being due
  function next(key: string, count: number): string | null {
    const n = (used[key] ?? 0) + 1;
    if (n > count) return null;
    used[key] = n;
    return `${key}${n}`;
  }
  return {
    found() {
      due = true;
    },
    told(aim) {
      due = false;
      named = `${aim.job} ${aim.room.id}`;
    },
    tick(g, aim, calm, dt) {
      if (g.stage !== 'search') return;
      const now = `${g.clues.length}/${g.relics.length}/${g.props.filter(q => q.done).length}`;
      still = now === mark ? still + dt : 0;
      mark = now;
      const stuck = still > STUCK_SEC + STUCK_MORE * times;
      if (!aim || !calm || radio.quietFor() < PAUSE || !(due || stuck)) return;
      const about = `${aim.job} ${aim.room.id}`;
      const again = about === named;
      const values = { room: roomNameFrom(aim.room, g.p.y), relic: nameOf('calm', g.chosen.calm ?? '') };
      const key = again ? (stuck ? next('stuck', STUCK_LINES) : null) : next(`go-${aim.job}`, WORDINGS[aim.job]);
      due = false;
      if (stuck) {
        still = 0;
        times++;
      }
      if (!key) return;
      named = about;
      radio.say(key, values);
    },
    reset() {
      for (const key of Object.keys(used)) delete used[key];
      due = false;
      named = '';
      still = 0;
      mark = '';
      times = 0;
    },
  };
}
