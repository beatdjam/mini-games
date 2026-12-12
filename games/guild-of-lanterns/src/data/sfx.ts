// The game's sound effects: the engine's synth recipes (engine/src/audio/audio.ts) and the values they read.
// Every value is provisional (仮): the sounds are tuned by listening, so the numbers live here and the recipes only
// name them.
import {
  SFX,
  audioNow,
  playHeldLayers,
  playLayers,
  sfx,
  sfxLayers,
  type HeldHandle,
  type Layer,
} from '@engine/audio/index.ts';
import type { Element } from './types.ts';

export type SfxName =
  | 'gl.hitSword'
  | 'gl.hitArrow'
  | 'gl.hitMagic'
  | 'gl.hitFire'
  | 'gl.hitWater'
  | 'gl.hitWind'
  | 'gl.hitEarth'
  | 'gl.hitLight'
  | 'gl.strong'
  | 'gl.crit'
  | 'gl.miss'
  | 'gl.heavyBlow'
  | 'gl.trip'
  | 'gl.assault'
  | 'gl.taunt'
  | 'gl.coverFront'
  | 'gl.aimedShot'
  | 'gl.doubleShot'
  | 'gl.interruptShot'
  | 'gl.slowArrow'
  | 'gl.aoe'
  | 'gl.guard'
  | 'gl.heal'
  | 'gl.prayer'
  | 'gl.purify'
  | 'gl.cast'
  | 'gl.castStop'
  | 'gl.takeoff'
  | 'gl.land'
  | 'gl.step'
  | 'gl.allyDown'
  | 'gl.enemyDown'
  | 'gl.win'
  | 'gl.lose'
  | 'gl.timeout'
  | 'gl.conquest'
  | 'gl.recruit'
  | 'gl.skillOpen'
  | 'gl.floorClear'
  | 'gl.retreat'
  | 'gl.wipe'
  | 'gl.diveReturn'
  | 'gl.button'
  | 'gl.tab'
  | 'gl.chip'
  | 'gl.rowMove'
  | 'gl.disabled';

export interface SoundSettings {
  sfx: number; // effects volume, 0..1
  bgm: number; // music volume, 0..1 (the music itself follows in another task)
  muted: boolean; // both buses at 0 while the settings keep their values
}

// The first sound settings: quiet enough to leave the game's voice in front (provisional, 仮).
export const SOUND_DEFAULT: SoundSettings = { sfx: 0.5, bgm: 0.3, muted: false };

// How long a repeated effect waits before it may sound again (ms), so a busy step does not stack the same voice.
export const SFX_GAP: Record<SfxName, number> = {
  'gl.hitSword': 45,
  'gl.hitArrow': 45,
  'gl.hitMagic': 55,
  'gl.hitFire': 55,
  'gl.hitWater': 55,
  'gl.hitWind': 55,
  'gl.hitEarth': 55,
  'gl.hitLight': 55,
  'gl.strong': 70,
  'gl.crit': 70,
  'gl.miss': 90,
  'gl.heavyBlow': 90,
  'gl.trip': 90,
  'gl.assault': 90,
  'gl.taunt': 140,
  'gl.coverFront': 120,
  'gl.aimedShot': 90,
  'gl.doubleShot': 90,
  'gl.interruptShot': 90,
  'gl.slowArrow': 90,
  'gl.aoe': 140,
  'gl.guard': 140,
  'gl.heal': 120,
  'gl.prayer': 180,
  'gl.purify': 120,
  'gl.cast': 240,
  'gl.castStop': 120,
  'gl.takeoff': 240,
  'gl.land': 180,
  'gl.step': 90,
  'gl.allyDown': 260,
  'gl.enemyDown': 120,
  'gl.win': 600,
  'gl.lose': 600,
  'gl.timeout': 600,
  'gl.conquest': 700,
  'gl.recruit': 600,
  'gl.skillOpen': 500,
  'gl.floorClear': 350,
  'gl.retreat': 400,
  'gl.wipe': 600,
  'gl.diveReturn': 500,
  'gl.button': 35,
  'gl.tab': 35,
  'gl.chip': 35,
  'gl.rowMove': 45,
  'gl.disabled': 120,
};

// All values are provisional (仮). rewardDelayMs is the UI beat between reward sounds.
export const SFX_TUNE = {
  rewardDelayMs: 450,
} as const;

// The room every sound of the game passes through (provisional, 仮): a short, dark reverb made from a synthesized
// impulse, and a light compressor on the master.
export const SOUND_ROOM = {
  seconds: 1.6, // 仮; s; an exponentially decaying noise impulse
  decay: 2.6, // 仮
  damping: 6000, // 仮; Hz, lowpass on the wet return
  wet: 0.32, // 仮
  musicSend: 0.22, // 仮
} as const;
// The room send of the rebuilt sounds (仮): the recipe's wet per sound, on every layer of that sound.
export const SOUND_WET = {
  sword: 0.18,
  element: 0.3,
  win: 0.3,
  lose: 0.3,
  heal: 0.35,
  downAlly: 0.35,
  conquest: 0.35,
  return: 0.35,
} as const;

// The screen's short tones (provisional, 仮): one sine (or a triangle when it cannot be pressed), all peaks inside
// the recipe's 0.10..0.15 band. The row move is the one slide.
export const SFX_UI = {
  button: { hz: 660, dur: 0.05, tau: 0.02, peak: 0.12 },
  tab: { hz: 520, dur: 0.05, tau: 0.02, peak: 0.12 },
  chip: { hz: 780, dur: 0.04, tau: 0.015, peak: 0.12 },
  row: { from: 520, to: 780, dur: 0.07, tau: 0.015, peak: 0.12 },
  disabled: { hz: 180, dur: 0.07, tau: 0.03, peak: 0.12, lowpass: 900 },
} as const;

// How a named sound becomes a weak-point or critical hit (provisional, 仮): the recipe's own table, every peak up by
// the same factor and every layer longer, with one low sine added. No new sound is written.
export const SFX_ACCENT = {
  lowHz: 90,
  lowTau: 0.08,
  lowPeak: 0.35,
  peakMul: 1.3,
  durMul: 1.5,
} as const;
export type AccentKind = 'strong' | 'crit';

// The cast's held rise: stopped by stopCast, which also plays the stop sound (provisional, 仮).
const CAST_AUTO_STOP_SEC = 3; // 仮; the audition page lets the held cast sound this long

const note = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const G2 = note(43);
const B2 = note(47);
const D2 = note(38);
const D3 = note(50);
const F3 = note(53);
const A2 = note(45);
const A3 = note(57);
const G3 = note(55);
const AS3 = note(58); // B♭3
const C4 = note(60);
const D4 = note(62);
const E4 = note(64);
const F4 = note(65);
const FS4 = note(66); // F♯4
const G4 = note(67);
const A4 = note(69);
const BB3 = 466.16; // the recipe's B♭3: the one note deliberately outside D dorian
const D5 = note(74);
const F5 = note(77);
const A5 = note(81);
const D6 = note(86);

function bell(freq: number, start: number, tau: number, peak: number, dur: number, reverb: number): Layer {
  return {
    type: 'fm',
    pitch: { from: freq },
    fm: { ratio: 3.5, amount: freq * 0.5 },
    gain: { peak, attack: 0.002, decayTau: tau },
    start,
    dur,
    reverb,
  };
}
function pad(notes: readonly number[], start: number, dur: number, peak: number, reverb: number): Layer {
  return {
    type: 'sine',
    partials: notes.map(from => ({ from, gain: 1 / notes.length })),
    gain: { peak, attack: 0.2, decayTau: dur * 0.8 },
    start,
    dur,
    reverb,
  };
}
function ks(freq: number, start: number, peak: number, reverb: number): Layer {
  return { type: 'ks', pitch: { from: freq }, gain: { peak }, start, dur: 1, reverb };
}
function offset(layers: readonly Layer[], by: number): Layer[] {
  return layers.map(layer => ({ ...layer, start: (layer.start ?? 0) + by }));
}
function scalePeak(layers: readonly Layer[], mul: number): Layer[] {
  return layers.map(layer => ({ ...layer, gain: { ...layer.gain, peak: layer.gain.peak * mul } }));
}
function stretch(layers: readonly Layer[], durMul: number, noiseMul: number): Layer[] {
  return layers.map(layer => ({
    ...layer,
    dur: layer.dur * durMul,
    gain: layer.type === 'noise' ? { ...layer.gain, peak: layer.gain.peak * noiseMul } : { ...layer.gain },
  }));
}
export function strongHit(base: readonly Layer[]): Layer[] {
  const total = Math.max(...base.map(layer => (layer.start ?? 0) + layer.dur)) * SFX_ACCENT.durMul;
  return [
    ...base.map(layer => ({
      ...layer,
      dur: layer.dur * SFX_ACCENT.durMul,
      gain: { ...layer.gain, peak: layer.gain.peak * SFX_ACCENT.peakMul },
    })),
    {
      type: 'sine',
      pitch: { from: SFX_ACCENT.lowHz },
      gain: { peak: SFX_ACCENT.lowPeak, attack: 0.002, decayTau: SFX_ACCENT.lowTau },
      dur: total,
      reverb: 0,
    },
  ];
}

// One layer of a rebuilt sound: the engine's recipe row (type, filter, pitch, gain, start, dur, reverb).
export type SoundLayer = Layer;

// The fire row of the recipe and its colour changes (provisional, 仮). A row changes the swelling noise, the swell pad
// and the sparkles; the water swaps the crackles for three drops and the earth swaps the sparkles for one low sine.
export interface ElementVoice {
  pad: readonly number[]; // Hz; the swell pad's chord, the root carrying the element
  lowpass: number; // Hz
  sparkle: readonly [number, number, number] | null; // Hz; null: one low sine instead
  sparkleTau: number; // s
  wet: number; // 0..1
  noise: 'lowpass' | 'bandpass'; // the swell's filter
  drops: boolean; // water's three falling drops in place of the crackles
  total: number; // s
}
export const ELEMENT_VOICES: Record<Exclude<Element, 'dark'>, ElementVoice> = {
  fire: {
    pad: [D3, F3, A3], // Dm
    lowpass: 900,
    sparkle: [587, 880, 1175],
    sparkleTau: 0.05,
    wet: SOUND_WET.element,
    noise: 'lowpass',
    drops: false,
    total: 1.1,
  },
  water: {
    pad: [G3, AS3, D4], // Gm
    lowpass: 600,
    sparkle: [784, 988, 1175],
    sparkleTau: 0.05,
    wet: SOUND_WET.element,
    noise: 'lowpass',
    drops: true,
    total: 1.1,
  },
  wind: {
    pad: [C4, E4, G4], // C
    lowpass: 1400,
    sparkle: [880, 1175, 1568],
    sparkleTau: 0.05,
    wet: SOUND_WET.element,
    noise: 'bandpass',
    drops: false,
    total: 1.1,
  },
  earth: {
    pad: [G2, B2, D3], // G
    lowpass: 450,
    sparkle: null,
    sparkleTau: 0.05,
    wet: SOUND_WET.element,
    noise: 'lowpass',
    drops: false,
    total: 0.8,
  },
  light: {
    pad: [D4, FS4, A4], // D
    lowpass: 2000,
    sparkle: [1175, 1568, 2093],
    sparkleTau: 0.16,
    wet: 0.4,
    noise: 'lowpass',
    drops: false,
    total: 1.1,
  },
};
// Where the three sparkles of the magic sound begin after the swell (provisional, 仮).
const SPARKLE_AT = [0.65, 0.76, 0.88] as const;
// The recipe's five layers (provisional, 仮): the swell, the crackles (or the water's drops), the pad chord, the
// three sparkles (or the earth's low sine) and the low body. No layer moves its pitch; the motion stays in the noise.
function elementLayers(v: ElementVoice): Layer[] {
  const wet = v.wet;
  const swell: Layer = {
    type: 'noise',
    filter:
      v.noise === 'bandpass'
        ? { kind: 'bandpass', from: v.lowpass / 2, to: v.lowpass * 1.5 }
        : { kind: 'lowpass', from: v.lowpass },
    gain: { peak: 0.95, attack: 0.18, decayAt: 0.45, decayTau: 0.3 },
    dur: v.total,
    reverb: wet,
  };
  const scatter: Layer = v.drops
    ? {
        type: 'sine',
        gain: { peak: 0.35 },
        partials: [0.25, 0.5, 0.75].map(at => ({ from: 1200, to: 500, gain: 0.3, decayTau: 0.06, at })),
        dur: v.total,
        reverb: wet,
      }
    : {
        type: 'grain',
        filter: { kind: 'highpass', from: 1500 },
        gain: { peak: 0.35 },
        grain: { count: 26, from: 0.08, to: 0.85, lenMin: 0.004, lenMax: 0.015, seed: 26 },
        dur: v.total,
        reverb: wet,
      };
  const padChord: Layer = {
    type: 'sine',
    partials: v.pad.map(from => ({ from, gain: 1 / v.pad.length })),
    gain: { peak: 0.2, attack: 0.25 },
    dur: v.total,
    reverb: wet,
  };
  const sparkle: Layer = v.sparkle
    ? {
        type: 'sine',
        gain: { peak: 1 },
        partials: v.sparkle.map((hz, i) => ({ from: hz, gain: 0.1, decayTau: v.sparkleTau, at: SPARKLE_AT[i] })),
        dur: v.total,
        reverb: wet,
      }
    : {
        type: 'sine',
        pitch: { from: 55 },
        gain: { peak: 0.6, attack: 0.01, decayTau: 0.3 },
        dur: v.total,
        reverb: wet,
      };
  return [
    swell,
    scatter,
    padChord,
    sparkle,
    {
      type: 'sine',
      pitch: { from: 73.4 },
      gain: { peak: 0.5, attack: 0.01, decayTau: 0.35 },
      start: 0.08,
      dur: v.total,
      reverb: wet,
    },
  ];
}
const ELEMENT_LAYERS: Record<Exclude<Element, 'dark'>, readonly Layer[]> = {
  fire: elementLayers(ELEMENT_VOICES.fire),
  water: elementLayers(ELEMENT_VOICES.water),
  wind: elementLayers(ELEMENT_VOICES.wind),
  earth: elementLayers(ELEMENT_VOICES.earth),
  light: elementLayers(ELEMENT_VOICES.light),
};
// ---- the recipe's sound tables (all provisional, 仮) ----
const SWORD: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'bandpass', from: 4500, to: 800, q: 1.4 },
    gain: { peak: 0.9, attack: 0.002, decayTau: 0.06 },
    dur: 0.35,
    reverb: SOUND_WET.sword,
  },
  {
    type: 'triangle',
    gain: { peak: 1, attack: 0.002 },
    partials: [
      { from: 2630, gain: 0.16, decayTau: 0.03 },
      { from: 3910, gain: 0.1, decayTau: 0.02 },
      { from: 5270, gain: 0.06, decayTau: 0.015 },
    ],
    dur: 0.35,
    reverb: SOUND_WET.sword,
  },
  {
    type: 'sine',
    pitch: { from: 150 },
    gain: { peak: 0.45, attack: 0.002, decayTau: 0.035 },
    dur: 0.35,
    reverb: SOUND_WET.sword,
  },
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 700 },
    gain: { peak: 0.25, attack: 0.002, decayTau: 0.04 },
    dur: 0.35,
    reverb: SOUND_WET.sword,
  },
];
const ARROW: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'bandpass', from: 3000, to: 900 },
    gain: { peak: 0.7, attack: 0.002, decayTau: 0.05 },
    dur: 0.14,
    reverb: 0,
  },
  {
    type: 'sine',
    pitch: { from: 180 },
    gain: { peak: 0.5, attack: 0.002, decayTau: 0.03 },
    start: 0.13,
    dur: 0.17,
    reverb: 0,
  },
  {
    type: 'noise',
    filter: { kind: 'highpass', from: 3000 },
    gain: { peak: 0.2 },
    start: 0.13,
    dur: 0.05,
    reverb: 0,
  },
];
const MISS: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'bandpass', from: 2400, to: 500 },
    gain: { peak: 0.35, attack: 0.002, decayTau: 0.08 },
    dur: 0.2,
    reverb: 0,
  },
];
const ENEMY_DOWN: readonly Layer[] = [
  {
    type: 'triangle',
    pitch: { from: 320, to: 70 },
    gain: { peak: 0.4, attack: 0.002, decayTau: 0.16 },
    dur: 0.5,
    reverb: 0,
  },
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 1200, to: 300 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.12 },
    dur: 0.5,
    reverb: 0,
  },
  {
    type: 'sine',
    pitch: { from: 65 },
    gain: { peak: 0.4, attack: 0.002, decayTau: 0.1 },
    start: 0.05,
    dur: 0.45,
    reverb: 0,
  },
];
const ALLY_DOWN: readonly Layer[] = [
  {
    type: 'triangle',
    pitch: { from: 240, to: 55 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.22 },
    dur: 0.7,
    reverb: SOUND_WET.downAlly,
  },
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 800 },
    gain: { peak: 0.18, attack: 0.002, decayTau: 0.15 },
    dur: 0.7,
    reverb: SOUND_WET.downAlly,
  },
  {
    type: 'sine',
    pitch: { from: 55 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.14 },
    start: 0.06,
    dur: 0.64,
    reverb: SOUND_WET.downAlly,
  },
];
const HEAVY_BLOW: readonly Layer[] = [
  SWORD[0]!,
  { ...SWORD[1]!, partials: SWORD[1]!.partials!.map(partial => ({ ...partial, decayTau: 0.2 })) },
  SWORD[2]!,
  SWORD[3]!,
  {
    type: 'sine',
    pitch: { from: 80 },
    gain: { peak: 0.5, attack: 0.002, decayTau: 0.06 },
    dur: SWORD[0]!.dur,
    reverb: 0,
  },
];
const TRIP: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'bandpass', from: 900, to: 250 },
    gain: { peak: 0.6, attack: 0.002, decayTau: 0.1 },
    dur: 0.22,
    reverb: 0,
  },
  {
    type: 'sine',
    pitch: { from: 120 },
    gain: { peak: 0.4, attack: 0.002, decayTau: 0.04 },
    start: 0.18,
    dur: 0.04,
    reverb: 0,
  },
];
const ASSAULT: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 400, to: 2400 },
    gain: { peak: 0.5, attack: 0.002, decayTau: 0.12 },
    dur: 0.28,
    reverb: 0,
  },
  { ...SWORD[2]!, gain: { ...SWORD[2]!.gain, peak: 0.6 }, start: 0.28 },
];
const TAUNT: readonly Layer[] = [bell(BB3, 0, 0.12, 0.3, 0.3, 0), bell(BB3, 0.14, 0.12, 0.3, 0.3, 0)];
const COVER: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 600 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.08 },
    dur: 0.15,
    reverb: 0,
  },
  { type: 'sine', pitch: { from: 220 }, gain: { peak: 0.3, attack: 0.002, decayTau: 0.08 }, dur: 0.15, reverb: 0 },
];
const AIMED_SHOT: readonly Layer[] = [
  { type: 'sine', pitch: { from: 1568 }, gain: { peak: 0.08, attack: 0.002, decayTau: 0.03 }, dur: 0.05, reverb: 0 },
  ...offset(ARROW, 0.25),
];
const DOUBLE_SHOT: readonly Layer[] = [
  ...scalePeak(ARROW, 0.8),
  ...offset(scalePeak(ARROW, 0.9), 0.11),
  ...offset(scalePeak(ARROW, 1), 0.22),
];
const INTERRUPT_SHOT: readonly Layer[] = [ARROW[0]!];
const CAST_STOP: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: 800, to: 200, sweep: 0.12 },
    gain: { peak: 0.25, attack: 0.002, decayTau: 0.06 },
    dur: 0.12,
    reverb: 0,
  },
];
const SLOW_ARROW: readonly Layer[] = [
  ...ARROW,
  { type: 'sine', pitch: { from: 140 }, gain: { peak: 0.4, attack: 0.002, decayTau: 0.05 }, dur: 0.3, reverb: 0 },
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 500 },
    gain: { peak: 0.2, attack: 0.002, decayTau: 0.1 },
    dur: 0.2,
    reverb: 0,
  },
];
const AOE: readonly Layer[] = [0, 0.05, 0.1].flatMap(start => offset(stretch(ELEMENT_LAYERS.fire, 1.8, 1.3), start));
const GUARD: readonly Layer[] = [
  {
    type: 'fm',
    pitch: { from: 392 },
    fm: { ratio: 2.0, amount: 30 },
    gain: { peak: 0.25, attack: 0.002, decayTau: 0.12 },
    dur: 0.3,
    reverb: 0,
  },
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 800 },
    gain: { peak: 0.15, attack: 0.002, decayTau: 0.06 },
    dur: 0.1,
    reverb: 0,
  },
];
const HEAL: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: D5 },
    gain: { peak: 0.25, attack: 0.002, decayTau: 0.25 },
    dur: 0.7,
    reverb: SOUND_WET.heal,
  },
  {
    type: 'sine',
    pitch: { from: A5 },
    gain: { peak: 0.25, attack: 0.002, decayTau: 0.35 },
    start: 0.12,
    dur: 0.58,
    reverb: SOUND_WET.heal,
  },
];
const PRAYER: readonly Layer[] = [pad([D4, F4, A4, note(64)], 0, 1, 0.18, 0), bell(D5, 0.3, 0.4, 0.12, 0.6, 0)];
const PURIFY: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: 1047, to: 1568, sweep: 0.5 },
    gain: { peak: 0.18, attack: 0.002, decayTau: 0.3 },
    dur: 0.5,
    reverb: 0,
  },
  {
    type: 'sine',
    gain: { peak: 0.12 },
    partials: [
      { from: 1568, gain: 1, decayTau: 0.12, at: 0.5 },
      { from: 2093, gain: 1, decayTau: 0.12, at: 0.6 },
    ],
    dur: 0.8,
    reverb: 0,
  },
];
const CAST: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: 110, to: 220, sweep: 0.5 },
    gain: { peak: 0.22, attack: 0.1 },
    dur: 0.5,
    reverb: 0,
  },
  {
    type: 'noise',
    filter: { kind: 'bandpass', from: 1200 },
    gain: { peak: 0.06, attack: 0.1 },
    dur: 0.5,
    reverb: 0,
  },
];
const TAKEOFF: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'bandpass', from: 600, to: 1800 },
    gain: { peak: 0.35, attack: 0.002, decayTau: 0.12 },
    dur: 0.4,
    reverb: 0,
    tremolo: { hz: 12.5, depth: 0.6 },
  },
];
const LAND: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'bandpass', from: 1800, to: 600 },
    gain: { peak: 0.35, attack: 0.002, decayTau: 0.12 },
    dur: 0.32,
    reverb: 0,
  },
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 500 },
    gain: { peak: 0.2, attack: 0.002, decayTau: 0.04 },
    start: 0.32,
    dur: 0.08,
    reverb: 0,
  },
];
const WIN: readonly Layer[] = [
  bell(D5, 0, 0.35, 0.3, 1.2, SOUND_WET.win),
  bell(F5, 0.09, 0.35, 0.3, 1.11, SOUND_WET.win),
  bell(A5, 0.18, 0.6, 0.34, 1.02, SOUND_WET.win),
  pad([D4, F4, A4], 0.18, 1, 0.15, SOUND_WET.win),
];
const LOSE: readonly Layer[] = [
  {
    type: 'triangle',
    pitch: { from: A3, to: A2, sweep: 1.2 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.5 },
    dur: 1.2,
    reverb: SOUND_WET.lose,
  },
  {
    type: 'sine',
    pitch: { from: D3 },
    gain: { peak: 0.25, attack: 0.002, decayTau: 0.6 },
    dur: 1.4,
    reverb: SOUND_WET.lose,
  },
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 400 },
    gain: { peak: 0.1, attack: 0.002, decayTau: 0.4 },
    dur: 1.4,
    reverb: SOUND_WET.lose,
  },
];
const TIMEOUT: readonly Layer[] = [
  ...[0, 0.18, 0.36].map(start => ({
    type: 'triangle' as const,
    pitch: { from: 880 },
    gain: { peak: 0.18, attack: 0.002, decayTau: 0.03 },
    start,
    dur: 0.09,
    reverb: 0,
  })),
  {
    type: 'triangle',
    pitch: { from: 660 },
    gain: { peak: 0.18, attack: 0.002, decayTau: 0.1 },
    start: 0.5,
    dur: 0.3,
    reverb: 0,
  },
];
const CONQUEST: readonly Layer[] = [
  bell(D5, 0, 0.4, 0.3, 2, SOUND_WET.conquest),
  bell(F5, 0.1, 0.4, 0.3, 1.9, SOUND_WET.conquest),
  bell(A5, 0.2, 0.5, 0.32, 1.8, SOUND_WET.conquest),
  bell(D6, 0.35, 0.8, 0.34, 1.65, SOUND_WET.conquest),
  pad([D4, F4, A4], 0, 0.6, 0.15, SOUND_WET.conquest),
  pad([G3, note(59), D4], 0.6, 0.6, 0.15, SOUND_WET.conquest),
  pad([D4, F4, A4], 1.2, 0.8, 0.15, SOUND_WET.conquest),
  {
    type: 'sine',
    pitch: { from: D2 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.4 },
    start: 1.2,
    dur: 0.8,
    reverb: SOUND_WET.conquest,
  },
];
const RECRUIT: readonly Layer[] = [
  ks(D4, 0, 0.3, 0),
  ks(F4, 0.12, 0.3, 0),
  ks(A4, 0.24, 0.3, 0),
  bell(A4, 0.24, 0.5, 0.15, 0.76, 0),
];
const SKILL_OPEN: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: 440, to: 880, sweep: 0.4 },
    gain: { peak: 0.2, attack: 0.002, decayTau: 0.2 },
    dur: 0.4,
    reverb: 0,
  },
  {
    type: 'sine',
    gain: { peak: 0.15 },
    partials: [
      { from: 1320, gain: 1, decayTau: 0.15, at: 0.4 },
      { from: 1760, gain: 1, decayTau: 0.15, at: 0.5 },
    ],
    dur: 0.5,
    reverb: 0,
  },
];
const FLOOR_CLEAR: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 2000, to: 200 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.2 },
    dur: 0.5,
    reverb: 0,
  },
  {
    type: 'sine',
    pitch: { from: 98 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.15 },
    start: 0.45,
    dur: 0.25,
    reverb: 0,
  },
];
const RETREAT: readonly Layer[] = [
  {
    type: 'noise',
    filter: { kind: 'lowpass', from: 200, to: 2000 },
    gain: { peak: 0.3, attack: 0.002, decayTau: 0.2 },
    dur: 0.6,
    reverb: 0,
  },
  { type: 'sine', pitch: { from: 147 }, gain: { peak: 0.3, attack: 0.002, decayTau: 0.2 }, dur: 0.6, reverb: 0 },
];
const WIPE: readonly Layer[] = [
  ...LOSE.map(layer => ({
    ...layer,
    pitch: layer.pitch
      ? { ...layer.pitch, from: layer.pitch.from * 0.5, to: (layer.pitch.to ?? layer.pitch.from) * 0.5 }
      : undefined,
    gain: { ...layer.gain },
    start: (layer.start ?? 0) * 1.4,
    dur: layer.dur * 1.4,
  })),
  {
    type: 'noise',
    filter: { kind: 'highpass', from: 2000 },
    gain: { peak: 0.12, attack: 0.002, decayTau: 0.02 },
    start: 1.95,
    dur: 0.05,
    reverb: 0,
  },
];
const DIVE_RETURN: readonly Layer[] = [
  ks(D4, 0, 0.3, SOUND_WET.return),
  ks(F4, 0.12, 0.3, SOUND_WET.return),
  pad([D4, F4, A4], 0, 1, 0.2, SOUND_WET.return),
];
const UI_BUTTON: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: SFX_UI.button.hz },
    gain: { peak: SFX_UI.button.peak, attack: 0.002, decayTau: SFX_UI.button.tau },
    dur: SFX_UI.button.dur,
    reverb: 0,
  },
];
const UI_TAB: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: SFX_UI.tab.hz },
    gain: { peak: SFX_UI.tab.peak, attack: 0.002, decayTau: SFX_UI.tab.tau },
    dur: SFX_UI.tab.dur,
    reverb: 0,
  },
];
const UI_CHIP: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: SFX_UI.chip.hz },
    gain: { peak: SFX_UI.chip.peak, attack: 0.002, decayTau: SFX_UI.chip.tau },
    dur: SFX_UI.chip.dur,
    reverb: 0,
  },
];
const UI_ROW: readonly Layer[] = [
  {
    type: 'sine',
    pitch: { from: SFX_UI.row.from, to: SFX_UI.row.to, sweep: SFX_UI.row.dur },
    gain: { peak: SFX_UI.row.peak, attack: 0.002, decayTau: SFX_UI.row.tau },
    dur: SFX_UI.row.dur,
    reverb: 0,
  },
];
const UI_DISABLED: readonly Layer[] = [
  {
    type: 'triangle',
    pitch: { from: SFX_UI.disabled.hz },
    filter: { kind: 'lowpass', from: SFX_UI.disabled.lowpass },
    gain: { peak: SFX_UI.disabled.peak, attack: 0.002, decayTau: SFX_UI.disabled.tau },
    dur: SFX_UI.disabled.dur,
    reverb: 0,
  },
];

// Every sound's table (provisional, 仮): the recipe's numbers live here; the engine only plays the rows. A composed
// sound reuses the source table's layer objects, so its values are never written twice.
export const SFX_LAYERS: Record<SfxName, readonly Layer[]> = {
  'gl.hitSword': SWORD,
  'gl.hitArrow': ARROW,
  'gl.hitMagic': ELEMENT_LAYERS.fire,
  'gl.hitFire': ELEMENT_LAYERS.fire,
  'gl.hitWater': ELEMENT_LAYERS.water,
  'gl.hitWind': ELEMENT_LAYERS.wind,
  'gl.hitEarth': ELEMENT_LAYERS.earth,
  'gl.hitLight': ELEMENT_LAYERS.light,
  'gl.strong': strongHit(SWORD),
  'gl.crit': strongHit(SWORD),
  'gl.miss': MISS,
  'gl.heavyBlow': HEAVY_BLOW,
  'gl.trip': TRIP,
  'gl.assault': ASSAULT,
  'gl.taunt': TAUNT,
  'gl.coverFront': COVER,
  'gl.aimedShot': AIMED_SHOT,
  'gl.doubleShot': DOUBLE_SHOT,
  'gl.interruptShot': INTERRUPT_SHOT,
  'gl.castStop': CAST_STOP,
  'gl.slowArrow': SLOW_ARROW,
  'gl.aoe': AOE,
  'gl.guard': GUARD,
  'gl.heal': HEAL,
  'gl.prayer': PRAYER,
  'gl.purify': PURIFY,
  'gl.cast': CAST,
  'gl.takeoff': TAKEOFF,
  'gl.land': LAND,
  'gl.step': MISS,
  'gl.allyDown': ALLY_DOWN,
  'gl.enemyDown': ENEMY_DOWN,
  'gl.win': WIN,
  'gl.lose': LOSE,
  'gl.timeout': TIMEOUT,
  'gl.conquest': CONQUEST,
  'gl.recruit': RECRUIT,
  'gl.skillOpen': SKILL_OPEN,
  'gl.floorClear': FLOOR_CLEAR,
  'gl.retreat': RETREAT,
  'gl.wipe': WIPE,
  'gl.diveReturn': DIVE_RETURN,
  'gl.button': UI_BUTTON,
  'gl.tab': UI_TAB,
  'gl.chip': UI_CHIP,
  'gl.rowMove': UI_ROW,
  'gl.disabled': UI_DISABLED,
};

const RECIPES: Record<SfxName, () => void> = {} as Record<SfxName, () => void>;
for (const name of Object.keys(SFX_LAYERS) as SfxName[]) {
  RECIPES[name] = () => playLayers(audioNow(), SFX_LAYERS[name]);
}

// The cast/charge rise is held: stopCast cuts it at once and plays the "cast stopped" sound.
let castHeld: HeldHandle | null = null;
let castTimer: ReturnType<typeof setTimeout> | null = null;
function releaseCast(): void {
  castHeld?.();
  castHeld = null;
  if (castTimer !== null) {
    clearTimeout(castTimer);
    castTimer = null;
  }
}
function startCast(): void {
  releaseCast();
  castHeld = playHeldLayers(audioNow(), SFX_LAYERS['gl.cast']);
  castTimer = setTimeout(releaseCast, CAST_AUTO_STOP_SEC * 1000);
}
export function stopCast(): void {
  if (!castHeld) return;
  releaseCast();
  sfx('gl.castStop', SFX_GAP['gl.castStop']);
}
// The game's sounds: a weak-point or critical hit plays the same table with the recipe's boost.
export function playSfx(name: SfxName, gap?: number, accent?: AccentKind | null): void {
  if (accent) {
    sfxLayers(name, gap, strongHit(SFX_LAYERS[name]));
    return;
  }
  sfx(name, gap);
}
RECIPES['gl.cast'] = startCast;
Object.assign(SFX, RECIPES);
