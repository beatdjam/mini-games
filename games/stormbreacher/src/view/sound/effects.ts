// The sound effects: guns, steel, the shield and the things that blow up.
import { lookBetween } from '../../logic/dice.ts';
import { createNoiseBurst, createTone, hz } from './synth.ts';
import type { AudioGraph, Sound, SoundRuntime } from './types.ts';

export type Effects = Pick<
  Sound,
  | 'enemyGun'
  | 'rifle'
  | 'clang'
  | 'bigClang'
  | 'boom'
  | 'whistle'
  | 'step'
  | 'dash'
  | 'shieldUp'
  | 'shieldDown'
  | 'crit'
  | 'breach'
  | 'deny'
  | 'shatter'
  | 'man'
  | 'radio'
  | 'tick'
  | 'salvo'
  | 'volley'
  | 'good'
  | 'thunder'
  | 'charge'
  | 'shout'
>;

const GOOD_NOTES = [62, 69, 74, 78];
const BIG_CLANG_PARTIALS: [number, number][] = [
  [1, 0.4],
  [2.32, 0.2],
  [3.9, 0.12],
  [5.1, 0.07],
];

function isReady(runtime: SoundRuntime, key: string, gap: number): boolean {
  const graph = runtime.graph;
  if (!graph) return false;
  const t = graph.context.currentTime;
  const previous = runtime.last.get(key);
  if (previous && t - previous < gap) return false;
  runtime.last.set(key, t);
  return true;
}

function enemyGun(runtime: SoundRuntime, graph: AudioGraph, v: number, pan?: number): void {
  if (!isReady(runtime, 'eg', 0.045)) return;
  createNoiseBurst(graph, 'bandpass', 1100, 260, 0.09, 0.26 * v, { pan, q: 0.9, rev: v > 0.4 });
}

function rifle(runtime: SoundRuntime, graph: AudioGraph, pan?: number): void {
  if (isReady(runtime, 'rf', 0.07)) createNoiseBurst(graph, 'bandpass', 2600, 700, 0.07, 0.11, { pan });
}

function clang(runtime: SoundRuntime, graph: AudioGraph, k: number): void {
  if (!isReady(runtime, 'cl', 0.035)) return;
  const f = 420 * (1 + k * 1.5) * lookBetween(0.94, 1.06);
  createTone(graph, 'triangle', f, f * 0.97, 0.16 + k * 0.12, 0.13);
  createTone(graph, 'square', f * 2.76, f * 2.7, 0.06, 0.045);
  createNoiseBurst(graph, 'highpass', 3500, 2500, 0.03, 0.12);
}

function bigClang(_runtime: SoundRuntime, graph: AudioGraph): void {
  for (const [multiple, volume] of BIG_CLANG_PARTIALS) {
    createTone(graph, 'sine', 92 * multiple, 90 * multiple, 1.6, volume, { rev: true });
  }
  createNoiseBurst(graph, 'lowpass', 900, 60, 0.7, 0.8, { rev: true });
}

function boom(runtime: SoundRuntime, graph: AudioGraph, s: number, v: number, pan: number): void {
  if (!isReady(runtime, 'bm' + (s > 1.4), 0.05)) return;
  createNoiseBurst(graph, 'lowpass', 1500, 45, 0.55 + s * 0.35, 0.75 * v, { rev: true, pan });
  createTone(graph, 'sine', 95, 26, 0.45 + s * 0.25, 0.75 * v);
  createNoiseBurst(graph, 'bandpass', 2800, 500, 0.12, 0.25 * v, { pan });
}

function whistle(runtime: SoundRuntime, graph: AudioGraph, d: number): void {
  if (isReady(runtime, 'wh', 0.12)) createTone(graph, 'sine', 1700, 520, d, 0.045, { a: d * 0.4 });
}

function step(runtime: SoundRuntime, graph: AudioGraph): void {
  if (!isReady(runtime, 'st', 0.12)) return;
  createNoiseBurst(graph, 'lowpass', 260, 55, 0.17, 0.42);
  createTone(graph, 'sine', 62, 30, 0.13, 0.3);
  createNoiseBurst(graph, 'bandpass', 900, 500, 0.05, 0.05, { at: 0.02 });
}

function dash(graph: AudioGraph): void {
  createNoiseBurst(graph, 'bandpass', 420, 1900, 0.34, 0.55, { q: 0.7, a: 0.03 });
}

function shieldUp(graph: AudioGraph): void {
  createNoiseBurst(graph, 'bandpass', 700, 260, 0.14, 0.4);
  createTone(graph, 'square', 85, 58, 0.14, 0.16);
  createTone(graph, 'triangle', 520, 480, 0.2, 0.08, { at: 0.09 });
}

function shieldDown(graph: AudioGraph): void {
  createNoiseBurst(graph, 'bandpass', 500, 900, 0.12, 0.2);
}

function crit(runtime: SoundRuntime, graph: AudioGraph): void {
  if (isReady(runtime, 'cr', 0.13)) createTone(graph, 'square', 1240, 1240, 0.055, 0.07);
}

function breach(graph: AudioGraph, k: number): void {
  createNoiseBurst(graph, 'lowpass', 3200, 70, 1.1, 1.0, { rev: true });
  createTone(graph, 'sawtooth', 70 + k * 40, 24, 0.8, 0.5);
  createTone(graph, 'sine', 48, 22, 1.2, 0.95, { rev: true });
  createNoiseBurst(graph, 'bandpass', 700, 4200, 0.35, 0.5, { a: 0.02 });
}

function deny(runtime: SoundRuntime, graph: AudioGraph): void {
  createTone(graph, 'square', 130, 90, 0.2, 0.16);
  bigClang(runtime, graph);
}

function shatter(graph: AudioGraph): void {
  createNoiseBurst(graph, 'highpass', 2500, 900, 0.7, 0.6, { rev: true });
  for (let i = 0; i < 6; i++) {
    createTone(graph, 'triangle', lookBetween(700, 2300), lookBetween(300, 600), 0.3, 0.1, { at: i * 0.03 });
  }
}

function man(runtime: SoundRuntime, graph: AudioGraph): void {
  if (!isReady(runtime, 'mn', 0.2)) return;
  createTone(graph, 'sawtooth', lookBetween(230, 300), 120, 0.2, 0.06);
  createNoiseBurst(graph, 'bandpass', 900, 400, 0.14, 0.1);
}

function radio(graph: AudioGraph): void {
  createTone(graph, 'square', 1900, 1900, 0.03, 0.035);
  for (let i = 0; i < 9; i++) {
    createNoiseBurst(graph, 'bandpass', lookBetween(700, 1900), lookBetween(600, 1700), lookBetween(0.04, 0.09), 0.07, {
      q: 5,
      at: 0.05 + i * 0.075,
    });
  }
}

function tick(runtime: SoundRuntime, graph: AudioGraph): void {
  if (!isReady(runtime, 'or', 0.25)) return;
  createTone(graph, 'square', 1500, 1500, 0.03, 0.03);
  createTone(graph, 'square', 2000, 2000, 0.03, 0.03, { at: 0.05 });
}

function salvo(runtime: SoundRuntime, graph: AudioGraph): void {
  if (!isReady(runtime, 'sv', 1)) return;
  for (let i = 0; i < 3; i++) {
    createTone(graph, 'square', 620 + i * 140, 600 + i * 140, 0.07, 0.09, { at: i * 0.12 });
  }
}

function volley(graph: AudioGraph, k: number): void {
  createNoiseBurst(graph, 'lowpass', 1800, 260, 0.22 + k * 0.2, 0.3 + k * 0.3);
  createTone(graph, 'triangle', 130, 55, 0.2, 0.18 + k * 0.2);
}

function good(graph: AudioGraph): void {
  GOOD_NOTES.forEach((note, i) => {
    createTone(graph, 'triangle', hz(note), hz(note), 0.5, 0.12, { at: i * 0.07, rev: true });
  });
}

function thunder(graph: AudioGraph, v: number): void {
  createNoiseBurst(graph, 'lowpass', 420, 40, 3.2, 0.7 * v, { a: 0.06, rev: true });
  createNoiseBurst(graph, 'lowpass', 160, 40, 4, 0.5 * v, { a: 0.5 });
}

function charge(graph: AudioGraph, d: number): void {
  createTone(graph, 'sawtooth', 38, 210, d, 0.22, { a: d * 0.7, rev: true });
  createNoiseBurst(graph, 'bandpass', 180, 2400, d, 0.3, { a: d * 0.8, q: 3 });
}

function shout(graph: AudioGraph): void {
  for (let i = 0; i < 12; i++) {
    const f = lookBetween(150, 260);
    const at = lookBetween(0, 0.5);
    createTone(graph, 'sawtooth', f, f * lookBetween(1.1, 1.35), lookBetween(0.8, 1.5), 0.028, {
      a: 0.18,
      at,
      rev: true,
    });
  }
  createNoiseBurst(graph, 'bandpass', 650, 900, 1.6, 0.13, { a: 0.3, q: 1.4, rev: true });
}

export function createEffects(runtime: SoundRuntime): Effects {
  const graph = (): AudioGraph | undefined => runtime.graph;
  return {
    enemyGun(v, pan) {
      const g = graph();
      if (g) enemyGun(runtime, g, v, pan);
    },
    rifle(pan) {
      const g = graph();
      if (g) rifle(runtime, g, pan);
    },
    clang(k) {
      const g = graph();
      if (g) clang(runtime, g, k);
    },
    bigClang() {
      const g = graph();
      if (g) bigClang(runtime, g);
    },
    boom(s, v = 1, pan = 0) {
      const g = graph();
      if (g) boom(runtime, g, s, v, pan);
    },
    whistle(d) {
      const g = graph();
      if (g) whistle(runtime, g, d);
    },
    step() {
      const g = graph();
      if (g) step(runtime, g);
    },
    dash() {
      const g = graph();
      if (g) dash(g);
    },
    shieldUp() {
      const g = graph();
      if (g) shieldUp(g);
    },
    shieldDown() {
      const g = graph();
      if (g) shieldDown(g);
    },
    crit() {
      const g = graph();
      if (g) crit(runtime, g);
    },
    breach(k) {
      const g = graph();
      if (g) breach(g, k);
    },
    deny() {
      const g = graph();
      if (g) deny(runtime, g);
    },
    shatter() {
      const g = graph();
      if (g) shatter(g);
    },
    man() {
      const g = graph();
      if (g) man(runtime, g);
    },
    radio() {
      const g = graph();
      if (g) radio(g);
    },
    tick() {
      const g = graph();
      if (g) tick(runtime, g);
    },
    salvo() {
      const g = graph();
      if (g) salvo(runtime, g);
    },
    volley(k) {
      const g = graph();
      if (g) volley(g, k);
    },
    good() {
      const g = graph();
      if (g) good(g);
    },
    thunder(v) {
      const g = graph();
      if (g) thunder(g, v);
    },
    charge(d) {
      const g = graph();
      if (g) charge(g, d);
    },
    shout() {
      const g = graph();
      if (g) shout(g);
    },
  };
}
