// What each part of the sound is given and gives back.
import { createRng } from '@engine/core/index.ts';
import type { Rng } from '@engine/core/index.ts';
import type { Game, Vec } from '../logic/types.ts';
import type { Mixer, Spot } from './mixer.ts';
import { SOUNDS } from './names.ts';
import type { SoundName } from './names.ts';
import type { SoundEvent } from './soon.ts';
import { heard } from './space.ts';
import type { Heard } from './space.ts';

export interface SoundPart {
  update: (g: Game, dt: number) => void;
  on: (e: SoundEvent, g: Game) => void;
  reset: () => void; // a new dive
}
export interface Desk {
  mix: Mixer;
  rng: Rng; // the sound's own: the rules' numbers are never drawn here
  hear: (g: Game, at: Vec, name: SoundName) => Heard;
  // plays a sound where it happens
  at: (g: Game, at: Vec, name: SoundName, s?: Spot) => void;
}
const REACH = 4; // m, for a recipe that names none

export function createDesk(mix: Mixer): Desk {
  const hear: Desk['hear'] = (g, at, name) => heard(g.school, g.p, at, SOUNDS[name].reach ?? REACH);
  return {
    mix,
    rng: createRng(Math.floor(Math.random() * 2 ** 31)),
    hear,
    at: (g, at, name, s) => mix.play(name, { ...s, heard: hear(g, at, name) }),
  };
}
export const flat = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.z - b.z);
