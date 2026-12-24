// The score: D minor at 126 bpm. level 0 = storm only, 1 = pulse, 2 = drums, 3 = full, 4 = dawn (D major).
import { createMusicVoice, createNoiseBurst, createTone } from './synth.ts';
import type { AudioGraph, SoundRuntime } from './types.ts';

const STEP = 60 / 126 / 4;

const MINOR_BARS: number[][] = [
  [38, 62, 65, 69],
  [34, 58, 62, 65],
  [41, 60, 65, 69],
  [36, 60, 64, 67],
];
const MAJOR_BARS: number[][] = [
  [38, 62, 66, 69],
  [43, 62, 67, 71],
  [45, 61, 64, 69],
  [38, 62, 66, 74],
];
const MELODY = [
  74, 0, 0, 72, 0, 0, 69, 0, 70, 0, 0, 69, 0, 0, 65, 0, 69, 0, 0, 67, 0, 0, 65, 0, 64, 0, 0, 65, 0, 64, 60, 0,
];
const DAWN_MELODY = [
  74, 0, 0, 0, 78, 0, 0, 0, 81, 0, 0, 79, 78, 0, 76, 0, 76, 0, 0, 0, 78, 0, 76, 0, 74, 0, 0, 0, 0, 0, 0, 0,
];

function scheduleHarmony(graph: AudioGraph, level: number, s: number, chord: number[], beat: number): void {
  if (level < 1) return;
  if (s % 2 === 0) {
    const note = chord[0] - (s % 8 === 6 ? 0 : 12) + (s % 8 === 6 ? 7 : 0);
    createMusicVoice(graph, 'sawtooth', note, beat, STEP * 1.6, level >= 2 ? 0.12 : 0.08, 0.005, 420 + level * 160);
  }
  if (s === 0) {
    for (const note of chord.slice(1)) {
      createMusicVoice(graph, 'sawtooth', note - 12, beat, STEP * 16, 0.028 + level * 0.006, 0.4, 700 + level * 260);
      if (level >= 3) {
        createMusicVoice(graph, 'sawtooth', note, beat, STEP * 16, 0.022, 0.5, 1700);
      }
    }
  }
}

function scheduleDrums(graph: AudioGraph, level: number, s: number, bar: number, at: number): void {
  if (level < 2 || level >= 4) return;
  if (s === 0 || s === 6 || s === 10) {
    createTone(graph, 'sine', 120, 40, 0.24, 0.5, { at, bus: graph.music });
    createNoiseBurst(graph, 'lowpass', 400, 90, 0.12, 0.3, { at, bus: graph.music });
  }
  if (s === 4 || s === 12) {
    createNoiseBurst(graph, 'bandpass', 1500, 700, 0.17, 0.34, { at, bus: graph.music, rev: true });
    createTone(graph, 'triangle', 190, 110, 0.11, 0.25, { at, bus: graph.music });
  }
  if (level >= 3 && s % 2) {
    createNoiseBurst(graph, 'highpass', 7000, 6000, 0.03, 0.09, { at, bus: graph.music });
  }
  if (bar === 3 && s > 11) {
    createTone(graph, 'sine', 170 - s * 5, 60, 0.14, 0.32, { at, bus: graph.music });
  }
}

function scheduleDawn(graph: AudioGraph, level: number, s: number, at: number): void {
  if (level !== 4 || s % 8 !== 0) return;
  createTone(graph, 'sine', 88, 38, 0.4, 0.4, { at, bus: graph.music });
}

function scheduleMelody(graph: AudioGraph, level: number, stepIndex: number, beat: number): void {
  if (level < 3) return;
  const note = (level === 4 ? DAWN_MELODY : MELODY)[stepIndex % 32];
  if (!note) return;
  createMusicVoice(graph, 'square', note - 12, beat, STEP * 3.4, 0.05, 0.03, 1500);
  createMusicVoice(graph, 'sawtooth', note, beat, STEP * 3.4, level === 4 ? 0.055 : 0.035, 0.05, 2300);
}

export interface Score {
  reset(startTime: number): void;
  advance(level: number): void;
}

export function createScore(runtime: SoundRuntime): Score {
  let beat = 0;
  let stepIndex = 0;
  return {
    reset(startTime) {
      beat = startTime;
    },
    advance(level) {
      const graph = runtime.graph;
      if (!graph || graph.context.state !== 'running') return;
      while (beat < graph.context.currentTime + 0.18) {
        const s = stepIndex % 16;
        const bar = Math.floor(stepIndex / 16) % 4;
        const chord = (level === 4 ? MAJOR_BARS : MINOR_BARS)[bar];
        const at = beat - graph.context.currentTime;
        scheduleHarmony(graph, level, s, chord, beat);
        scheduleDrums(graph, level, s, bar, at);
        scheduleDawn(graph, level, s, at);
        scheduleMelody(graph, level, stepIndex, beat);
        beat += STEP;
        stepIndex++;
      }
    },
  };
}
