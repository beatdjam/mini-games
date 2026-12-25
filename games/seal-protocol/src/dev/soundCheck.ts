// The sound in numbers: single sounds and whole scenes are played offline through the game's own mixer, and measured.
import type { KindId } from '../data/ids.ts';
import type { Game } from '../logic/types.ts';
import { createBank } from '../sound/bank.ts';
import type { Bank } from '../sound/bank.ts';
import { createRig } from '../sound/index.ts';
import { createMixer, KNEE, MAX_VOICES } from '../sound/mixer.ts';
import type { Mixer } from '../sound/mixer.ts';
import { SOUND_NAMES, SOUNDS } from '../sound/names.ts';
import type { SoundName } from '../sound/names.ts';
import type { SoundEvent } from '../sound/soon.ts';
import { heard } from '../sound/space.ts';
import { createFoe, createStage, standIn } from './soundStage.ts';

const RATE = 44100;
// a rendering stops only on the borders of its blocks of 128 samples; 768 is about 1/57 s
const FRAME = 768;
const PATIENCE = 40000; // ms: a rendering that takes longer has stopped
const BANDS = [60, 125, 250, 500, 1000, 2000, 4000, 8000];
const SETTLE = 0.3; // s: the compressors open slowly at the start of a rendering, which the game never hears
const db = (v: number): number => Math.round(200 * Math.log10(Math.max(1e-6, v))) / 10;

export interface Measure {
  peak: number; // dB
  loud: number; // dB: the loudest 50 ms, RMS
  mean: number; // dB: RMS of the whole
  long: number; // s until it is 40 dB under its loudest
  middle: number; // Hz: the middle of the spectrum's weight
  bands: number[]; // dB: BANDS, each an octave
  hot: number; // %: samples that the last stage bends
  jump: number; // the largest step between two samples
  side: number; // -1 all left .. 1 all right
}

function spectrum(d: Float32Array, from: number): { middle: number; bands: number[] } {
  const n = 8192;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = (d[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let size = 2; size <= n; size *= 2) {
    const turn = (-2 * Math.PI) / size;
    for (let i = 0; i < n; i += size)
      for (let k = 0; k < size / 2; k++) {
        const c = Math.cos(turn * k);
        const s = Math.sin(turn * k);
        const b = i + k + size / 2;
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[i + k] - x;
        im[b] = im[i + k] - y;
        re[i + k] += x;
        im[i + k] += y;
      }
  }
  let sum = 0;
  let weight = 0;
  const bands = BANDS.map(() => 0);
  for (let i = 1; i < n / 2; i++) {
    const hz = (i * RATE) / n;
    const power = re[i] ** 2 + im[i] ** 2;
    sum += power * Math.log2(hz);
    weight += power;
    const band = BANDS.findIndex(f => hz >= f / Math.SQRT2 && hz < f * Math.SQRT2);
    if (band >= 0) bands[band] += power;
  }
  return {
    middle: Math.round(2 ** (sum / Math.max(1e-12, weight))),
    bands: bands.map(b => db(Math.sqrt(b) / (n / 4))),
  };
}
export function measure(whole: AudioBuffer, from = 0, to = whole.duration): Measure {
  const last = Math.floor(to * RATE);
  const l = whole.getChannelData(0).subarray(0, last);
  const r = whole.numberOfChannels > 1 ? whole.getChannelData(1).subarray(0, last) : l;
  const start = Math.floor(from * RATE);
  const step = Math.floor(RATE * 0.05);
  const windows: number[] = [];
  let peak = 0;
  let jump = 0;
  let hot = 0;
  let left = 0;
  let right = 0;
  for (let i = start; i < l.length; i += step) {
    let power = 0;
    for (let k = i; k < Math.min(l.length, i + step); k++) {
      peak = Math.max(peak, Math.abs(l[k]), Math.abs(r[k]));
      if (Math.abs(l[k]) > KNEE) hot++;
      if (k > start) jump = Math.max(jump, Math.abs(l[k] - l[k - 1]));
      power += (l[k] ** 2 + r[k] ** 2) / 2;
      left += l[k] ** 2;
      right += r[k] ** 2;
    }
    windows.push(Math.sqrt(power / step));
  }
  const top = Math.max(...windows);
  const at = windows.indexOf(top);
  let end = windows.length - 1;
  while (end > 0 && windows[end] < top / 100) end--;
  return {
    peak: db(peak),
    loud: db(top),
    mean: db(Math.sqrt(windows.reduce((a, b) => a + b * b, 0) / windows.length)),
    long: Math.round((end + 1) * 5) / 100,
    ...spectrum(l, start + at * step),
    hot: Math.round((hot / (l.length - start)) * 10000) / 100,
    jump: Math.round(jump * 1000) / 1000,
    side: Math.round(((right - left) / Math.max(1e-12, right + left)) * 100) / 100,
  };
}

let bank: Bank<SoundName> | null = null;
export async function drawAll(): Promise<{ ms: number; megabytes: number }> {
  const from = performance.now();
  bank = createBank(SOUNDS, RATE);
  await bank.ready;
  const samples = SOUND_NAMES.flatMap(n => bank?.get(n) ?? []).reduce((sum, b) => sum + b.length, 0);
  return { ms: Math.round(performance.now() - from), megabytes: Math.round((samples * 4) / 1e5) / 10 };
}
const theBank = async (): Promise<Bank<SoundName>> => {
  if (!bank) await drawAll();
  return bank ?? createBank(SOUNDS, RATE);
};

// renders `seconds`; `frame` is called on every frame's border with the clock's time
export async function render(seconds: number, begin: (mix: Mixer) => (t: number, dt: number) => void) {
  const ready = await theBank();
  const ac = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const mix = createMixer(ac, ready);
  const frame = begin(mix);
  frame(0, 0);
  // an error in a frame ends the rendering with it: a context left suspended would never answer
  return new Promise<AudioBuffer>((resolve, reject) => {
    for (let at = FRAME; at < seconds * RATE; at += FRAME) {
      ac.suspend(at / RATE)
        .then(() => {
          frame(at / RATE, FRAME / RATE);
          return ac.resume();
        })
        .catch(reject);
    }
    setTimeout(() => reject(new Error(`a rendering of ${seconds} s did not end`)), PATIENCE);
    ac.startRendering().then(resolve, reject);
  });
}

export interface SceneResult extends Measure {
  name: string;
  voices: number; // the most together
  cpu: number; // ms for a frame, on average
  worst: number; // ms: the 99th of a hundred frames
}
export type Script = (g: Game, t: number, dt: number, emit: (e: SoundEvent) => void) => void;
export async function scene(
  name: string,
  kind: KindId,
  seconds: number,
  script: Script,
  from = 0,
): Promise<SceneResult> {
  let voices = 0;
  const costs: number[] = [];
  const buffer = await render(seconds, mix => {
    const g = createStage(kind);
    const rig = createRig(mix);
    return (t, dt) => {
      g.t = t;
      const start = performance.now();
      script(g, t, dt, e => rig.on(e, g));
      rig.update(g, dt);
      costs.push(performance.now() - start);
      voices = Math.max(voices, mix.voices());
    };
  });
  last = buffer;
  costs.sort((a, b) => a - b);
  return {
    name,
    ...measure(buffer, from),
    voices,
    cpu: Math.round((costs.reduce((a, b) => a + b, 0) / costs.length) * 1000) / 1000,
    worst: Math.round(costs[Math.floor(costs.length * 0.99)] * 1000) / 1000,
  };
}
export let last: AudioBuffer | null = null; // the scene rendered last, for playing it back

// Every sound alone, in the middle, through the whole desk. Many share one rendering, one after the other: a page that
// makes a context with its echoes for each of them stops after some dozens.
const TOGETHER = 16;
const APART = 0.5; // s between two of them
export async function eachSound(): Promise<(Measure & { name: string })[]> {
  const out: (Measure & { name: string })[] = [];
  for (let first = 0; first < SOUND_NAMES.length; first += TOGETHER) {
    let end = SETTLE;
    const slots = SOUND_NAMES.slice(first, first + TOGETHER).map(name => {
      const from = end;
      end += SOUNDS[name].len + APART;
      return { name, from, to: end - 0.1 };
    });
    const buffer = await render(end, mix => {
      const loops = slots.filter(s => SOUNDS[s.name].loop).map(s => ({ ...s, loop: mix.loop(s.name) }));
      return (t, dt) => {
        for (const s of loops) s.loop.set(t >= s.from && t < s.to - APART ? 1 : 0, { tau: 0.02 });
        for (const s of slots) if (!SOUNDS[s.name].loop && t >= s.from && t - dt < s.from) mix.play(s.name);
      };
    });
    for (const s of slots) out.push({ name: s.name, ...measure(buffer, s.from, s.to) });
  }
  return out;
}

// ---- the scenes ----
const every = (t: number, dt: number, gap: number, offset = 0): boolean =>
  t >= offset && Math.floor((t - offset) / gap) !== Math.floor((t - dt - offset) / gap);
const wallAt = { x: 0, y: 1.4, z: -9 };
export const SCENES: Record<string, { kind: KindId; seconds: number; from?: number; script: Script }> = {
  quiet: { kind: 'mikaeri', seconds: 14, script: () => {} },
  gunCorridor: {
    kind: 'mikaeri',
    seconds: 4,
    script: (g, t, dt, emit) => {
      if (t < 2 && every(t, dt, 0.1)) emit({ type: 'shot', ammo: 'ball', from: g.p, to: wallAt, hit: 'wall' });
    },
  },
  gunYard: {
    kind: 'mikaeri',
    seconds: 4,
    script: (g, t, dt, emit) => {
      standIn(g, 'yard');
      if (t < 2 && every(t, dt, 0.1)) emit({ type: 'shot', ammo: 'ball', from: g.p, to: wallAt, hit: 'wall' });
    },
  },
  fight: {
    kind: 'mikaeri',
    seconds: 10,
    script: (g, t, dt, emit) => {
      if (!g.foes.length)
        g.foes.push(createFoe(1, 'shade', 3, -1), createFoe(2, 'crawler', -4, 1), createFoe(3, 'veil', 6, 0));
      if (every(t, dt, 0.1) && t % 3 < 2)
        emit({ type: 'shot', ammo: 'salt', from: g.p, to: g.foes[0], hit: t % 1 < 0.2 ? 'head' : 'foe' });
      if (every(t, dt, 2.1, 0.7)) emit({ type: 'foe', what: 'wind', id: 1, at: g.foes[0] });
      if (every(t, dt, 2.1, 1.2)) emit({ type: 'foe', what: 'strike', id: 1, at: g.foes[0] });
      if (every(t, dt, 3, 2)) emit({ type: 'foe', what: 'dead', id: 2, at: g.foes[1] });
    },
  },
  chase: {
    kind: 'yobigoe',
    seconds: 14,
    from: 4,
    script: (g, t, dt, emit) => {
      g.p.sprinting = true;
      g.anomaly.state = 'hunt';
      g.anomaly.z = -6 + Math.sin(t);
      if (every(t, dt, 0.33)) emit({ type: 'step', at: { ...g.p }, loud: 13 });
    },
  },
  chant: {
    kind: 'hikui',
    seconds: 14,
    script: (g, t, _dt, emit) => {
      if (!g.altar) {
        g.altar = { x: 0, y: 0, z: -1, place: 'stage', chant: 0 };
        g.stage = 'seal';
        emit({ type: 'chant', on: true });
      }
      g.anomaly.state = 'bound';
      g.anomaly.z = -4;
      g.anomaly.bind = 100 - ((t * 12) % 100);
      g.p.doing = 'chant';
      g.altar.chant = Math.min(12, t);
    },
  },
  leave: {
    kind: 'hikui',
    seconds: 24,
    script: (g, t, dt, emit) => {
      g.anomaly.state = 'sealed';
      if (dt === 0) {
        emit({ type: 'anomaly', what: 'sealed' });
        g.stage = 'leave';
        emit({ type: 'stage', stage: 'leave' });
      }
      g.p.sprinting = true;
      if (t > 9 && every(t, dt, 0.33)) emit({ type: 'step', at: { ...g.p }, loud: 13 });
    },
  },
  out: {
    kind: 'hikui',
    seconds: 15,
    script: (g, _t, dt, emit) => {
      if (dt > 0) return;
      g.stage = 'out';
      emit({ type: 'stage', stage: 'out' });
    },
  },
  dead: {
    kind: 'hikui',
    seconds: 13,
    script: (g, _t, dt, emit) => {
      if (dt > 0) return;
      g.stage = 'dead';
      emit({ type: 'stage', stage: 'dead' });
    },
  },
  // everything there is, at the same time and close by
  worst: {
    kind: 'hikui',
    seconds: 12,
    script: (g, t, dt, emit) => {
      if (!g.foes.length)
        for (let i = 0; i < 8; i++) {
          g.foes.push(createFoe(i, (['shade', 'crawler', 'veil'] as const)[i % 3], Math.cos(i) * 2, Math.sin(i) * 2));
        }
      const a = g.anomaly;
      Object.assign(a, { state: 'hunt', x: 1, z: -1.5, charge: 1, wrath: 1 });
      g.altar = { x: 0, y: 0, z: -1, place: 'stage', chant: 11 };
      Object.assign(g.p, { doing: 'chant', sprinting: true, hp: 8 });
      g.stage = t > 6 ? 'leave' : 'seal';
      g.lit.corridor = true;
      if (dt === 0) emit({ type: 'chant', on: true });
      const ammo = (['ball', 'salt', 'iron', 'paper'] as const)[Math.floor(t * 2) % 4];
      if (every(t, dt, 0.075)) emit({ type: 'shot', ammo, from: g.p, to: g.foes[0], hit: 'head' });
      if (every(t, dt, 0.25)) emit({ type: 'step', at: { ...g.p }, loud: 13 });
      g.foes.forEach((f, i) => {
        (['wind', 'strike', 'dead', 'rise', 'reel'] as const).forEach((what, n) => {
          if (every(t, dt, 1, i * 0.11 + n * 0.19)) emit({ type: 'foe', what, id: f.id, at: f });
        });
      });
      (['hunt', 'strike', 'rage', 'bound', 'loose', 'sealed'] as const).forEach((what, n) => {
        if (every(t, dt, 2, n * 0.3)) emit({ type: 'anomaly', what });
      });
      if (every(t, dt, 0.8)) emit({ type: 'hurt', by: t % 2 < 1 ? 'anomaly' : 'veil', damage: 40, from: a });
      if (every(t, dt, 1.5)) emit({ type: 'wrong', slot: 'bind', was: 'salt' });
      if (every(t, dt, 1.1)) emit({ type: 'bell', answer: 1 });
    },
  },
};
export const runScene = (name: string): Promise<SceneResult> => {
  const s = SCENES[name];
  return scene(name, s.kind, s.seconds, s.script, s.from);
};

// ---- the questions the design asks ----
// how loud a sound is on its own, against another that is playing: the level of `name` in the octave it is strongest in,
// over the same octave of the rest (dB). Above 0 it stands out
export async function standsOut(name: SoundName, over: string, at = 3): Promise<number> {
  const s = SCENES[over];
  const seconds = at + Math.min(1, SOUNDS[name].len);
  const rest = await render(seconds, mix => {
    const g = createStage(s.kind);
    const rig = createRig(mix);
    return (t, dt) => {
      g.t = t;
      s.script(g, t, dt, e => rig.on(e, g));
      rig.update(g, dt);
      // all but silent: what the sound pushes down is pushed down here too
      if (t >= at && t - dt < at) mix.play(name, { gain: 0.003 / SOUNDS[name].level });
    };
  });
  const alone = await render(seconds, mix => (t, dt) => {
    if (t >= at && t - dt < at) mix.play(name);
  });
  const a = measure(alone, at);
  const b = measure(rest, at);
  const best = a.bands.indexOf(Math.max(...a.bands));
  return Math.round((a.bands[best] - b.bands[best]) * 10) / 10;
}
export async function bells(): Promise<{ answer: number; loud: number; long: number }[]> {
  const out: { answer: number; loud: number; long: number }[] = [];
  for (const answer of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    const buffer = await render(9, mix => {
      const g = createStage('hikui');
      const rig = createRig(mix);
      return (t, dt) => {
        if (dt === 0) rig.on({ type: 'bell', answer }, g);
        // only the echo of the corridor
        mix.echo('corridor', t < 0 ? 0 : 1);
      };
    });
    const m = measure(buffer, 1.6); // after the bell itself
    let end = buffer.length - 1;
    const d = buffer.getChannelData(0);
    while (end > 0 && Math.abs(d[end]) < 0.002) end--;
    out.push({ answer, loud: m.loud, long: Math.round((end / RATE) * 10) / 10 });
  }
  return out;
}
// one sound from places around the player: which side, how loud, how dull
export async function places(
  name: SoundName,
): Promise<{ where: string; side: number; loud: number; middle: number }[]> {
  const out: { where: string; side: number; loud: number; middle: number }[] = [];
  const spots: [string, number, number][] = [
    ['left 4 m', -4, 0],
    ['right 4 m', 4, 0],
    ['ahead 4 m', 12, -4],
    ['behind 4 m', 12, 4],
    ['right 12 m', 12, 0],
    ['behind one wall', -8, -5],
  ];
  for (const [where, x, z] of spots) {
    const g = createStage('hikui');
    // the open yard for the four sides, the corridor for the wall
    if (where !== 'behind one wall') standIn(g, 'yard');
    const at =
      where === 'behind one wall' ? { x, y: 0, z } : { x: where.includes('m') && z ? 0 : x, y: 0, z: g.p.z + z };
    const buffer = await render(SETTLE + SOUNDS[name].len + 0.2, mix => {
      mix.play(name, {
        when: SETTLE,
        heard: heard(g.school, g.p, at, SOUNDS[name].reach ?? 4),
        wet: 0,
      });
      return () => {};
    });
    const m = measure(buffer, SETTLE);
    out.push({ where, side: m.side, loud: m.loud, middle: m.middle });
  }
  return out;
}
// how fast mikaeri falls silent when it is seen: the level before, and 60 ms after (dB)
export async function mikaeriSeen(): Promise<{ before: number; after: number }> {
  const buffer = await render(3, mix => {
    const g = createStage('mikaeri');
    const rig = createRig(mix);
    g.stage = 'enter';
    return (t, dt) => {
      Object.assign(g.anomaly, { state: 'hunt', z: -5, x: Math.sin(t * 2) * 2, charge: t > 2 ? 1 : 0 });
      rig.update(g, dt);
      mix.echo('none', 0);
      mix.fade('music', 0, 0.001);
      mix.fade('room', 0, 0.001);
    };
  });
  const d = buffer.getChannelData(0);
  const level = (from: number, to: number): number => {
    let sum = 0;
    for (let i = Math.floor(from * RATE); i < to * RATE; i++) sum += d[i] ** 2;
    return db(Math.sqrt(sum / ((to - from) * RATE)));
  };
  return { before: level(1.5, 2), after: level(2.08, 2.5) };
}
export { MAX_VOICES };
