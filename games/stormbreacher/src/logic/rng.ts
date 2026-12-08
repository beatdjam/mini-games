// The game's one source of random numbers. Nothing else calls Math.random (engine's rand / pick do, so they are not
// used either): a test, a simulation or ?seed= can put a seeded generator here and get the same run every time.
// Making the streams is engine's job (core/streams.ts); what stays here is this game's names and salts.
import { createStreams, type Rng } from '@engine/core/index.ts';

// The named streams: each kind of thing draws from its own sequence, so adding a draw in one place does not shift
// another place's numbers.
export type StreamName =
  | 'field'
  | 'fcs'
  | 'map'
  | 'craters'
  | 'shots'
  | 'enemies'
  | 'emplacements'
  | 'mortar'
  | 'battery'
  | 'pillboxes'
  | 'battle'
  | 'crowd'
  | 'allyFx'
  | 'trickle'
  | 'support'
  | 'allyFire'
  | 'infantryFire'
  | 'allyHit';

// The value mixed into the seed for a stream (a 32-bit constant). Each stream needs its own.
const STREAM_SALT: Record<StreamName, number> = {
  field: 0x9e3779b9,
  fcs: 0x85ebca6b,
  map: 0x27d4eb2f,
  craters: 0x165667b1,
  shots: 0xd3a2646c,
  enemies: 0x6a09e667,
  emplacements: 0x9b05688c,
  mortar: 0xbb67ae85,
  battery: 0x3c6ef372,
  pillboxes: 0x510e527f,
  battle: 0xa54ff53a,
  crowd: 0x94d049bb,
  allyFx: 0x7f4a7c15,
  trickle: 0xd6e8feb9,
  support: 0x1f83d9ab,
  allyFire: 0xafb4d2c1,
  infantryFire: 0x2545f491,
  allyHit: 0xc2b2ae36,
};

const streams = createStreams(STREAM_SALT);

// Puts a seeded generator in place (a test, a simulation, ?seed=). Forgets the streams already made, so each one
// starts again from this seed.
export const seed: (n: number) => void = streams.seed;

// The generator for everything that has no stream of its own.
export const rng: () => Rng = streams.rng;

// A stream of its own for one kind of thing. Seeded from the same seed, mixed with the stream's salt; not seeded, it
// draws from Math.random like the rest.
export const stream: (name: StreamName) => Rng = streams.stream;
