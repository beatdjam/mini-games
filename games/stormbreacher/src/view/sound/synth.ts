// The audio building blocks: the output graph, short tones and noise bursts, and the music voice.
import { clamp } from '../../logic/math.ts';
import { lookBetween, lookRoll } from '../../logic/dice.ts';
import type { AudioBed, AudioGraph, NoiseOptions, ToneOptions } from './types.ts';

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export function hz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

function applyEnvelope(gain: GainNode, t: number, attack: number, decay: number, peak: number): void {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

export function createLoop(
  context: AudioContext,
  buffer: AudioBuffer,
  destination: AudioNode,
  type: BiquadFilterType,
  frequency: number,
  q: number,
  level: number,
): AudioBed {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const gain = context.createGain();
  gain.gain.value = level;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start();
  return { filter, gain };
}

export function createNoiseBurst(
  graph: AudioGraph,
  type: BiquadFilterType,
  f0: number,
  f1: number,
  duration: number,
  volume: number,
  options: NoiseOptions = {},
): void {
  const { context } = graph;
  const t = context.currentTime + (options.at || 0);
  const source = context.createBufferSource();
  source.buffer = graph.noise;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = options.q ?? 0.8;
  filter.frequency.setValueAtTime(f0, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duration);
  const gain = context.createGain();
  applyEnvelope(gain, t, options.a ?? 0.002, duration, volume);
  source.connect(filter);
  filter.connect(gain);
  let end: AudioNode = gain;
  if (context.createStereoPanner) {
    const panner = context.createStereoPanner();
    panner.pan.value = clamp(options.pan || 0, -1, 1);
    gain.connect(panner);
    end = panner;
  }
  end.connect(options.bus || graph.sfx);
  if (options.rev) end.connect(graph.reverb);
  source.start(t, lookRoll() * 1.5, duration + 0.1);
}

export function createTone(
  graph: AudioGraph,
  type: OscillatorType,
  f0: number,
  f1: number,
  duration: number,
  volume: number,
  options: ToneOptions = {},
): void {
  const { context } = graph;
  const t = context.currentTime + (options.at || 0);
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(f0, t);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + duration);
  const gain = context.createGain();
  applyEnvelope(gain, t, options.a ?? 0.002, duration, volume);
  oscillator.connect(gain);
  gain.connect(options.bus || graph.sfx);
  if (options.rev) gain.connect(graph.reverb);
  oscillator.start(t);
  oscillator.stop(t + duration + 0.1);
}

export function createMusicVoice(
  graph: AudioGraph,
  type: OscillatorType,
  note: number,
  t: number,
  duration: number,
  volume: number,
  attack = 0.01,
  cutoff = 1800,
): void {
  const oscillator = graph.context.createOscillator();
  const gain = graph.context.createGain();
  const filter = graph.context.createBiquadFilter();
  oscillator.type = type;
  oscillator.frequency.value = hz(note);
  oscillator.detune.value = lookBetween(-7, 7);
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(volume, t + attack);
  gain.gain.setValueAtTime(volume, t + Math.max(attack, duration - 0.08));
  gain.gain.linearRampToValueAtTime(0.0001, t + duration);
  oscillator.connect(filter);
  filter.connect(gain);
  gain.connect(graph.music);
  gain.connect(graph.reverb);
  oscillator.start(t);
  oscillator.stop(t + duration + 0.05);
}

export function createGraph(volume: number): AudioGraph | undefined {
  const Constructor = window.AudioContext || window.webkitAudioContext;
  if (!Constructor) return undefined;
  const context = new Constructor();
  const output = context.createGain();
  output.gain.value = volume;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.004;
  output.connect(compressor);
  compressor.connect(context.destination);

  const sfx = context.createGain();
  sfx.gain.value = 0.9;
  sfx.connect(output);
  const music = context.createGain();
  music.gain.value = 0.5;
  music.connect(output);

  const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const noiseData = noise.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) noiseData[i] = lookRoll() * 2 - 1;

  const impulse = context.createBuffer(2, context.sampleRate * 2.4, context.sampleRate);
  for (let c = 0; c < 2; c++) {
    const channel = impulse.getChannelData(c);
    for (let i = 0; i < channel.length; i++) {
      channel[i] = (lookRoll() * 2 - 1) * (1 - i / channel.length) ** 3.2;
    }
  }
  const reverb = context.createConvolver();
  reverb.buffer = impulse;
  const reverbGain = context.createGain();
  reverbGain.gain.value = 0.32;
  reverb.connect(reverbGain);
  reverbGain.connect(output);

  return { context, output, sfx, music, reverb, noise };
}
