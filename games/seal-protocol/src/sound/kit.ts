// The parts every sound is drawn from: tones, noise, struck metal and wood, plucked strings and sung vowels.
// A recipe draws with these on an offline context; what comes out is kept as a buffer (bank.ts).
import type { Rng } from '@engine/core/index.ts';

const FLOOR = 0.0001; // where an exponential fade ends: silence, but not 0, which the ramp cannot reach

export interface Shape {
  at?: number; // s
  a?: number; // s: the rise
  hold?: number; // s at full level after the rise
  out?: AudioNode;
}
export interface ToneShape extends Shape {
  wave?: OscillatorType;
  to?: number; // Hz at the end of the slide
  slide?: number; // s the slide takes; the whole length without it
  lp?: number; // Hz: a lowpass on the tone
  vib?: [hz: number, cents: number];
  am?: [hz: number, depth: number];
}
export interface NoiseShape extends Shape {
  to?: number;
  q?: number;
  am?: [hz: number, depth: number];
}
export type Partial3 = readonly [ratio: number, gain: number, decay: number];
export type Vowel = 'a' | 'i' | 'u' | 'e' | 'o' | 'n';
export interface Sung extends Shape {
  dur: number;
  vol: number;
  pitch: readonly (readonly [t: number, hz: number])[];
  vowels: readonly (readonly [t: number, v: Vowel])[];
  size?: number; // 1 a man's throat; 1.18 a woman's: moves the formants
  breath?: number; // 0..1: air in the voice
  shake?: number; // cents of wander in the pitch
}
const FORMANTS: Record<Vowel, readonly [number, number, number]> = {
  a: [740, 1180, 2500],
  i: [290, 2150, 2900],
  u: [330, 1150, 2300],
  e: [480, 1850, 2500],
  o: [440, 800, 2450],
  n: [240, 950, 2100],
};
const FORMANT_GAIN = [1, 0.55, 0.22];
const FORMANT_Q = [7, 10, 12];

export interface Kit {
  ac: BaseAudioContext;
  out: AudioNode;
  rng: Rng;
  tone: (f: number, dur: number, vol: number, s?: ToneShape) => void;
  noise: (type: BiquadFilterType, f: number, dur: number, vol: number, s?: NoiseShape) => void;
  struck: (f: number, partials: readonly Partial3[], vol: number, at?: number, out?: AudioNode) => void;
  string: (f: number, dur: number, vol: number, at?: number, bright?: number) => void;
  sing: (s: Sung) => void;
  scatter: (count: number, from: number, to: number, each: (at: number, i: number) => void) => void;
  drive: (amount: number) => GainNode; // an input that is bent before it reaches the output
  filter: (type: BiquadFilterType, f: number, q?: number) => BiquadFilterNode;
}

export function noiseBuffer(ac: BaseAudioContext, rng: Rng): AudioBuffer {
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 2.7), ac.sampleRate);
  const d = buffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rng.next() * 2 - 1;
  return buffer;
}

export function createKit(ac: BaseAudioContext, out: AudioNode, rng: Rng, noiseBuf: AudioBuffer): Kit {
  const envelope = (vol: number, dur: number, s: Shape): GainNode => {
    const at = s.at ?? 0;
    const rise = Math.min(s.a ?? 0.0015, dur * 0.95);
    const hold = Math.min(s.hold ?? 0, dur - rise);
    const g = ac.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + rise);
    if (hold > 0) g.gain.setValueAtTime(vol, at + rise + hold);
    g.gain.exponentialRampToValueAtTime(FLOOR, at + dur);
    g.gain.linearRampToValueAtTime(0, at + dur + 0.004);
    g.connect(s.out ?? out);
    return g;
  };
  // the way into the envelope, through a beating gain when asked
  const beaten = (g: GainNode, dur: number, at: number, am?: [number, number]): AudioNode => {
    if (!am) return g;
    const beat = ac.createGain();
    beat.gain.value = 1 - am[1] / 2;
    const lfo = ac.createOscillator();
    lfo.frequency.value = am[0];
    const depth = ac.createGain();
    depth.gain.value = am[1] / 2;
    lfo.connect(depth).connect(beat.gain);
    lfo.start(at);
    lfo.stop(at + dur + 0.01);
    beat.connect(g);
    return beat;
  };
  const filter = (type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => {
    const node = ac.createBiquadFilter();
    node.type = type;
    node.frequency.value = f;
    node.Q.value = q;
    return node;
  };
  const wander = (target: AudioParam, hz: number, cents: number, from: number, dur: number): void => {
    const lfo = ac.createOscillator();
    lfo.frequency.value = hz;
    const depth = ac.createGain();
    depth.gain.value = cents;
    lfo.connect(depth).connect(target);
    lfo.start(from);
    lfo.stop(from + dur + 0.01);
  };
  const tone: Kit['tone'] = (f, dur, vol, s = {}) => {
    const at = s.at ?? 0;
    const o = ac.createOscillator();
    o.type = s.wave ?? 'sine';
    o.frequency.setValueAtTime(f, at);
    if (s.to) o.frequency.exponentialRampToValueAtTime(s.to, at + (s.slide ?? dur));
    if (s.vib) wander(o.detune, s.vib[0], s.vib[1], at, dur);
    const into = beaten(envelope(vol, dur, s), dur, at, s.am);
    if (s.lp) o.connect(filter('lowpass', s.lp)).connect(into);
    else o.connect(into);
    o.start(at);
    o.stop(at + dur + 0.01);
  };
  const noise: Kit['noise'] = (type, f, dur, vol, s = {}) => {
    const at = s.at ?? 0;
    const source = ac.createBufferSource();
    source.buffer = noiseBuf;
    source.loop = true;
    const band = filter(type, f, s.q);
    if (s.to) {
      band.frequency.setValueAtTime(f, at);
      band.frequency.exponentialRampToValueAtTime(s.to, at + dur);
    }
    source.connect(band).connect(beaten(envelope(vol, dur, s), dur, at, s.am));
    source.start(at, rng.next() * 2.5);
    source.stop(at + dur + 0.01);
  };
  const string: Kit['string'] = (f, dur, vol, at = 0, bright = 0.5) => {
    const length = Math.floor(ac.sampleRate * dur);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const d = buffer.getChannelData(0);
    const period = ac.sampleRate / f - 0.5; // the loop's averaging adds half a sample
    const whole = Math.floor(period);
    const part = period - whole;
    // plucked near the bridge: the burst minus itself a little later
    const burst = Array.from({ length: whole + 2 }, () => rng.next() * 2 - 1);
    const pick = Math.floor(whole * 0.13);
    const keep = 0.5 + 0.49 * bright;
    let dull = 0;
    for (let i = 0; i < length; i++) {
      if (i < burst.length) {
        dull += keep * (burst[i] - (burst[i - pick] ?? 0) - dull);
        d[i] = dull;
      } else {
        const a = d[i - whole] * (1 - part) + d[i - whole - 1] * part;
        const b = d[i - whole - 1] * (1 - part) + (d[i - whole - 2] ?? 0) * part;
        d[i] = 0.9985 * (a * 0.5 + b * 0.5);
      }
    }
    const source = ac.createBufferSource();
    source.buffer = buffer;
    source.connect(envelope(vol, dur, { at, a: 0.0005, hold: dur * 0.4 }));
    source.start(at);
  };
  const sing: Kit['sing'] = s => {
    const at = s.at ?? 0;
    const size = s.size ?? 1;
    const throat = ac.createGain();
    const cords = ac.createOscillator();
    cords.type = 'sawtooth';
    s.pitch.forEach(([t, hz], i) => {
      if (i === 0) cords.frequency.setValueAtTime(hz, at);
      else cords.frequency.exponentialRampToValueAtTime(hz, at + t);
    });
    const shake = s.shake ?? 14;
    wander(cords.detune, 5.1, shake, at, s.dur);
    wander(cords.detune, 1.7, shake * 0.8, at, s.dur);
    cords.connect(filter('lowpass', 1900, 0.3)).connect(throat);
    cords.start(at);
    cords.stop(at + s.dur + 0.01);
    if (s.breath) {
      const air = ac.createBufferSource();
      air.buffer = noiseBuf;
      air.loop = true;
      const level = ac.createGain();
      level.gain.value = s.breath * 0.8;
      air.connect(level).connect(throat);
      air.start(at, rng.next() * 2);
      air.stop(at + s.dur + 0.01);
    }
    const mouth = envelope(s.vol, s.dur, { a: 0.08, ...s });
    for (let n = 0; n < 3; n++) {
      const formant = filter('bandpass', FORMANTS[s.vowels[0][1]][n] * size, FORMANT_Q[n]);
      s.vowels.forEach(([t, v], i) => {
        const hz = FORMANTS[v][n] * size;
        if (i === 0) formant.frequency.setValueAtTime(hz, at);
        else formant.frequency.exponentialRampToValueAtTime(hz, at + t);
      });
      const level = ac.createGain();
      level.gain.value = FORMANT_GAIN[n] * 2;
      throat.connect(formant).connect(level).connect(mouth);
    }
  };
  return {
    ac,
    out,
    rng,
    tone,
    noise,
    string,
    sing,
    filter,
    struck: (f, partials, vol, at = 0, to) => {
      for (const [ratio, gain, decay] of partials) tone(f * ratio, decay, vol * gain, { at, a: 0.001, out: to });
    },
    scatter: (count, from, to, each) => {
      for (let i = 0; i < count; i++) each(from + (to - from) * rng.next(), i);
    },
    drive: amount => {
      const input = ac.createGain();
      input.gain.value = amount;
      const bend = ac.createWaveShaper();
      bend.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 3));
      bend.oversample = '2x';
      input.connect(bend).connect(out);
      return input;
    },
  };
}
