// All sound is synthesised: guns, steel, storm and a score that follows the fight.
import { createEffects } from './sound/effects.ts';
import { createScore } from './sound/score.ts';
import { createGraph, createLoop } from './sound/synth.ts';
import type { Sound, SoundRuntime } from './sound/types.ts';

export type { Sound } from './sound/types.ts';

export function makeAudio(): Sound {
  const runtime: SoundRuntime = { graph: undefined, last: new Map() };
  const score = createScore(runtime);
  const effects = createEffects(runtime);

  const sound: Sound = {
    on: false,
    vol: 0.8,
    level: 0,
    start() {
      const existing = runtime.graph;
      if (existing) {
        existing.context.resume();
        return;
      }
      const graph = createGraph(sound.vol);
      if (!graph) return;
      runtime.graph = graph;
      sound.on = true;
      sound.rainBed = createLoop(graph.context, graph.noise, graph.output, 'highpass', 2600, 0.3, 0.035);
      sound.seaBed = createLoop(graph.context, graph.noise, graph.output, 'lowpass', 260, 0.4, 0.13);
      sound.hum = createLoop(graph.context, graph.noise, graph.output, 'bandpass', 95, 7, 0);
      score.reset(graph.context.currentTime + 0.1);
      setInterval(() => score.advance(sound.level), 60);
    },
    hold(h) {
      const graph = runtime.graph;
      if (!graph) return;
      if (h) {
        graph.context.suspend();
      } else {
        graph.context.resume();
      }
    },
    mute(m) {
      const graph = runtime.graph;
      if (graph) graph.output.gain.value = m ? 0 : sound.vol;
    },
    ...effects,
  };
  return sound;
}
