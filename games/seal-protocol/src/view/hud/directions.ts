// Seo speaks up only when nothing new has come of the search for two minutes, and then in the vaguest way: a floor or a
// sort of room, never its name. The rules' `leads` are used here and nowhere else on the screen.
import type { Room, RoomKind } from '../../data/school/types.ts';
import { leads } from '../../logic/dive.ts';
import type { Game } from '../../logic/types.ts';
import type { Radio } from './radio.ts';
import { levelOf, roomById } from './rooms.ts';

const STILL_SEC = 120; // s without a find before he speaks, and again before the next time
const PAUSE = 0.8; // s of silence before he goes on
// what he says of a room: `hint-<…>`
export const HINT_OF: Record<RoomKind, string> = {
  corridor: 'corridor',
  stairs: 'corridor',
  class: 'class',
  office: 'staff',
  infirmary: 'water',
  science: 'water',
  toilet: 'water',
  music: 'special',
  library: 'special',
  art: 'special',
  broadcast: 'special',
  entrance: 'entrance',
  gym: 'outside',
  yard: 'outside',
};

export interface Directions {
  tick: (g: Game, calm: boolean, dt: number) => void;
  reset: () => void;
}
export function createDirections(radio: Radio): Directions {
  const floors = new Set<number>(); // that she has been on
  const said = new Set<string>();
  let still = 0; // s without a find
  let mark = '';
  function hintFor(room: Room): string {
    if (!floors.has(room.level)) return `hint-floor${room.level}`;
    return `hint-${room.id === 'walk' ? 'outside' : HINT_OF[room.kind]}`;
  }
  return {
    tick(g, calm, dt) {
      if (g.stage !== 'search') return;
      floors.add(levelOf(g.p.y));
      const now = `${g.clues.length}/${g.relics.length}/${g.props.filter(q => q.done).length}`;
      still = now === mark ? still + dt : 0;
      mark = now;
      if (still < STILL_SEC || !calm || radio.quietFor() < PAUSE) return;
      // the nearest one he has not hinted at yet
      const key = leads(g)
        .flatMap(l => roomById(g.school, l.room) ?? [])
        .map(hintFor)
        .find(k => !said.has(k));
      still = 0;
      if (!key) return;
      said.add(key);
      radio.say(key);
    },
    reset() {
      floors.clear();
      said.clear();
      still = 0;
      mark = '';
    },
  };
}
