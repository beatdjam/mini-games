// The guild's music: one theme, arranged for each screen and battlefield. Every value is provisional (仮); the songs are
// tuned by listening, so the numbers live here and the player (engine/src/audio/music.ts) only reads the styles.
import { LAYER_MIX, MUSIC, MUSIC_STYLES, type MusicStyle } from '@engine/audio/index.ts';
import { leagueMatchIndexes, leagueOfMatch } from './leagues.ts';
import type { BattleBackdropId } from './view.ts';

// ---- the theme ----

const BAR = 16; // 16th-note steps in one bar
const BEAT = 4; // steps in a quarter note

// The chord loop every arrangement keeps. A negative degree is one octave below the tonic, so the C stays under the D:
// i - VII - IV - v (Dm C G Am). The bass line follows THEME_BASS.
export const THEME_PROG: number[] = [0, -1, 3, 4]; // 仮
export const THEME_SCALE = 'dorian';
export const THEME_ROOT = 62; // D4
export const THEME_MELODY: readonly number[] = [
  // D4 F4 A4 G4
  62, 65, 69, 67,
  // F4 E4 D4 C4
  65, 64, 62, 60,
  // D4 F4 A4 B4
  62, 65, 69, 71,
  // A4 G4 E4 D4
  69, 67, 64, 62,
];
export const THEME_BASS: readonly number[] = [38, 36, 43, 45]; // 仮; D2 | C2 | G2 | A2
export const THEME_BASS_END = 38; // D2; the last bar resolves A2 -> D2

export const MUSIC_TUNE = {
  resultDuck: 0.55, // 仮; how far the music drops while a result frame is open
  jingleTailMs: 400, // 仮; ms added to one bar so the last note rings out
  humanGain: 0.1, // 仮; each note's volume moves by this fraction
  humanTime: 0.005, // 仮; s; each note's start moves by this much
} as const;

// The guild's song (provisional, 仮): the recipe's values. The circle is Dm Dm C B♭ Dm Dm G C; the triads are
// written in semitones because the B♭ is borrowed from outside D dorian. gainScale turns the recipe's 0..1 level
// into the engine's note peak, which sits under the music bus.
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

// The theme with half the notes (the build screen): beats 1 and 3 of each bar.
function thinnedCycle(bar: number): TuneNote[] {
  const notes: TuneNote[] = [];
  for (let b = 0; b < 4; b++) {
    const base = b * 4;
    notes.push({ note: THEME_MELODY[base], at: (bar + b) * BAR, len: BEAT * 1.5 });
    notes.push({ note: THEME_MELODY[base + 2], at: (bar + b) * BAR + BEAT * 2, len: BEAT * 1.5 });
  }
  return notes;
}
// The theme's phrase chopped short (a fight): each bar's four notes as eighth notes, then a rest.
function choppedCycle(bar: number): TuneNote[] {
  const notes: TuneNote[] = [];
  for (let b = 0; b < 4; b++)
    for (let i = 0; i < 4; i++) notes.push({ note: THEME_MELODY[b * 4 + i], at: (bar + b) * BAR + i * 2, len: 1.4 });
  return notes;
}
// Fragments only (the forest dungeon): the theme's F and A, two per four bars, with no B.
function fragmentCycle(bar: number): TuneNote[] {
  return [
    { note: THEME_MELODY[1], at: bar * BAR, len: BEAT * 2 },
    { note: THEME_MELODY[2], at: bar * BAR + BEAT * 2, len: BEAT * 1.5 },
    { note: THEME_MELODY[9], at: (bar + 2) * BAR, len: BEAT * 2 },
    { note: THEME_MELODY[8], at: (bar + 2) * BAR + BEAT * 2, len: BEAT * 1.5 },
  ];
}
function shift(notes: readonly TuneNote[], semitones: number): TuneNote[] {
  return notes.map(n => ({ ...n, note: n.note + semitones }));
}
// One pass of a cycle over `bars` bars; the final bar has no melody so the loop can breathe at its seam.
function loopOf(bars: number, cycle: (bar: number) => TuneNote[]): TuneNote[] {
  const notes: TuneNote[] = [];
  for (let bar = 0; bar < bars; bar += 4) notes.push(...cycle(bar));
  const lastBar = (bars - 1) * BAR;
  return notes.filter(n => n.at < lastBar);
}

const THEME_BARS = 32; // 仮; the build screen keeps the theme's 32-bar loop
const FIELD_BARS = 48; // 仮
const FOREST_BARS = 64; // 仮
const BUILD_MELODY = loopOf(THEME_BARS, thinnedCycle);
const BATTLE_MELODY = loopOf(FIELD_BARS, choppedCycle);
const FOREST_MELODY = loopOf(FOREST_BARS, fragmentCycle);

// A small, fixed variation in volume and timing for every note (仮). The seed keeps it the same on every run.
const human = (seed: number) => ({ gain: MUSIC_TUNE.humanGain, time: MUSIC_TUNE.humanTime, seed });

function plucked(bars: number, events: TuneNote[], cut: number, peak: number, send: number): Melody {
  return { pluck: true, cut, peak, attack: 0, send, loop: bars * BAR, events };
}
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
const BASS_SYNC = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 2, 0, 0, 1];

// Drum patterns (仮): syncopated, never a four-on-the-floor kick.
const KICK_SYNC = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0];
const KICK_HIGHLAND = [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
const KICK_SPARSE = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const KICK_ONE = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const SNARE_BACK = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const SNARE_OFF = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0];
const HAT_EIGHTHS = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0];
const HAT_BUSY = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1];
const CLANK_SPARSE = [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
const DRIP_SPARSE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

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
  prog: [0, 0, 6, 5, 0, 0, 3, 6], // the recipe's degrees; the triads are in GUILD_PROG_CHORDS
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

// The build screen: the thinned theme, no pad and no drums.
const BUILD: MusicStyle = {
  bpm: 72, // 仮
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 800, // 仮
  padPeak: 0.02, // 仮
  padAttack: 1.2,
  mel: flute(THEME_BARS, BUILD_MELODY, 2200, 0.14, 0.09, 0.25),
  bass: roundBass(BASS_ONE, 280, 0.1),
  human: human(2002),
};

// The six battlefields keep the fight's melody and differ in tempo, timbre, drums and a thin ambience.
const YARD: MusicStyle = {
  bpm: 112, // 仮
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 850, // 仮
  padPeak: 0.02,
  padAttack: 0.6,
  padVoices: 2,
  padDetune: 5,
  mel: plucked(FIELD_BARS, BATTLE_MELODY, 3400, 0.17, 0.16),
  bass: roundBass(BASS_EIGHTHS, 360, 0.13),
  kick: KICK_SYNC,
  snare: SNARE_BACK,
  hat: HAT_EIGHTHS,
  human: human(2101),
};

const FOREST: MusicStyle = {
  bpm: 100, // 仮; the forest dungeon: fragments over wind
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 700, // 仮
  padPeak: 0.026,
  padAttack: 1.6,
  padVoices: 2,
  padDetune: 7,
  wind: true,
  windLevel: 0.5, // 仮
  mel: plucked(FOREST_BARS, FOREST_MELODY, 2600, 0.13, 0.3),
  bass: roundBass(BASS_ONE, 260, 0.11),
  kick: KICK_ONE,
  human: human(2102),
};

const HIGHLAND: MusicStyle = {
  bpm: 118, // 仮
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 1000, // 仮
  padPeak: 0.02,
  padAttack: 0.8,
  padVoices: 2,
  padDetune: 5,
  mel: flute(FIELD_BARS, BATTLE_MELODY, 2400, 0.15, 0.06, 0.2),
  bass: roundBass(BASS_SYNC, 340, 0.13),
  kick: KICK_HIGHLAND,
  snare: SNARE_BACK,
  hat: HAT_EIGHTHS,
  human: human(2103),
};

const CRYPT: MusicStyle = {
  bpm: 104, // 仮; low drone and clank
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 520, // 仮
  padPeak: 0.03,
  padAttack: 1.2,
  padVoices: 2,
  padDetune: 8,
  drone: true,
  mel: plucked(FIELD_BARS, shift(BATTLE_MELODY, -12), 2200, 0.13, 0.25),
  bass: roundBass(BASS_ONE, 240, 0.12),
  kick: KICK_SPARSE,
  clank: CLANK_SPARSE,
  human: human(2104),
};

const STORM: MusicStyle = {
  bpm: 120, // 仮; the strongest wind and the densest drums
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 900, // 仮
  padPeak: 0.03,
  padAttack: 0.5,
  padVoices: 2,
  padDetune: 5,
  wind: true,
  windLevel: 1.5, // 仮
  mel: flute(FIELD_BARS, BATTLE_MELODY, 2800, 0.17, 0.04, 0.16),
  bass: roundBass(BASS_EIGHTHS, 420, 0.14),
  kick: KICK_SYNC,
  snare: SNARE_OFF,
  hat: HAT_BUSY,
  human: human(2105),
};

const CAVE: MusicStyle = {
  bpm: 100, // 仮; low, sparse and full of water drops
  root: 50,
  scale: 'dorian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 600, // 仮
  padPeak: 0.025,
  padAttack: 1.4,
  padVoices: 2,
  padDetune: 8,
  drone: true,
  mel: plucked(FIELD_BARS, shift(BATTLE_MELODY, -12), 2000, 0.12, 0.35),
  bass: roundBass(BASS_ONE, 240, 0.11),
  kick: KICK_ONE,
  drip: DRIP_SPARSE,
  human: human(2106),
};

// ---- the jingles ----
// The victory jingle (provisional, 仮): the theme's ending lifted to A4 -> C5 -> D5 and held. Three voices only:
// a plucked melody, a D2 bass and a thin pad. One bar at bpm 150 is about 1.6 s.
export const JINGLE_WIN_TUNE = {
  bpm: 150, // 仮
  melody: {
    decay: 'exp',
    pluck: true,
    cut: 3200, // 仮; Hz, the string loop's lowpass
    peak: 0.18, // 仮
    send: 0.2, // 仮
    events: [
      { note: 69, at: 0, len: 4 }, // A4
      { note: 72, at: 4, len: 4 }, // C5
      { note: 74, at: 8, len: 8 }, // D5, held
    ],
  },
  bass: { decay: 'exp', wave: 'sine' as OscillatorType, cut: 240, peak: 0.16, attack: 0.01 }, // 仮; D2
  pad: { decay: 'exp', wave: 'triangle' as OscillatorType, cut: 1100, peak: 0.03, attack: 0.2 }, // 仮; thin
} as const;

const JINGLE_WIN: MusicStyle = {
  bpm: JINGLE_WIN_TUNE.bpm,
  root: 50, // 仮; D3: the bass plays an octave below (D2) and the pad an octave above
  scale: 'dorian',
  prog: [0],
  padWave: JINGLE_WIN_TUNE.pad.wave,
  padCut: JINGLE_WIN_TUNE.pad.cut,
  padPeak: JINGLE_WIN_TUNE.pad.peak,
  padAttack: JINGLE_WIN_TUNE.pad.attack,
  padVoices: 2,
  padDetune: 6,
  mel: {
    pluck: JINGLE_WIN_TUNE.melody.pluck,
    cut: JINGLE_WIN_TUNE.melody.cut,
    peak: JINGLE_WIN_TUNE.melody.peak,
    attack: 0,
    send: JINGLE_WIN_TUNE.melody.send,
    events: JINGLE_WIN_TUNE.melody.events,
  },
  bass: {
    wave: JINGLE_WIN_TUNE.bass.wave,
    cut: JINGLE_WIN_TUNE.bass.cut,
    len: 16,
    peak: JINGLE_WIN_TUNE.bass.peak,
    attack: JINGLE_WIN_TUNE.bass.attack,
    pat: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
};

// The other jingles share the victory's three voices (a plucked line, a round bass and a thin pad) (仮).
const JINGLE_VOICES = {
  pluckCut: 3000,
  pluckPeak: 0.17,
  send: 0.22,
  padCut: 1000,
  padPeak: 0.03,
  padAttack: 0.25,
  bassCut: 240,
  bassPeak: 0.14,
} as const;

function jingle(bpm: number, prog: number[], events: TuneNote[], bars: number, seed: number): MusicStyle {
  return {
    bpm,
    root: 50,
    scale: 'dorian',
    prog,
    padWave: 'triangle',
    padCut: JINGLE_VOICES.padCut,
    padPeak: JINGLE_VOICES.padPeak,
    padAttack: JINGLE_VOICES.padAttack,
    padVoices: 2,
    padDetune: 6,
    mel: {
      pluck: true,
      cut: JINGLE_VOICES.pluckCut,
      peak: JINGLE_VOICES.pluckPeak,
      attack: 0,
      send: JINGLE_VOICES.send,
      loop: bars * BAR,
      events,
    },
    bass: {
      wave: 'sine',
      cut: JINGLE_VOICES.bassCut,
      peak: JINGLE_VOICES.bassPeak,
      attack: 0.01,
      len: BAR,
      pat: BASS_ONE,
    },
    human: human(seed),
  };
}

// D5 C5 A4 F4: the theme's notes falling and fading (仮).
const JINGLE_LOSE_EVENTS: TuneNote[] = [
  { note: 74, at: 0, len: 2 },
  { note: 72, at: 3, len: 2 },
  { note: 69, at: 6, len: 3 },
  { note: 65, at: 9, len: 7 },
];
// A C D F G A D: the theme's notes rising twice as long as the victory (仮).
const JINGLE_CONQUEST_EVENTS: TuneNote[] = [
  { note: 69, at: 0, len: 2 },
  { note: 72, at: 4, len: 2 },
  { note: 74, at: 8, len: 2 },
  { note: 77, at: 12, len: 2 },
  { note: 79, at: 16, len: 2 },
  { note: 81, at: 20, len: 4 },
  { note: 74, at: 24, len: 6 },
];
// The theme's last two bars (D F A B | A G E D) (仮).
const JINGLE_CLEAR_EVENTS: TuneNote[] = [
  { note: 62, at: 0, len: 3 },
  { note: 65, at: 4, len: 3 },
  { note: 69, at: 8, len: 3 },
  { note: 71, at: 12, len: 4 },
  { note: 69, at: 16, len: 3 },
  { note: 67, at: 20, len: 3 },
  { note: 64, at: 24, len: 3 },
  { note: 62, at: 28, len: 4 },
];

const JINGLE_LOSE = jingle(76, [0], JINGLE_LOSE_EVENTS, 1, 3201);
const JINGLE_CONQUEST = jingle(126, [0, 4], JINGLE_CONQUEST_EVENTS, 2, 3202);
const JINGLE_CLEAR = jingle(92, [3, 4], JINGLE_CLEAR_EVENTS, 2, 3203);

export const GL_MUSIC_STYLES: Record<string, MusicStyle> = {
  'gl.guild': GUILD,
  'gl.build': BUILD,
  'gl.fieldYard': YARD,
  'gl.fieldForest': FOREST,
  'gl.fieldHighland': HIGHLAND,
  'gl.fieldCrypt': CRYPT,
  'gl.fieldStorm': STORM,
  'gl.fieldCave': CAVE,
  'gl.jingle.win': JINGLE_WIN,
  'gl.jingle.lose': JINGLE_LOSE,
  'gl.jingle.conquest': JINGLE_CONQUEST,
  'gl.jingle.clear': JINGLE_CLEAR,
};
Object.assign(MUSIC_STYLES, GL_MUSIC_STYLES);

// The scene a screen plays. A fight and a strong fight take the battlefield's song; strong plays the engine's boss
// arrangement of it (same melody, more drums and a faster bass).
export type MusicScene = 'guild' | 'build' | 'fight' | 'strong';
export const SCENE_MUSIC: Record<MusicScene, string> = {
  guild: 'gl.guild',
  build: 'gl.build',
  fight: 'gl.fieldYard',
  strong: 'gl.fieldYard',
};
export const FIELD_MUSIC: Record<BattleBackdropId, string> = {
  yard: 'gl.fieldYard',
  forest: 'gl.fieldForest',
  highland: 'gl.fieldHighland',
  crypt: 'gl.fieldCrypt',
  storm: 'gl.fieldStorm',
  cave: 'gl.fieldCave',
};
export const MUSIC_SCENES: readonly MusicScene[] = ['guild', 'build', 'fight', 'strong'];

// The upper leagues play every match on the strong arrangement; every league's last match does too.
export const STRONG_LEAGUES: readonly string[] = ['crypt', 'deep']; // 仮

export function isStrongMatch(index: number): boolean {
  const league = leagueOfMatch(index);
  if (!league) return false;
  if (STRONG_LEAGUES.includes(league.id)) return true;
  const indexes = leagueMatchIndexes(league);
  return indexes.length > 0 && indexes[indexes.length - 1] === index;
}

// The song a scene plays on a battlefield. The guild and the build screen keep their own; a fight walks the field's.
export function sceneMusic(scene: MusicScene, field: BattleBackdropId): string {
  if (scene === 'guild' || scene === 'build') return SCENE_MUSIC[scene];
  return FIELD_MUSIC[field];
}

// The short jingles and how long each plays before the screen's song comes back.
export type JingleKind = 'win' | 'lose' | 'conquest' | 'clear';
const barMs = (bpm: number, bars: number): number => (240000 / bpm) * bars;
export const JINGLES: Record<JingleKind, { style: string; ms: number }> = {
  win: { style: 'gl.jingle.win', ms: barMs(150, 1) },
  lose: { style: 'gl.jingle.lose', ms: barMs(76, 1) + MUSIC_TUNE.jingleTailMs },
  conquest: { style: 'gl.jingle.conquest', ms: barMs(126, 2) + MUSIC_TUNE.jingleTailMs },
  clear: { style: 'gl.jingle.clear', ms: barMs(92, 2) + MUSIC_TUNE.jingleTailMs },
};

// Layer levels per scene: the melody carries every song. A fight adds a thin pad and drums; a jingle is melody, bass
// and pad. The arp and tension layers stay silent (no chord-tone arpeggio and no sawtooth ostinato).
const GL_LAYER_MIX: Record<string, Record<string, number>> = {
  guild: { pad: 0.9, mel: 0.9, arp: 0, bass: 0.35, drums: 0, tension: 0 },
  build: { pad: 0, mel: 1, arp: 0, bass: 0.4, drums: 0, tension: 0 },
  field: { pad: 0.55, mel: 1, arp: 0, bass: 0.8, drums: 0.85, tension: 0 },
  boss: { pad: 0.7, mel: 1, arp: 0, bass: 1, drums: 1, tension: 0 },
  jingle: { pad: 0.9, mel: 1, arp: 0, bass: 0.5, drums: 0, tension: 0 },
};
Object.assign(LAYER_MIX, GL_LAYER_MIX);

const FADE_DEFAULT = 1.2; // 仮; the other mixes fade in at this time constant (s)
const FADE_SLOW = 2.5; // 仮; the guild and build mixes come in slowly (time constant, s)
const FADE_JINGLE = 0.15; // 仮; a jingle comes in at once (time constant, s)
Object.assign(MUSIC, {
  fallback: 'gl.guild',
  mixOf: (name: string, boss: boolean) => {
    if (boss) return 'boss';
    if (name === 'gl.guild') return 'guild';
    if (name === 'gl.build') return 'build';
    if (name.startsWith('gl.jingle.')) return 'jingle';
    return 'field';
  },
  fadeOf: (mix: string) => {
    if (mix === 'guild' || mix === 'build') return FADE_SLOW;
    if (mix === 'jingle') return FADE_JINGLE;
    return FADE_DEFAULT;
  },
});
