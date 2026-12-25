// Every sound is drawn once, offline, into a buffer; the game then only plays buffers. This keeps a busy fight cheap
// (one source a sound, not ten oscillators) and lets each sound's level be set exactly.
import { createRng } from '@engine/core/index.ts';
import { createKit, noiseBuffer } from './kit.ts';
import type { Kit } from './kit.ts';

// from the most important to the least: a higher bus pushes the lower ones down and takes their voices
export const BUSES = ['alarm', 'rite', 'gun', 'hit', 'haunt', 'foe', 'ui', 'step', 'room', 'music'] as const;
export type Bus = (typeof BUSES)[number];
export interface Recipe {
  bus: Bus;
  len: number; // s
  level: number; // the peak it is played at, up close
  takes?: number; // how many different ones are drawn
  loop?: boolean; // the end is folded into the start, so that it can go round
  reach?: number; // m: see space.ts `heard`
  wet?: number; // how much goes to the room
  draw: (k: Kit, take: number) => void;
}
export const recipes = <N extends string>(table: Record<N, Recipe>): Record<N, Recipe> => table;

const FOLD = 0.6; // s: the overlap that hides a loop's seam
const SILENT = 0.0006; // a tail below this is cut off
const AT_ONCE = 4; // offline contexts running together

export interface Bank<N extends string> {
  get: (name: N) => readonly AudioBuffer[] | undefined;
  ready: Promise<void>;
}

function finish(from: AudioBuffer, recipe: Recipe): AudioBuffer {
  const d = from.getChannelData(0);
  let peak = 1e-9;
  if (recipe.loop) {
    const fold = Math.floor(FOLD * from.sampleRate);
    const length = d.length - fold;
    for (let i = 0; i < fold; i++) {
      const k = (i / fold) * (Math.PI / 2);
      d[i] = d[i] * Math.sin(k) + d[length + i] * Math.cos(k);
    }
    for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(d[i]));
    return cut(from, length, 1 / peak);
  }
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  let end = d.length;
  while (end > 1 && Math.abs(d[end - 1]) < SILENT * peak) end--;
  return cut(from, end, 1 / peak);
}
function cut(from: AudioBuffer, length: number, gain: number): AudioBuffer {
  const to = new AudioBuffer({ length, numberOfChannels: 1, sampleRate: from.sampleRate });
  const d = from.getChannelData(0);
  const e = to.getChannelData(0);
  for (let i = 0; i < length; i++) e[i] = d[i] * gain;
  return to;
}

export function createBank<N extends string>(table: Record<N, Recipe>, sampleRate: number): Bank<N> {
  const made = new Map<N, AudioBuffer[]>();
  const names = Object.keys(table) as N[]; // the keys of a table typed by its names
  const jobs = names.flatMap((name, n) =>
    Array.from({ length: table[name].takes ?? 1 }, (_, take) => ({ name, take, seed: n * 97 + take * 13 + 5 })),
  );
  // first takes first, so that every sound is there early
  jobs.sort((a, b) => a.take - b.take);
  let shared: AudioBuffer | null = null;
  let next = 0;
  const work = async (): Promise<void> => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const recipe = table[job.name];
      const seconds = recipe.len + (recipe.loop ? FOLD : 0);
      const ac = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
      shared ??= noiseBuffer(ac, createRng(77));
      recipe.draw(createKit(ac, ac.destination, createRng(job.seed), shared), job.take);
      const buffer = finish(await ac.startRendering(), recipe);
      const list = made.get(job.name);
      if (list) list.push(buffer);
      else made.set(job.name, [buffer]);
    }
  };
  return { get: name => made.get(name), ready: Promise.all(Array.from({ length: AT_ONCE }, work)).then(() => {}) };
}
