// The guild's music: one theme, arranged for each screen and battlefield. Every value is provisional (仮); the songs are
// tuned by listening, so the numbers live here and the player (engine/src/audio/music.ts) only reads the styles.
import {
  LAYER_MIX,
  MUSIC,
  MUSIC_STYLES,
  type AmbienceSpec,
  type DrumKit,
  type MusicStyle,
} from '@engine/audio/index.ts';
import { leagueMatchIndexes, leagueOfMatch } from './leagues.ts';
import type { SfxName } from './sfx.ts';
import { BATTLE_BACKDROPS, type BattleBackdropId } from './view.ts';

// ---- the theme ----

const BAR = 16; // 16th-note steps in one bar
const BEAT = 4; // steps in a quarter note

// The guild's circle, Dm Dm C B♭ Dm Dm G C, every arrangement keeps. The triads are in semitones because the B♭ is
// borrowed from outside D dorian.
export const THEME_PROG: number[] = [0, 0, 6, 5, 0, 0, 3, 6]; // 仮
export const MUSIC_TUNE = {
  resultDuck: 0.55, // 仮; how far the music drops while a result frame is open
  humanGain: 0.1, // 仮; each note's volume moves by this fraction
  humanTime: 0.005, // 仮; s; each note's start moves by this much
} as const;

// How long the screen's music stays down while a jingle's effect plays (provisional, 仮; the recipe's lengths).
export const JINGLE_MS = {
  win: 1200,
  lose: 1400,
  conquest: 2000,
} as const;

// The guild's song (provisional, 仮): the recipe's values. gainScale turns the recipe's 0..1 level into the engine's
// note peak, which sits under the music bus.
export const GUILD_TUNE = {
  bpm: 80,
  bars: 8,
  padLead: 0.7, // s; the pad starts this far before its bar
  padRatio: 0.5, // modulator frequency / carrier frequency
  padAmount: 18, // Hz; modulation into the carrier
  padAttack: 0.4, // s
  padGain: 0.3, // recipe level
  bassGain: 0.8, // recipe level on the bar's first beat
  bassThirdGain: 0.5, // recipe level on the third beat
  bassMix: [
    { wave: 'sine' as OscillatorType, level: 0.7 },
    { wave: 'triangle' as OscillatorType, level: 0.3 },
  ],
  melodyGain: 0.5, // recipe level
  melodyPan: -0.3, // a little left
  melodyCut: 3200, // Hz
  melodySend: 0.22, // room send
  gainScale: 0.16, // recipe level -> engine note peak
} as const;
export const GUILD_PROG_CHORDS: readonly (readonly number[])[] = [
  [0, 3, 7], // Dm
  [0, 3, 7], // Dm
  [-2, 2, 5], // C
  [-4, 0, 3], // B♭
  [0, 3, 7], // Dm
  [0, 3, 7], // Dm
  [-5, -1, 2], // G
  [-2, 2, 5], // C
];
// The motif (bars 1-4) and its variation (bars 5-8): the second bar's head rises to D5 and the last bar
// holds D4 for three beats before the loop returns to the theme.
export const GUILD_MELODY: readonly TuneNote[] = [
  { note: 62, at: 0, len: 4 }, // D4
  { note: 65, at: 4, len: 4 }, // F4
  { note: 69, at: 8, len: 4 }, // A4
  { note: 72, at: 12, len: 4 }, // C5
  { note: 69, at: 16, len: 4 },
  { note: 65, at: 20, len: 4 },
  { note: 64, at: 24, len: 8 }, // E4, two beats
  { note: 65, at: 32, len: 4 },
  { note: 69, at: 36, len: 4 },
  { note: 72, at: 40, len: 4 },
  { note: 74, at: 44, len: 4 }, // D5
  { note: 72, at: 48, len: 4 },
  { note: 69, at: 52, len: 4 },
  { note: 65, at: 56, len: 8 },
  { note: 62, at: 64, len: 4 },
  { note: 65, at: 68, len: 4 },
  { note: 69, at: 72, len: 4 },
  { note: 72, at: 76, len: 4 },
  { note: 74, at: 80, len: 4 }, // the variation lifts the head
  { note: 65, at: 84, len: 4 },
  { note: 64, at: 88, len: 8 },
  { note: 65, at: 96, len: 4 },
  { note: 69, at: 100, len: 4 },
  { note: 72, at: 104, len: 4 },
  { note: 74, at: 108, len: 4 },
  { note: 72, at: 112, len: 4 },
  { note: 62, at: 116, len: 12 }, // D4 for three beats
];

type TuneNote = { note: number; at: number; len: number };
type Melody = NonNullable<MusicStyle['mel']>;
type Bass = NonNullable<MusicStyle['bass']>;

const THEME_BARS = 8; // the guild's own loop
const LOOP_BARS = 32; // 仮; every variation loops this long

// The theme with every other note (the build screen): beats 1 and 3 of each bar.
function thinLine(notes: readonly TuneNote[]): TuneNote[] {
  return notes.filter((_, index) => index % 2 === 0);
}
// The theme's motes chopped short (a fight): each bar's notes become eighth notes, then a rest.
function chopLine(notes: readonly TuneNote[]): TuneNote[] {
  const out: TuneNote[] = [];
  let bar = -1;
  let index = 0;
  for (const note of notes) {
    const next = Math.floor(note.at / BAR);
    if (next !== bar) {
      bar = next;
      index = 0;
    }
    out.push({ note: note.note, at: bar * BAR + index * 2, len: 1.4 });
    index++;
  }
  return out;
}
// The theme's first two notes, far apart (the dungeon): a fragment every four bars.
function fragmentLine(bars: number): TuneNote[] {
  const out: TuneNote[] = [];
  for (let bar = 0; bar < bars; bar += 4) {
    out.push({ note: GUILD_MELODY[0].note, at: bar * BAR, len: BEAT * 2 });
    out.push({ note: GUILD_MELODY[1].note, at: bar * BAR + BEAT * 2, len: BEAT * 2 });
  }
  return out.filter(note => note.at < (bars - 1) * BAR);
}
// One line repeated over `bars` bars; the final bar has no melody so the loop can breathe at its seam.
function loopLine(bars: number, notes: readonly TuneNote[]): TuneNote[] {
  const out: TuneNote[] = [];
  for (let at = 0; at < bars * BAR; at += THEME_BARS * BAR)
    for (const note of notes) out.push({ ...note, at: note.at + at });
  return out.filter(note => note.at < (bars - 1) * BAR);
}

const BUILD_MELODY = loopLine(LOOP_BARS, thinLine(GUILD_MELODY));
const BATTLE_MELODY = loopLine(LOOP_BARS, chopLine(GUILD_MELODY));
const DUNGEON_MELODY = fragmentLine(LOOP_BARS);

// A small, fixed variation in volume and timing for every note (仮). The seed keeps it the same on every run.
const human = (seed: number) => ({ gain: MUSIC_TUNE.humanGain, time: MUSIC_TUNE.humanTime, seed });

function flute(bars: number, events: TuneNote[], cut: number, peak: number, attack: number, send: number): Melody {
  return { wave: 'sine', cut, peak, attack, send, loop: bars * BAR, vibrato: { cents: 7, hz: 5 }, events };
}
// A round bass: a sine through a lowpass (仮).
function roundBass(pat: number[], cut: number, peak = 0.13): Bass {
  return { wave: 'sine', cut, peak, attack: 0.008, pat };
}

// Bass patterns (仮): one root per bar, a root and a fifth, or eighth notes. 1 root, 2 fifth, 0 rest.
const BASS_ONE = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const BASS_EIGHTHS = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 2, 0];

// Drum patterns (仮). The fight never uses a four-on-the-floor kick; the strong fight adds a snare on every beat.
const KICK_SYNC = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0];
const SNARE_BACK = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const SNARE_EVERY_BEAT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const HAT_EIGHTHS = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0];

// ---- the songs ----

// The guild: the recipe's D dorian theme, a FM pad, a blended bass and a cached plucked line.
const GUILD_BASS_PAT = [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0];
const GUILD_BASS_VEL = GUILD_BASS_PAT.map((_, step) =>
  step === 8 ? GUILD_TUNE.bassThirdGain / GUILD_TUNE.bassGain : 1,
);
const GUILD: MusicStyle = {
  bpm: GUILD_TUNE.bpm,
  root: 50, // 仮; D3: the bass plays D2 and the pad D4
  scale: 'dorian',
  prog: THEME_PROG,
  progChords: GUILD_PROG_CHORDS,
  padWave: 'sine',
  padCut: 900, // 仮
  padPeak: GUILD_TUNE.padGain * GUILD_TUNE.gainScale,
  padAttack: GUILD_TUNE.padAttack,
  padFm: { ratio: GUILD_TUNE.padRatio, amount: GUILD_TUNE.padAmount },
  padLead: GUILD_TUNE.padLead,
  mel: {
    pluck: true,
    ks: true,
    cut: GUILD_TUNE.melodyCut,
    peak: GUILD_TUNE.melodyGain * GUILD_TUNE.gainScale,
    attack: 0,
    send: GUILD_TUNE.melodySend,
    pan: GUILD_TUNE.melodyPan,
    loop: GUILD_TUNE.bars * BAR,
    events: GUILD_MELODY,
  },
  bass: {
    wave: 'sine',
    cut: 300, // 仮
    peak: GUILD_TUNE.bassGain * GUILD_TUNE.gainScale,
    attack: 0.008,
    pat: GUILD_BASS_PAT,
    vel: GUILD_BASS_VEL,
    blend: GUILD_TUNE.bassMix,
  },
  human: human(2001),
};

// The build screen: the thinned theme, no pad and no drums, the bass only on the bar's head.
const BUILD: MusicStyle = {
  bpm: GUILD_TUNE.bpm,
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  progChords: GUILD_PROG_CHORDS,
  padWave: 'triangle',
  padCut: 800, // 仮
  padPeak: 0,
  padAttack: 1.2,
  mel: flute(LOOP_BARS, BUILD_MELODY, 2200, 0.14, 0.09, 0.25),
  bass: roundBass(BASS_ONE, 280, 0.1),
  human: human(2002),
};

// The dungeon: the theme's fragments over a Dm -> B♭ pad, a thin wind and water drops.
const DUNGEON: MusicStyle = {
  bpm: 70, // 仮
  root: 50,
  scale: 'dorian',
  prog: [0, 5], // not read: the explicit Dm and B♭ triads loop every two bars
  progChords: [GUILD_PROG_CHORDS[0], GUILD_PROG_CHORDS[3]],
  send: 0.3, // 仮; deeper than the guild
  padWave: 'triangle',
  padCut: 600, // 仮
  padPeak: 0.03, // 仮
  padAttack: 1.4,
  padVoices: 2,
  padDetune: 8,
  mel: flute(LOOP_BARS, DUNGEON_MELODY, 2200, 0.12, 0.09, 0.3),
  ambience: {
    seed: 4001,
    drips: { from: 1500, to: 600, peak: 0.05, len: 0.07 }, // 仮
    beds: [{ filter: 'lowpass', cut: 400, q: 1, peak: 0.06, modHz: 0.13, modDepth: 0.5, sweep: 150, bars: 4 }], // 仮
  },
  human: human(2201),
};

// ---- the battle and its battlefield colours ----

// The fight's own numbers (仮): 112 BPM, an eighth-note bass and the recipe's three drums.
export const BATTLE_TUNE = {
  bpm: 112,
  padCut: 900, // Hz
  padPeak: 0.026, // the strong fight brings the pad back
  padAttack: 0.6, // s
  melodyCut: 3400, // Hz
  melodyPeak: 0.17,
  melodySend: 0.16,
  bassCut: 360, // Hz
  bassPeak: 0.13,
  strongPeakMul: 1.2, // the strong fight's overall level
} as const;
// The recipe's drums: a sine kick falling 120 -> 40 Hz, a high-passed hat and a band-passed snare.
const BATTLE_KIT: DrumKit = {
  kick: { from: 120, to: 40, sweep: 0.09, len: 0.09 }, // 仮
  snare: { cut: 1800, len: 0.08 }, // 仮
  hat: { cut: 6000, len: 0.03 }, // 仮
};

// The table's battlefield colours. The melody, the chords and the tempo never change; only the ambience, the room
// send, the pad's colour, the pluck's hardness and the drums do. All values are provisional (仮).
export interface FieldColor {
  send: number; // room send
  padFmMul: number; // multiplier on the pad's FM modulation (lower is rounder)
  padCutMul: number; // multiplier on the pad's lowpass (lower is darker)
  pluckCutMul: number; // multiplier on the melody's lowpass (higher is harder)
  drumGain: number; // multiplier on every drum hit
  bell: number; // extra bell sparkle on the ambience layer (0: none)
  ambience: AmbienceSpec | null;
}
const noAmbience = null;
export const FIELD_COLORS: Record<BattleBackdropId, FieldColor> = {
  // 演武場: the plain fight, no ambience.
  yard: { send: 0.18, padFmMul: 1, padCutMul: 1, pluckCutMul: 1, drumGain: 1, bell: 0, ambience: noAmbience },
  // 森: birds and leaves; the pad is rounder.
  forest: {
    send: 0.22,
    padFmMul: 0.5,
    padCutMul: 0.9,
    pluckCutMul: 1,
    drumGain: 1,
    bell: 0,
    ambience: {
      seed: 3001,
      birds: { from: 2400, to: 3200, peak: 0.05, len: 0.08 },
      beds: [{ filter: 'bandpass', cut: 2500, q: 1, peak: 0.035, modHz: 0.18, modDepth: 0.7, sweep: 600 }],
    },
  },
  // 風の台地: a slow wind; the pluck is a little harder.
  highland: {
    send: 0.2,
    padFmMul: 1,
    padCutMul: 1,
    pluckCutMul: 1.15,
    drumGain: 1,
    bell: 0,
    ambience: {
      seed: 3002,
      beds: [{ filter: 'lowpass', cut: 500, q: 3, peak: 0.1, modHz: 0.13, modDepth: 0.6, sweep: 250, bars: 4 }],
    },
  },
  // 地下墓地: no ambience (the silence is the colour); a deep room, a dark pad and weaker drums.
  crypt: { send: 0.45, padFmMul: 1, padCutMul: 0.65, pluckCutMul: 0.9, drumGain: 0.7, bell: 0, ambience: noAmbience },
  // 嵐の荒地: thunder and rain; stronger drums, close to the strong fight.
  storm: {
    send: 0.25,
    padFmMul: 1,
    padCutMul: 1,
    pluckCutMul: 1,
    drumGain: 1.15,
    bell: 0,
    ambience: {
      seed: 3003,
      thunder: { cut: 150, peak: 0.12, len: 1.5 },
      beds: [{ filter: 'highpass', cut: 4000, peak: 0.04, bars: 4 }],
    },
  },
  // 洞窟の湖: drops and a deep room; a few bell glints over the water.
  cave: {
    send: 0.5,
    padFmMul: 1,
    padCutMul: 1,
    pluckCutMul: 1,
    drumGain: 1,
    bell: 1,
    ambience: {
      seed: 3004,
      drips: { from: 1500, to: 600, peak: 0.05, len: 0.07 },
      bells: { peak: 0.04, notes: [1568, 2093] },
      beds: [{ filter: 'lowpass', cut: 300, peak: 0.05, modHz: 0.12, modDepth: 0.5, sweep: 100, bars: 4 }],
    },
  },
};

export const BATTLE_FIELDS = Object.keys(BATTLE_BACKDROPS) as BattleBackdropId[];
const FIELD_SEED: Record<BattleBackdropId, number> = {
  yard: 0,
  forest: 10,
  highland: 20,
  crypt: 30,
  storm: 40,
  cave: 50,
};

// The fight on one battlefield. The strong fight is the same song with the pad back, a snare on every beat and 20%
// more level; no new melody and no tempo change.
function battleStyle(field: BattleBackdropId, strong: boolean): MusicStyle {
  const color = FIELD_COLORS[field];
  const peakMul = strong ? BATTLE_TUNE.strongPeakMul : 1;
  const ambience = color.ambience
    ? {
        ...color.ambience,
        bells: color.ambience.bells && { ...color.ambience.bells, peak: color.ambience.bells.peak * color.bell },
      }
    : undefined;
  return {
    bpm: BATTLE_TUNE.bpm,
    root: 50,
    scale: 'dorian',
    prog: THEME_PROG,
    progChords: GUILD_PROG_CHORDS,
    send: color.send,
    padWave: 'sine',
    padCut: BATTLE_TUNE.padCut * color.padCutMul,
    padPeak: strong ? BATTLE_TUNE.padPeak * peakMul : 0,
    padAttack: BATTLE_TUNE.padAttack,
    padFm: { ratio: GUILD_TUNE.padRatio, amount: GUILD_TUNE.padAmount * color.padFmMul },
    mel: {
      pluck: true,
      ks: true,
      cut: BATTLE_TUNE.melodyCut * color.pluckCutMul,
      peak: BATTLE_TUNE.melodyPeak * peakMul,
      attack: 0,
      send: BATTLE_TUNE.melodySend,
      loop: LOOP_BARS * BAR,
      events: BATTLE_MELODY,
    },
    bass: {
      wave: 'sine',
      cut: BATTLE_TUNE.bassCut,
      peak: BATTLE_TUNE.bassPeak * peakMul,
      attack: 0.008,
      pat: BASS_EIGHTHS,
    },
    kick: KICK_SYNC,
    snare: strong ? SNARE_EVERY_BEAT : SNARE_BACK,
    hat: HAT_EIGHTHS,
    kit: { ...BATTLE_KIT, gain: color.drumGain * peakMul },
    ambience,
    human: human(2301 + FIELD_SEED[field] + (strong ? 5 : 0)),
  };
}

export const GL_MUSIC_STYLES: Record<string, MusicStyle> = {
  'gl.guild': GUILD,
  'gl.build': BUILD,
  'gl.dungeon': DUNGEON,
};
for (const field of BATTLE_FIELDS) {
  GL_MUSIC_STYLES[`gl.battle.${field}`] = battleStyle(field, false);
  GL_MUSIC_STYLES[`gl.strong.${field}`] = battleStyle(field, true);
}
Object.assign(MUSIC_STYLES, GL_MUSIC_STYLES);

// The scene a screen plays. The dungeon's screens take the dungeon song; a fight takes its battlefield's colour,
// and a strong fight takes the strong arrangement of the same colour.
export type MusicScene = 'guild' | 'build' | 'fight' | 'strong' | 'dungeon';
export const SCENE_MUSIC: Record<'guild' | 'build' | 'dungeon', string> = {
  guild: 'gl.guild',
  build: 'gl.build',
  dungeon: 'gl.dungeon',
};
export const MUSIC_SCENES: readonly MusicScene[] = ['guild', 'build', 'fight', 'strong', 'dungeon'];

// The upper leagues play every match on the strong arrangement; every league's last match does too.
export const STRONG_LEAGUES: readonly string[] = ['crypt', 'deep']; // 仮

export function isStrongMatch(index: number): boolean {
  const league = leagueOfMatch(index);
  if (!league) return false;
  if (STRONG_LEAGUES.includes(league.id)) return true;
  const indexes = leagueMatchIndexes(league);
  return indexes.length > 0 && indexes[indexes.length - 1] === index;
}

// The song a scene plays on a battlefield.
export function sceneMusic(scene: MusicScene, field: BattleBackdropId): string {
  if (scene === 'fight') return `gl.battle.${field}`;
  if (scene === 'strong') return `gl.strong.${field}`;
  return SCENE_MUSIC[scene];
}

// The short jingles are effects now, not songs: the screen's own music stays down for `ms` and comes back.
export type JingleKind = 'win' | 'lose' | 'conquest' | 'clear';
export const JINGLES: Record<JingleKind, { sound: SfxName; ms: number }> = {
  win: { sound: 'gl.win', ms: JINGLE_MS.win },
  lose: { sound: 'gl.lose', ms: JINGLE_MS.lose },
  conquest: { sound: 'gl.conquest', ms: JINGLE_MS.conquest },
  clear: { sound: 'gl.conquest', ms: JINGLE_MS.conquest },
};

// Layer levels per scene: the melody carries every song. A fight adds drums and a thin ambience; a strong fight brings
// the pad back. The arp and tension layers stay silent (no chord-tone arpeggio and no sawtooth ostinato).
const GL_LAYER_MIX: Record<string, Record<string, number>> = {
  guild: { pad: 0.9, mel: 0.9, arp: 0, bass: 0.35, drums: 0, tension: 0, amb: 0 },
  build: { pad: 0, mel: 1, arp: 0, bass: 0.4, drums: 0, tension: 0, amb: 0 },
  dungeon: { pad: 0.7, mel: 1, arp: 0, bass: 0, drums: 0, tension: 0, amb: 1 },
  field: { pad: 0.55, mel: 1, arp: 0, bass: 0.8, drums: 0.85, tension: 0, amb: 1 },
  boss: { pad: 0.7, mel: 1, arp: 0, bass: 1, drums: 1, tension: 0, amb: 1 },
};
Object.assign(LAYER_MIX, GL_LAYER_MIX);

const FADE_DEFAULT = 1.2; // 仮; the other mixes fade in at this time constant (s)
const FADE_SLOW = 2.5; // 仮; the guild, build and dungeon mixes come in slowly (time constant, s)
Object.assign(MUSIC, {
  fallback: 'gl.guild',
  mixOf: (name: string) => {
    if (name === 'gl.guild') return 'guild';
    if (name === 'gl.build') return 'build';
    if (name === 'gl.dungeon') return 'dungeon';
    if (name.startsWith('gl.strong.')) return 'boss';
    return 'field';
  },
  fadeOf: (mix: string) => {
    if (mix === 'guild' || mix === 'build' || mix === 'dungeon') return FADE_SLOW;
    return FADE_DEFAULT;
  },
});
