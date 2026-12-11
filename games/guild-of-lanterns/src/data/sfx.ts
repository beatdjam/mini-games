// The game's sound effects: the engine's synth recipes (engine/src/audio/audio.ts) and the values they read.
// Every value is provisional (仮): the sounds are tuned by listening, so the numbers live here and the recipes only
// name them.
import { SFX, audioNow, noiseBurst, playLayers, sweepTone, tone, type Layer } from '@engine/audio/index.ts';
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

// All values are provisional (仮).
export const SFX_TUNE = {
  hit: {
    arrow: { dur: 0.04, vol: 0.12, f0: 4200, f1: 2400, tone: 1200, toneEnd: 520, toneDur: 0.05, toneVol: 0.05 },
    magic: { dur: 0.16, vol: 0.11, f0: 700, f1: 300, tone: 500, toneDur: 0.12, toneVol: 0.04 },
  },
  accent: {
    strong: { freq: 1320, dur: 0.1, type: 'triangle' as OscillatorType, vol: 0.08, slide: 1.3 },
    crit: { f0: 1180, f1: 1760, dur: 0.14, type: 'triangle' as OscillatorType, vol: 0.06 },
  },
  skill: {
    heavyLow: { f0: 180, f1: 70, dur: 0.22, vol: 0.22 },
    trip: { f0: 420, f1: 160, dur: 0.18, vol: 0.08 },
    assault: { f0: 500, f1: 1400, dur: 0.18, vol: 0.1 },
    taunt: { f0: 440, f1: 660, dur: 0.16, vol: 0.07 },
    cover: { f0: 1600, f1: 700, dur: 0.12, vol: 0.12, tone: 320 },
    aimed: { freq: 1500, dur: 0.12, vol: 0.05 },
    interrupt: { freq: 1760, dur: 0.16, vol: 0.07 },
    slow: { f0: 700, f1: 220, dur: 0.2, vol: 0.07 },
    aoe: { f0: 120, f1: 40, dur: 0.4, vol: 0.3 },
    guard: { freq: 240, dur: 0.12, type: 'square' as OscillatorType, vol: 0.06 },
    healA: 500,
    healB: 750,
    healDur: 0.2,
    healVol: 0.16,
    prayer: [440, 550, 660],
    purify: { f0: 1200, f1: 2200, dur: 0.3, vol: 0.07 },
  },
  enemy: {
    cast: { f0: 180, f1: 520, dur: 0.5, vol: 0.07 },
    takeoff: { f0: 300, f1: 900, dur: 0.3, vol: 0.1 },
    land: { f0: 220, f1: 60, dur: 0.18, vol: 0.16 },
  },
  down: {
    ally: { f0: 300, f1: 70, dur: 0.5, vol: 0.16 },
    enemy: { f0: 220, f1: 80, dur: 0.2, vol: 0.1 },
  },
  result: {
    win: [523, 659, 784],
    lose: [392, 330, 262],
    timeout: [330, 262],
    conquest: [523, 659, 784, 1046],
    recruit: [659, 880],
    skillOpen: [523, 659, 784, 659, 880],
    floorClear: [587, 880],
    retreat: [440, 330],
    wipe: [330, 262, 196],
    diveReturn: [392, 523],
    noteDur: 0.16,
    noteGap: 0.13,
    noteVol: 0.14,
  },
  ui: {
    buttonFreq: 587.33, // 仮; D5
    tabFreq: 520, // 仮
    chipFreq: 880, // 仮; A5
    rowFreq: 698.46, // 仮; F5
    disabledFreq: 220, // 仮; A3
    tickDur: 0.04, // 仮; s
    tickVol: 0.05, // 仮
    toneDur: 0.04, // 仮; s
    toneVol: 0.08, // 仮; the sine and triangle together
    filterCut: 3000, // 仮; Hz, where the lowpass opens
    filterOpen: 1200, // 仮; Hz, where it starts
    attack: 0.002, // 仮; s
    clickDur: 0.005, // 仮; s
    clickVol: 0.03, // 仮
    clickFilter: 4000, // 仮; Hz, highpass
    send: 0.05, // 仮
    disabledDur: 0.028, // 仮; s
    disabledDetune: 1, // 仮; semitones between the two tones
  },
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
} as const;

// One layer of a rebuilt sound: the engine's recipe row (type, filter, pitch, gain, start, dur, reverb).
export type SoundLayer = Layer;
// The button's body: a sine and a triangle opened by the lowpass, then a tiny noise click (provisional, 仮).
function uiLayers(freq: number, duration: number, volume: number, detune = 0): Layer[] {
  const u = SFX_TUNE.ui;
  const triangle = freq * Math.pow(2, detune / 12);
  const voice = (type: 'sine' | 'triangle', hz: number): Layer => ({
    type,
    pitch: { from: hz },
    filter: { kind: 'lowpass', from: u.filterOpen, to: u.filterCut },
    gain: { peak: volume / 2, attack: u.attack, decayTau: duration * 0.5 },
    dur: duration,
    reverb: u.send,
  });
  return [
    voice('sine', freq),
    voice('triangle', triangle),
    {
      type: 'noise',
      filter: { kind: 'highpass', from: u.clickFilter },
      gain: { peak: u.clickVol, attack: 0.0005, decayTau: u.clickDur },
      dur: u.clickDur,
      reverb: u.send,
    },
  ];
}

// The fire row of the recipe and its colour changes (provisional, 仮). A row changes only the swelling sine's
// start pitch, the lowpass and the three sparkle pitches.
export interface ElementVoice {
  glide: number; // Hz
  lowpass: number; // Hz
  sparkle: readonly [number, number, number]; // Hz
}
export const ELEMENT_VOICES: Record<Exclude<Element, 'dark'>, ElementVoice> = {
  fire: { glide: 146.8, lowpass: 900, sparkle: [587, 880, 1175] },
  water: { glide: 164.8, lowpass: 1200, sparkle: [523.25, 698.46, 880] },
  wind: { glide: 293.66, lowpass: 2000, sparkle: [880, 1175, 1567.98] },
  earth: { glide: 73.42, lowpass: 500, sparkle: [293.66, 349.23, 440] },
  light: { glide: 587.33, lowpass: 2600, sparkle: [1174.66, 1567.98, 1760] },
};
// The recipe's five layers (provisional, 仮): the fire's swell, its 26 crackles, the rising glide, the three
// sparkles and the low body. The totals are 1.1 s and the room send is SOUND_WET.element.
function elementLayers(v: ElementVoice): Layer[] {
  const wet = SOUND_WET.element;
  const glideTo = v.glide * 1.78; // just under an octave
  const sparkleAt = [0.55, 0.66, 0.78] as const;
  return [
    {
      type: 'noise',
      filter: { kind: 'lowpass', from: v.lowpass },
      gain: { peak: 0.8, attack: 0.18, decayAt: 0.45, decayTau: 0.3 },
      dur: 1.1,
      reverb: wet,
    },
    {
      type: 'grain',
      filter: { kind: 'highpass', from: 1500 },
      gain: { peak: 0.35 },
      grain: { count: 26, from: 0.08, to: 0.85, lenMin: 0.004, lenMax: 0.015, seed: 26 },
      dur: 1.1,
      reverb: wet,
    },
    {
      type: 'sine',
      pitch: { from: v.glide, to: glideTo },
      gain: { peak: 0.45, shape: 'sin' },
      dur: 1.1,
      reverb: wet,
    },
    {
      type: 'sine',
      gain: { peak: 1 },
      partials: v.sparkle.map((hz, i) => ({ from: hz, gain: 0.22, decayTau: 0.09, at: sparkleAt[i] })),
      dur: 1.1,
      reverb: wet,
    },
    {
      type: 'sine',
      pitch: { from: 73.4 },
      gain: { peak: 0.5, attack: 0.01, decayTau: 0.35 },
      start: 0.08,
      dur: 1.1,
      reverb: wet,
    },
  ];
}

// The rebuilt sounds (provisional, 仮): the sword's three layers, the five layers of each element, and the button's
// body. The recipe's numbers live here; the engine only plays the rows.
export const SFX_LAYERS: Record<'sword' | Exclude<Element, 'dark'> | 'button', readonly Layer[]> = {
  sword: [
    {
      type: 'noise',
      filter: { kind: 'bandpass', from: 5000, to: 700, q: 1.4 },
      gain: { peak: 0.9, attack: 0.002, decayTau: 0.07 },
      dur: 0.38,
      reverb: SOUND_WET.sword,
    },
    {
      type: 'triangle',
      gain: { peak: 1, attack: 0.002 },
      partials: [
        { from: 2400, to: 500, gain: 0.5, decayTau: 0.05, sweep: 0.1 },
        { from: 3600, to: 800, gain: 0.3, decayTau: 0.035, sweep: 0.1 },
      ],
      dur: 0.38,
      reverb: SOUND_WET.sword,
    },
    {
      type: 'sine',
      pitch: { from: 160 },
      gain: { peak: 0.4, attack: 0.002, decayTau: 0.03 },
      dur: 0.38,
      reverb: SOUND_WET.sword,
    },
  ],
  fire: elementLayers(ELEMENT_VOICES.fire),
  water: elementLayers(ELEMENT_VOICES.water),
  wind: elementLayers(ELEMENT_VOICES.wind),
  earth: elementLayers(ELEMENT_VOICES.earth),
  light: elementLayers(ELEMENT_VOICES.light),
  button: uiLayers(SFX_TUNE.ui.buttonFreq, SFX_TUNE.ui.toneDur, SFX_TUNE.ui.toneVol),
};

function swordHit(t: number): void {
  playLayers(t, SFX_LAYERS.sword);
}
function arrowHit(t: number): void {
  const v = SFX_TUNE.hit.arrow;
  noiseBurst(t, v.dur, v.vol, 'highpass', v.f0, v.f1, 1);
  sweepTone(t, 'triangle', v.tone, v.toneEnd, v.toneDur, v.toneVol);
}
function magicHit(t: number): void {
  const v = SFX_TUNE.hit.magic;
  sweepTone(t, 'sine', v.f0, v.f1, v.dur, v.vol);
  tone(v.tone, v.toneDur, 'triangle', v.toneVol);
}
function elementHit(element: Element, t: number): void {
  if (element === 'dark') {
    playLayers(t, SFX_LAYERS.fire);
    return;
  }
  playLayers(t, SFX_LAYERS[element]);
}
function jingle(notes: readonly number[], type: OscillatorType = 'triangle'): void {
  const v = SFX_TUNE.result;
  notes.forEach((freq, index) => tone(freq, v.noteDur, type, v.noteVol, undefined, index * v.noteGap));
}
function tick(freq: number, vol: number = SFX_TUNE.ui.tickVol): void {
  tone(freq, SFX_TUNE.ui.tickDur, 'square', vol);
}
// The button texture: the same layers at another pitch (chip, row move), or low and sour when it cannot be pressed.
function uiSound(
  freq: number,
  duration: number = SFX_TUNE.ui.toneDur,
  volume: number = SFX_TUNE.ui.toneVol,
  detune = 0,
): void {
  playLayers(audioNow(), uiLayers(freq, duration, volume, detune));
}

const RECIPES: Record<SfxName, () => void> = {
  'gl.hitSword': () => swordHit(audioNow()),
  'gl.hitArrow': () => arrowHit(audioNow()),
  'gl.hitMagic': () => magicHit(audioNow()),
  'gl.hitFire': () => elementHit('fire', audioNow()),
  'gl.hitWater': () => elementHit('water', audioNow()),
  'gl.hitWind': () => elementHit('wind', audioNow()),
  'gl.hitEarth': () => elementHit('earth', audioNow()),
  'gl.hitLight': () => elementHit('light', audioNow()),
  'gl.strong': () => {
    const v = SFX_TUNE.accent.strong;
    tone(v.freq, v.dur, v.type, v.vol, v.slide);
  },
  'gl.crit': () => {
    const v = SFX_TUNE.accent.crit;
    sweepTone(audioNow(), v.type, v.f0, v.f1, v.dur, v.vol);
  },
  'gl.miss': () => noiseBurst(audioNow(), 0.12, 0.05, 'highpass', 1800, 900, 0.8),
  'gl.heavyBlow': () => {
    const t = audioNow();
    swordHit(t);
    const v = SFX_TUNE.skill.heavyLow;
    sweepTone(t, 'sine', v.f0, v.f1, v.dur, v.vol);
  },
  'gl.trip': () => {
    const t = audioNow();
    const v = SFX_TUNE.skill.trip;
    sweepTone(t, 'triangle', v.f0, v.f1, v.dur, v.vol);
    noiseBurst(t, 0.06, 0.08, 'lowpass', 900, 300);
  },
  'gl.assault': () => {
    const t = audioNow();
    swordHit(t);
    const v = SFX_TUNE.skill.assault;
    noiseBurst(t, v.dur, v.vol, 'bandpass', v.f0, v.f1, 1.4);
  },
  'gl.taunt': () => {
    const t = audioNow();
    const v = SFX_TUNE.skill.taunt;
    sweepTone(t, 'square', v.f0, v.f1, v.dur, v.vol);
    sweepTone(t, 'square', v.f0 * 1.5, v.f1 * 1.5, v.dur, v.vol, 0.002, 0.08);
  },
  'gl.coverFront': () => {
    const t = audioNow();
    const v = SFX_TUNE.skill.cover;
    noiseBurst(t, v.dur, v.vol, 'bandpass', v.f0, v.f1, 3);
    tone(v.tone, 0.1, 'square', 0.05);
  },
  'gl.aimedShot': () => {
    const t = audioNow();
    arrowHit(t);
    const v = SFX_TUNE.skill.aimed;
    tone(v.freq, v.dur, 'triangle', v.vol, 1.2, 0.02);
  },
  'gl.doubleShot': () => {
    const t = audioNow();
    arrowHit(t);
    arrowHit(t + 0.06);
  },
  'gl.interruptShot': () => {
    const t = audioNow();
    arrowHit(t);
    const v = SFX_TUNE.skill.interrupt;
    tone(v.freq, v.dur, 'triangle', v.vol, 1.3, 0.02);
  },
  'gl.slowArrow': () => {
    const t = audioNow();
    arrowHit(t);
    const v = SFX_TUNE.skill.slow;
    sweepTone(t, 'sine', v.f0, v.f1, v.dur, v.vol, 0.01, 0.03);
  },
  'gl.aoe': () => {
    const t = audioNow();
    const v = SFX_TUNE.skill.aoe;
    sweepTone(t, 'sine', v.f0, v.f1, v.dur, v.vol);
    noiseBurst(t, 0.4, 0.16, 'lowpass', 1200, 160);
  },
  'gl.guard': () => {
    const v = SFX_TUNE.skill.guard;
    tone(v.freq, v.dur, v.type, v.vol);
    noiseBurst(audioNow(), 0.06, 0.05, 'bandpass', 1200, 700, 3);
  },
  'gl.heal': () => {
    const v = SFX_TUNE.skill;
    tone(v.healA, v.healDur, 'sine', v.healVol, 1.5);
    tone(v.healB, v.healDur, 'sine', v.healVol, 1.3, 0.1);
  },
  'gl.prayer': () => {
    const v = SFX_TUNE.skill;
    v.prayer.forEach((freq, index) => tone(freq, v.healDur, 'sine', v.healVol * 0.6, undefined, index * 0.04));
  },
  'gl.purify': () => {
    const t = audioNow();
    const v = SFX_TUNE.skill.purify;
    sweepTone(t, 'sine', v.f0, v.f1, v.dur, v.vol);
    noiseBurst(t, 0.08, 0.05, 'highpass', 5000, 3000);
  },
  'gl.cast': () => {
    const t = audioNow();
    const v = SFX_TUNE.enemy.cast;
    sweepTone(t, 'sawtooth', v.f0, v.f1, v.dur, v.vol, 0.15);
    noiseBurst(t, v.dur, 0.05, 'bandpass', 500, 1600, 6);
  },
  'gl.takeoff': () => {
    const t = audioNow();
    const v = SFX_TUNE.enemy.takeoff;
    noiseBurst(t, v.dur, v.vol, 'bandpass', v.f0, v.f1, 1.2);
  },
  'gl.land': () => {
    const t = audioNow();
    const v = SFX_TUNE.enemy.land;
    sweepTone(t, 'sine', v.f0, v.f1, v.dur, v.vol);
    noiseBurst(t, 0.1, 0.1, 'lowpass', 900, 220);
  },
  'gl.step': () => noiseBurst(audioNow(), 0.06, 0.05, 'lowpass', 900, 400),
  'gl.allyDown': () => {
    const t = audioNow();
    const v = SFX_TUNE.down.ally;
    sweepTone(t, 'sawtooth', v.f0, v.f1, v.dur, v.vol);
    noiseBurst(t, 0.4, 0.12, 'lowpass', 800, 160);
  },
  'gl.enemyDown': () => {
    const t = audioNow();
    const v = SFX_TUNE.down.enemy;
    sweepTone(t, 'square', v.f0, v.f1, v.dur, v.vol);
  },
  'gl.win': () => jingle(SFX_TUNE.result.win),
  'gl.lose': () => jingle(SFX_TUNE.result.lose, 'sawtooth'),
  'gl.timeout': () => jingle(SFX_TUNE.result.timeout, 'square'),
  'gl.conquest': () => jingle(SFX_TUNE.result.conquest),
  'gl.recruit': () => jingle(SFX_TUNE.result.recruit, 'sine'),
  'gl.skillOpen': () => jingle(SFX_TUNE.result.skillOpen, 'triangle'),
  'gl.floorClear': () => jingle(SFX_TUNE.result.floorClear, 'sine'),
  'gl.retreat': () => jingle(SFX_TUNE.result.retreat, 'triangle'),
  'gl.wipe': () => jingle(SFX_TUNE.result.wipe, 'sawtooth'),
  'gl.diveReturn': () => jingle(SFX_TUNE.result.diveReturn, 'sine'),
  'gl.button': () => uiSound(SFX_TUNE.ui.buttonFreq),
  'gl.tab': () => tick(SFX_TUNE.ui.tabFreq),
  'gl.chip': () => uiSound(SFX_TUNE.ui.chipFreq),
  'gl.rowMove': () => uiSound(SFX_TUNE.ui.rowFreq),
  'gl.disabled': () =>
    uiSound(SFX_TUNE.ui.disabledFreq, SFX_TUNE.ui.disabledDur, SFX_TUNE.ui.toneVol, SFX_TUNE.ui.disabledDetune),
};

Object.assign(SFX, RECIPES);
