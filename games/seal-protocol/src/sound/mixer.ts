// The desk: one pair of faders for each bus, the rooms' echoes, the way out that cannot clip, and the voices.
// Order of importance (bank.ts BUSES): a sound that matters pushes the others down for a moment and, when every voice
// is taken, takes one from the least important.
import { createRng } from '@engine/core/index.ts';
import { BUSES } from './bank.ts';
import type { Bank, Bus } from './bank.ts';
import { ECHO, impulse } from './echo.ts';
import { SOUNDS } from './names.ts';
import type { SoundName } from './names.ts';
import { ECHOES } from './space.ts';
import type { Echo, Heard } from './space.ts';

export const MAX_VOICES = 34; // one-shots together, the music's included
const BUS_VOICES: Record<Bus, number> = {
  alarm: 8,
  rite: 10,
  gun: 6,
  hit: 7,
  haunt: 7,
  foe: 9,
  ui: 6,
  step: 6,
  room: 5,
  music: 16,
};
const BUS_LEVEL: Record<Bus, number> = {
  alarm: 1,
  rite: 1,
  gun: 1,
  hit: 1,
  haunt: 1,
  foe: 1,
  ui: 1,
  step: 1,
  room: 1,
  music: 0.62,
};
// what a sound on this bus does to the others: the level they fall to, and how long (s)
const DUCK: Partial<Record<Bus, { to: Partial<Record<Bus, number>>; hold: number }>> = {
  alarm: {
    to: { gun: 0.72, hit: 0.7, haunt: 0.55, foe: 0.45, step: 0.35, room: 0.3, music: 0.4, rite: 0.75 },
    hold: 0.45,
  },
  gun: { to: { haunt: 0.75, foe: 0.8, step: 0.6, room: 0.35, music: 0.72, rite: 0.8 }, hold: 0.12 },
  rite: { to: { room: 0.5, step: 0.8, music: 0.8 }, hold: 0.8 },
};
const DUCK_IN = 0.008; // s, time constants
const DUCK_OUT = 0.28;
// the buses that a blow to the head makes dull
const DULLED = new Set<Bus>(['gun', 'hit', 'haunt', 'foe', 'step', 'room', 'music']);
const OPEN_HZ = 20000;
export const CEILING = 0.84; // -1.5 dB: the last stage never lets more through
export const KNEE = 0.5; // below this the last stage changes nothing
const TRIM = 0.72; // into the compressors
const LOOP_REST = 0.7; // s of silence after which a loop's nodes are let go
const SET_EVERY = 0.03; // s between two settings of a loop's place

export interface Spot {
  heard?: Heard; // where it is; in the middle of the head without it
  gain?: number;
  rate?: number;
  pan?: number;
  when?: number; // s from now
  at?: number; // the clock's time, instead of `when`
  long?: number; // s after which it is let go
  letGo?: number; // s: how slowly (a time constant)
  wet?: number; // times the recipe's own
}
export interface Loop {
  // tau: s the change takes
  set: (gain: number, s?: { heard?: Heard; rate?: number; tau?: number }) => void;
}
export interface Mixer {
  ac: BaseAudioContext;
  now: () => number;
  play: (name: SoundName, s?: Spot) => void;
  // the same, but not again within `gap` s of the last
  playApart: (gap: number, name: SoundName, s?: Spot) => void;
  loop: (name: SoundName) => Loop;
  echo: (kind: Echo, level: number) => void;
  dull: (hz: number, seconds: number) => void;
  fade: (bus: Bus, level: number, tau: number) => void;
  hush: () => void; // every loop fades and every voice still to come is dropped
  volume: (v: number) => void;
  hold: (on: boolean) => void;
  voices: () => number;
}

interface Voice {
  bus: Bus;
  start: number;
  end: number;
  source: AudioBufferSourceNode;
  out: GainNode;
}
interface Fader {
  dry: GainNode;
  wet: GainNode;
  level: number; // what `fade` asked for
  low: number; // what the ducking holds it to
  until: number;
}

// straight up to KNEE, then bending so that it only ever nears CEILING
export function limitCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = ((i - 2048) / 2048) * LIMIT_RANGE;
    const over = Math.abs(x) - KNEE;
    const room = CEILING - KNEE;
    curve[i] = over <= 0 ? x : Math.sign(x) * (KNEE + room * Math.tanh(over / room));
  }
  return curve;
}
const LIMIT_RANGE = 4; // the curve reads inputs up to this

export function createMixer(ac: BaseAudioContext, bank: Bank<SoundName>): Mixer {
  const rng = createRng(Math.floor(Math.random() * 2 ** 31)); // only which take is played
  const gainNode = (value: number, to?: AudioNode): GainNode => {
    const g = ac.createGain();
    g.gain.value = value;
    if (to) g.connect(to);
    return g;
  };
  const squeeze = (threshold: number, ratio: number, attack: number, release: number, knee: number) => {
    const c = ac.createDynamicsCompressor();
    c.threshold.value = threshold;
    c.ratio.value = ratio;
    c.attack.value = attack;
    c.release.value = release;
    c.knee.value = knee;
    return c;
  };
  // ---- the way out ----
  const loudness = gainNode(1, ac.destination);
  const pause = gainNode(1, loudness);
  const shaper = ac.createWaveShaper();
  shaper.curve = limitCurve();
  shaper.connect(pause);
  const intoCurve = gainNode(1 / LIMIT_RANGE, shaper);
  const limit = squeeze(-5, 16, 0.001, 0.09, 2);
  limit.connect(intoCurve);
  const glue = squeeze(-13, 2.5, 0.006, 0.22, 8);
  glue.connect(limit);
  const sum = gainNode(TRIM, glue);
  // rumble below what speakers can say only eats the headroom
  const cut = ac.createBiquadFilter();
  cut.type = 'highpass';
  cut.frequency.value = 28;
  cut.connect(sum);
  const dull = ac.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = OPEN_HZ;
  dull.connect(cut);
  // ---- the rooms ----
  const echoIn = gainNode(1);
  const sends = new Map<Echo, GainNode>();
  ECHOES.forEach((kind, i) => {
    const spec = ECHO[kind];
    const conv = ac.createConvolver();
    conv.normalize = false;
    conv.buffer = impulse(ac, spec, createRng(300 + i));
    conv.connect(gainNode(spec.level, dull));
    const send = gainNode(0, conv);
    echoIn.connect(send);
    sends.set(kind, send);
  });
  let echoNow = '';
  // ---- the faders ----
  const faders = {} as Record<Bus, Fader>; // filled for every bus right below
  for (const bus of BUSES) {
    faders[bus] = {
      dry: gainNode(BUS_LEVEL[bus], DULLED.has(bus) ? dull : cut),
      wet: gainNode(BUS_LEVEL[bus], echoIn),
      level: 1,
      low: 1,
      until: 0,
    };
  }
  const settle = (bus: Bus, target: number, at: number, tau: number): void => {
    const f = faders[bus];
    for (const param of [f.dry.gain, f.wet.gain]) param.setTargetAtTime(target * BUS_LEVEL[bus], at, tau);
  };
  const duck = (by: Bus, at: number): void => {
    const rule = DUCK[by];
    if (!rule) return;
    for (const [name, to] of Object.entries(rule.to)) {
      const bus = name as Bus; // the keys of DUCK's tables are buses
      const f = faders[bus];
      const low = at < f.until ? Math.min(f.low, to) : to;
      const until = Math.max(f.until, at + rule.hold);
      // the same dip, still open: only its end moves, and automatic fire asks for that ten times a second
      if (at < f.until && low === f.low && until - f.until < 0.03) continue;
      f.low = low;
      f.until = until;
      for (const param of [f.dry.gain, f.wet.gain]) param.cancelScheduledValues(at);
      settle(bus, low * f.level, at, DUCK_IN);
      settle(bus, f.level, until, DUCK_OUT);
    }
  };
  // ---- the voices ----
  let voices: Voice[] = [];
  const rank = (bus: Bus): number => BUSES.indexOf(bus);
  const drop = (v: Voice, now: number): void => {
    v.out.gain.cancelScheduledValues(now);
    v.out.gain.setTargetAtTime(0, now, 0.006);
    v.source.stop(now + 0.04);
    voices.splice(voices.indexOf(v), 1);
  };
  // room for one more on this bus, or false when everything playing matters more
  const makeRoom = (bus: Bus, now: number): boolean => {
    voices = voices.filter(v => v.end > now);
    const own = voices.filter(v => v.bus === bus);
    if (own.length >= BUS_VOICES[bus])
      drop(
        own.reduce((a, b) => (b.start < a.start ? b : a)),
        now,
      );
    if (voices.length < MAX_VOICES) return true;
    const least = voices.reduce((a, b) =>
      rank(b.bus) > rank(a.bus) || (b.bus === a.bus && b.start < a.start) ? b : a,
    );
    if (rank(least.bus) < rank(bus)) return false;
    drop(least, now);
    return true;
  };
  const panner = (h: Heard, model: PanningModelType): PannerNode => {
    const node = ac.createPanner();
    node.panningModel = model;
    node.rolloffFactor = 0; // the distance is in `gain`
    node.positionX.value = h.x;
    node.positionY.value = h.y;
    node.positionZ.value = h.z;
    return node;
  };
  const modelOf = (bus: Bus): PanningModelType => (bus === 'room' || bus === 'step' ? 'equalpower' : 'HRTF');

  const play: Mixer['play'] = (name, s = {}) => {
    const takes = bank.get(name);
    if (!takes) return;
    const recipe = SOUNDS[name];
    const now = ac.currentTime;
    const h = s.heard;
    const gain = recipe.level * (s.gain ?? 1) * (h?.gain ?? 1);
    if (gain < 0.0012 || !makeRoom(recipe.bus, now)) return;
    const at = Math.max(now, s.at ?? now + (s.when ?? 0));
    const rate = s.rate ?? 1;
    const buffer = takes[Math.floor(rng.next() * takes.length)];
    const source = ac.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const out = gainNode(gain);
    let head: AudioNode = source;
    if (h && h.lowpass < 15000) {
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = h.lowpass;
      head = head.connect(lp);
    }
    head.connect(out);
    const f = faders[recipe.bus];
    if (h) out.connect(panner(h, modelOf(recipe.bus))).connect(f.dry);
    else if (s.pan) {
      const pan = ac.createStereoPanner();
      pan.pan.value = s.pan;
      out.connect(pan).connect(f.dry);
    } else out.connect(f.dry);
    const wet = (recipe.wet ?? 0) * (s.wet ?? 1) * (h?.wet ?? 1);
    if (wet > 0) out.connect(gainNode(wet, f.wet));
    let end = at + buffer.duration / rate;
    const letGo = s.letGo ?? 0.05;
    if (s.long && s.long < buffer.duration / rate) {
      out.gain.setValueAtTime(gain, at + s.long);
      out.gain.setTargetAtTime(0, at + s.long, letGo);
      end = at + s.long + letGo * 7;
      source.start(at);
      source.stop(end);
    } else source.start(at);
    source.onended = () => out.disconnect();
    voices.push({ bus: recipe.bus, start: at, end, source, out });
    if (at - now < 0.02) duck(recipe.bus, at);
  };

  const loops: { stop: () => void }[] = [];
  const loop: Mixer['loop'] = name => {
    const recipe = SOUNDS[name];
    let live: {
      source: AudioBufferSourceNode;
      lp: BiquadFilterNode;
      out: GainNode;
      pan: PannerNode;
      wet: GainNode;
    } | null = null;
    let quietAt = 0;
    let setAt = -1;
    let was = 0;
    const stop = (): void => {
      live?.source.stop();
      live?.out.disconnect();
      live?.pan.disconnect();
      live = null;
    };
    const self: Loop = {
      set: (gain, s = {}) => {
        const now = ac.currentTime;
        const h = s.heard;
        const level = recipe.level * gain * (h?.gain ?? 1);
        const loud = level > 0.001;
        if (!live) {
          const buffer = bank.get(name)?.[0];
          if (!loud || !buffer) return;
          const source = ac.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          const lp = ac.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = h?.lowpass ?? OPEN_HZ;
          const out = gainNode(0);
          const pan = panner(
            h ?? { x: 0, y: 0, z: -1, far: 0, gain: 1, lowpass: OPEN_HZ, wet: 1 },
            h ? modelOf(recipe.bus) : 'equalpower',
          );
          const f = faders[recipe.bus];
          source.connect(lp).connect(out).connect(pan).connect(f.dry);
          const wet = gainNode((recipe.wet ?? 0) * (h?.wet ?? 1), f.wet);
          out.connect(wet);
          source.start(now, rng.next() * buffer.duration);
          live = { source, lp, out, pan, wet };
          setAt = -1;
        }
        if (loud) quietAt = now;
        else if (now - quietAt > LOOP_REST) {
          stop();
          return;
        }
        // a stop is always let through at once
        if (now - setAt < SET_EVERY && loud === was > 0.001) return;
        setAt = now;
        was = level;
        const tau = s.tau ?? 0.08;
        live.out.gain.setTargetAtTime(level, now, tau);
        if (s.rate) live.source.playbackRate.setTargetAtTime(s.rate, now, 0.1);
        if (h) {
          live.lp.frequency.setTargetAtTime(h.lowpass, now, 0.06);
          live.pan.positionX.setTargetAtTime(h.x, now, 0.04);
          live.pan.positionY.setTargetAtTime(h.y, now, 0.04);
          live.pan.positionZ.setTargetAtTime(h.z, now, 0.04);
          live.wet.gain.setTargetAtTime((recipe.wet ?? 0) * h.wet, now, 0.1);
        }
      },
    };
    loops.push({
      stop: () => {
        live?.out.gain.setTargetAtTime(0, ac.currentTime, 0.25);
        live?.source.stop(ac.currentTime + 2);
        live = null;
      },
    });
    return self;
  };

  const last = new Map<SoundName, number>();
  let pausing = 0; // counts the calls of `hold`, so that a late stop does not undo a resume
  return {
    ac,
    now: () => ac.currentTime,
    play,
    playApart: (gap, name, s) => {
      const now = ac.currentTime;
      if (now - (last.get(name) ?? -1e9) < gap) return;
      last.set(name, now);
      play(name, s);
    },
    loop,
    echo: (kind, level) => {
      const key = `${kind}${level.toFixed(2)}`;
      if (key === echoNow) return;
      echoNow = key;
      for (const [other, send] of sends) send.gain.setTargetAtTime(other === kind ? level : 0, ac.currentTime, 0.09);
    },
    dull: (hz, seconds) => {
      const now = ac.currentTime;
      dull.frequency.cancelScheduledValues(now);
      dull.frequency.setTargetAtTime(hz, now, 0.012);
      dull.frequency.setTargetAtTime(OPEN_HZ, now + seconds * 0.35, seconds * 0.4);
    },
    fade: (bus, level, tau) => {
      const f = faders[bus];
      if (f.level === level) return;
      f.level = level;
      const now = ac.currentTime;
      if (now >= f.until) settle(bus, level, now, tau);
      else settle(bus, level, f.until, tau);
    },
    hush: () => {
      const now = ac.currentTime;
      loops.forEach(l => l.stop());
      for (const v of voices.filter(one => one.start > now + 0.02)) drop(v, now);
    },
    volume: v => loudness.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), ac.currentTime, 0.02),
    hold: on => {
      const mine = ++pausing;
      if (!(ac instanceof AudioContext)) return;
      if (on) {
        pause.gain.setTargetAtTime(0, ac.currentTime, 0.02);
        setTimeout(() => {
          if (mine === pausing) void ac.suspend();
        }, 110);
      } else {
        void ac.resume();
        pause.gain.cancelScheduledValues(ac.currentTime);
        pause.gain.setTargetAtTime(1, ac.currentTime, 0.03);
      }
    },
    voices: () => voices.length,
  };
}
