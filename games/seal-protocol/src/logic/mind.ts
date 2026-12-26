// What the rules remember between two steps and nobody else reads: timers, the ways being walked, the sounds of this
// step. Kept beside the Game (by the Game itself), so that a Game made by hand for a picture or a test works too.
import type { Lesson, RoomId, SealId } from '../data/ids.ts';
import type { Game, GameEvent, Lead, Vec } from './types.ts';

export interface Walker {
  way: Vec[];
  at: number; // the corner walked to now
  goal: Vec | null; // what `way` was made for
  waitT: number; // s before another way may be looked for
  stuckT: number; // s without getting on
  nearest: number; // m: the least distance to that corner so far
  cutT: number; // s before a short cut is looked for again
}
export const newWalker = (): Walker => ({
  way: [],
  at: 0,
  goal: null,
  waitT: 0,
  stuckT: 0,
  nearest: Infinity,
  cutT: 0,
});

export interface FoeMind {
  walker: Walker;
  goal: Vec | null; // where it last knew the player to be, or where it strolls to
  sureT: number; // s it still goes after the player
  sees: boolean;
  lookT: number;
  restT: number; // s before it may strike again
  landed: boolean; // this blow has hit
  hurt: number; // damage taken lately
  hurtT: number;
}
export interface AnomalyMind {
  walker: Walker;
  waitT: number; // s until it comes, or gives a sign
  stayT: number; // s left of this visit
  stareT: number; // s it has been watched without a pause
  slowT: number;
  hurt: number;
  hurtT: number;
  eatT: number; // s into eating a lamp
  seenT: number; // s since it last saw a light
  stroll: Vec | null; // where it wanders to
  openT: number; // s it stays open (mikaeri, yobigoe)
  creepT: number; // s it has come nearer behind the player's back
  show: 'wait' | 'on' | 'done'; // its first sight
  dueT: number; // s since the first sight could have come
  tries: number; // first sights that the player did not look at
  showT: number; // s until the next look for a place, or in the player's view
  dazeT: number; // s it still reels from its own blow
  restT: number; // s until it may strike again
  before: 'roam' | 'hunt'; // the state that a reel ends in
}
export interface Sound {
  at: Vec;
  loud: number;
  byPlayer: boolean;
  what: 'shot' | 'bell' | 'glass' | 'step' | 'break' | 'chant' | 'fall';
}
export interface Mind {
  nextFoe: number;
  fireT: number; // s until the next round
  flashT: number; // s the last shot still lights the player up
  useHeld: boolean; // `use` must be let go before it does another thing
  using: string | null; // what is being used: a prop's id or 'altar'
  stride: number; // m since the last step was heard
  pushX: number; // m/s: thrown by a blow
  pushZ: number;
  blinkT: number; // s the player's eyes stay closed
  chantT: number; // s until the chant is heard again
  lesson: Lesson;
  spawnT: number;
  veilMet: boolean;
  risen: number; // shades since the player last got on
  leaveT: number; // s since the sealing
  level: 0 | 1 | 2;
  foes: Map<number, FoeMind>;
  anomaly: AnomalyMind;
  sounds: Sound[]; // of this step
  leads: { key: string; list: Lead[] } | null; // as last worked out
  rings: Vec[]; // where the bell told something
  poolHits: Map<string, Partial<Record<SealId, number>>>;
  burnt: Set<RoomId>; // rooms whose lamp was eaten
}
const minds = new WeakMap<Game, Mind>();
export function mindOf(g: Game): Mind {
  let m = minds.get(g);
  if (!m) {
    m = {
      nextFoe: 1 + Math.max(0, ...g.foes.map(f => f.id)),
      ...{ fireT: 0, flashT: 0, useHeld: false, using: null, stride: 0, pushX: 0, pushZ: 0, blinkT: 0, chantT: 0 },
      ...{ lesson: 3, spawnT: 0, risen: 0, veilMet: false, leads: null, leaveT: 0, level: 0, sounds: [], rings: [] },
      foes: new Map(),
      anomaly: {
        walker: newWalker(),
        ...{ waitT: 0, stayT: 0, stareT: 0, slowT: 0, hurt: 0, hurtT: 0, eatT: 0, seenT: 99, stroll: null },
        ...{ dazeT: 0, restT: 0, openT: 0, creepT: 0, show: 'wait', dueT: 0, tries: 0, showT: 0 },
        before: 'roam',
      },
      poolHits: new Map(),
      burnt: new Set(),
    };
    minds.set(g, m);
  }
  return m;
}

type Noise = Extract<GameEvent, { type: 'noise' }>['what'];
// A sound the anomaly and the shades may hear this step
export function makeNoise(g: Game, at: Vec, loud: number, what: Noise, byPlayer = true): void {
  mindOf(g).sounds.push({ at: { x: at.x, y: at.y, z: at.z }, loud, byPlayer, what });
  g.emit({ type: 'noise', at: { x: at.x, y: at.y, z: at.z }, loud, what });
}
