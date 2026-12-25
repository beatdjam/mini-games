// The rooms' answers: one impulse for each kind of room, made from its early reflections and a tail that darkens.
import type { Rng } from '@engine/core/index.ts';
import type { ECHOES } from './space.ts';

type EchoKind = (typeof ECHOES)[number];
export interface EchoSpec {
  tail: number; // s until the tail is 60 dB down
  before: number; // s until the first reflection
  slaps: number; // reflections before the tail
  spacing: number; // s between them: long and even in a corridor, which makes it flutter
  bright: number; // 0..1: what the walls leave of the top (tiles much, wood and cloth little)
  level: number;
}
export const ECHO: Record<EchoKind, EchoSpec> = {
  corridor: { tail: 2.1, before: 0.011, slaps: 9, spacing: 0.021, bright: 0.42, level: 0.85 },
  class: { tail: 0.55, before: 0.008, slaps: 6, spacing: 0.009, bright: 0.3, level: 0.75 },
  tile: { tail: 0.95, before: 0.004, slaps: 7, spacing: 0.006, bright: 0.75, level: 0.8 },
  stairs: { tail: 1.6, before: 0.007, slaps: 8, spacing: 0.013, bright: 0.5, level: 0.85 },
  gym: { tail: 3.2, before: 0.034, slaps: 7, spacing: 0.031, bright: 0.32, level: 1 },
};

export function impulse(ac: BaseAudioContext, spec: EchoSpec, rng: Rng): AudioBuffer {
  const rate = ac.sampleRate;
  const length = Math.ceil(rate * spec.tail * 1.1);
  const buffer = ac.createBuffer(2, length, rate);
  for (let side = 0; side < 2; side++) {
    const d = buffer.getChannelData(side);
    const fall = Math.log(1000) / (spec.tail * rate);
    const from = Math.floor(spec.before * rate);
    let low = 0;
    let energy = 0;
    for (let i = from; i < length; i++) {
      const age = (i - from) / (length - from);
      // the top dies first
      const open = 0.03 + spec.bright * 0.85 * (1 - age) ** 2.5;
      low += open * (rng.next() * 2 - 1 - low);
      d[i] = (low / Math.sqrt(open)) * Math.exp(-(i - from) * fall) * Math.min(1, (i - from) / (rate * 0.02));
      energy += d[i] * d[i];
    }
    // every room's tail holds the same energy, so that `level` alone says how loud it is
    const even = 0.5 / Math.sqrt(energy);
    for (let i = from; i < length; i++) d[i] *= even;
    for (let n = 0; n < spec.slaps; n++) {
      const at = from + Math.floor((n + (rng.next() - 0.5) * 0.35) * spec.spacing * rate + side * 11);
      const width = 3 + Math.floor((1 - spec.bright) * 14);
      const gain = ((n % 2 === side ? 0.3 : 0.17) * 0.78 ** n * (rng.next() < 0.5 ? -1 : 1)) / width;
      for (let i = 0; i < width; i++) if (at + i >= 0 && at + i < length) d[at + i] += gain * 2.2;
    }
  }
  return buffer;
}
