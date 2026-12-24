// Named streams of random numbers. Each kind of thing draws from its own sequence, so adding a draw in one place
// does not shift another place's numbers. The game gives the names and the value mixed into the seed for each stream.
import { createRng, type Rng } from './util.ts';

// The streams a game can ask for: the names it gave, and the generators it makes from them.
export interface Streams<T extends string> {
  // Puts a seeded generator in place. Forgets the streams already made, so each one starts again from this seed.
  seed: (n: number) => void;
  // The generator for everything that has no stream of its own.
  rng: () => Rng;
  // The stream for one kind of thing. Seeded from the same seed mixed with the stream's salt; not seeded, it draws
  // from Math.random like the rest.
  stream: (name: T) => Rng;
}

// A generator on Math.random, for the runs that are not seeded.
function randomRng(): Rng {
  const next = (): number => Math.random();
  const rand = (a: number, b: number): number => a + next() * (b - a);
  return {
    next,
    rand,
    randi: (a, b) => Math.floor(rand(a, b + 1)),
    pick: a => a[Math.floor(next() * a.length)],
    shuffle: a => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}

// `salt` holds the value mixed into the seed for each stream (a 32-bit constant). Each stream needs its own: two
// with one salt would draw the same numbers, so that throws. A salt of 0 gives the same numbers as rng(); it is for a
// game that draws nothing from rng().
export function createStreams<T extends string>(salt: Record<T, number>): Streams<T> {
  const used = new Set<number>();
  for (const name in salt) {
    const s = salt[name] >>> 0;
    if (used.has(s)) throw new Error(`createStreams: ${name} needs a salt of its own`);
    used.add(s);
  }
  let current = randomRng();
  // the seed in use, or null while the run is not seeded
  let currentSeed: number | null = null;
  const streams = new Map<T, Rng>();

  return {
    seed(n: number) {
      currentSeed = n >>> 0;
      current = createRng(currentSeed);
      streams.clear();
    },
    rng: () => current,
    stream(name: T): Rng {
      let s = streams.get(name);
      if (!s) {
        s = currentSeed === null ? randomRng() : createRng(currentSeed ^ salt[name]);
        streams.set(name, s);
      }
      return s;
    },
  };
}
