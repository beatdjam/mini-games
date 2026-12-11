// The game's sound effects: the engine's synth recipes (engine/src/audio/audio.ts) and the values they read.
// Every value is provisional (仮): the sounds are tuned by listening, so the numbers live here and the recipes only
// name them.
import { SFX, audioNow, noiseBurst, playVoices, sweepTone, tone, type VoiceSpec } from '@engine/audio/index.ts';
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
  element: {
    fire: { wave: 'sawtooth', f0: 880, f1: 440, dur: 0.14, vol: 0.07 },
    water: { wave: 'sine', f0: 560, f1: 880, dur: 0.16, vol: 0.09 },
    wind: { wave: 'triangle', f0: 980, f1: 1400, dur: 0.14, vol: 0.07 },
    earth: { wave: 'square', f0: 220, f1: 160, dur: 0.16, vol: 0.06 },
    light: { wave: 'sine', f0: 1320, f1: 1760, dur: 0.18, vol: 0.07 },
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
    filterClose: 1800, // 仮; Hz, where it closes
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
  seconds: 1.2, // 仮; s
  decay: 2.6, // 仮
  damping: 3200, // 仮; Hz, lowpass on the wet return
  wet: 0.32, // 仮
  musicSend: 0.18, // 仮
} as const;

// One layer of a rebuilt sound. Every layer uses the engine's lowpass envelope and exponential decay.
export type SoundLayer = VoiceSpec & { decay: 'exp' };
// The button's body: a sine and a triangle opened by the lowpass, then a tiny noise click (provisional, 仮).
function uiLayers(freq: number, duration: number, volume: number, detune = 0): SoundLayer[] {
  const u = SFX_TUNE.ui;
  const triangle = freq * Math.pow(2, detune / 12);
  return [
    {
      kind: 'tone',
      wave: 'sine',
      frequency: freq,
      duration,
      volume: volume / 2,
      attack: u.attack,
      cutoff: u.filterOpen,
      cutoffPeak: u.filterCut,
      cutoffEnd: u.filterClose,
      open: u.attack,
      reverb: u.send,
      decay: 'exp',
    },
    {
      kind: 'tone',
      wave: 'triangle',
      frequency: triangle,
      duration,
      volume: volume / 2,
      attack: u.attack,
      cutoff: u.filterOpen,
      cutoffPeak: u.filterCut,
      cutoffEnd: u.filterClose,
      open: u.attack,
      reverb: u.send,
      decay: 'exp',
    },
    {
      kind: 'noise',
      filter: 'highpass',
      frequency: u.clickFilter,
      duration: u.clickDur,
      volume: u.clickVol,
      attack: 0.0005,
      reverb: u.send,
      decay: 'exp',
    },
  ];
}

// The three sounds that settle the texture (provisional, 仮). The victory jingle's layers live in src/data/music.ts.
export const SFX_LAYERS = {
  sword: [
    {
      kind: 'noise',
      filter: 'highpass',
      frequency: 2500,
      duration: 0.06,
      volume: 0.5,
      attack: 0.001,
      reverb: 0.15,
      decay: 'exp',
    },
    {
      kind: 'tone',
      wave: 'triangle',
      frequency: 880, // A5
      endFrequency: 616, // 0.7x
      duration: 0.15,
      sweep: 0.09,
      volume: 0.125,
      attack: 0.002,
      cutoff: 6000,
      cutoffEnd: 1500,
      reverb: 0.15,
      decay: 'exp',
    },
    {
      kind: 'tone',
      wave: 'triangle',
      frequency: 1174.66, // D6
      endFrequency: 822.26, // 0.7x
      duration: 0.15,
      sweep: 0.09,
      volume: 0.125,
      attack: 0.002,
      cutoff: 6000,
      cutoffEnd: 1500,
      reverb: 0.15,
      decay: 'exp',
    },
  ],
  button: uiLayers(SFX_TUNE.ui.buttonFreq, SFX_TUNE.ui.toneDur, SFX_TUNE.ui.toneVol),
} as const;

function swordHit(t: number): void {
  playVoices(t, SFX_LAYERS.sword);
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
  magicHit(t);
  const v = SFX_TUNE.element[element as Exclude<Element, 'dark'>];
  if (!v) return;
  sweepTone(t, v.wave, v.f0, v.f1, v.dur, v.vol);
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
  playVoices(audioNow(), uiLayers(freq, duration, volume, detune));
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
