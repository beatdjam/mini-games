// The guild's music: one theme, arranged for each screen and battlefield. Every value is provisional (仮); the songs are
// tuned by listening, so the numbers live here and the player (engine/src/audio/music.ts) only reads the styles.
import { LAYER_MIX, MUSIC, MUSIC_STYLES, type MusicStyle } from '@engine/audio/index.ts';
import { leagueMatchIndexes, leagueOfMatch } from './leagues.ts';
import type { BattleBackdropId } from './view.ts';

// The theme: the chord loop and the melody pattern every arrangement keeps. arp: chord tone index (0-2, +3 = octave
// up), -1 = rest. prog: chord degrees of the loop.
const _ = -1;
export const THEME_PROG: number[] = [0, 5, 3, 4]; // 仮; i - VI - iv - v
export const THEME_ARP: number[] = [0, _, 2, _, 4, 3, _, 1, _, 2, _, 4, 5, _, 3, _]; // 仮; the lanterns' motif

// The guild's theme (provisional, 仮): D dorian, four bars, one note per beat. The current screens keep the older
// THEME_PROG / THEME_ARP arrangement; later songs can be built from this line.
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
export const THEME_BASS: readonly number[] = [38, 36, 43, 45]; // D2 | C2 | G2 | A2
export const THEME_BASS_END = 38; // D2; the last bar resolves A2 -> D2

// The guild: calm and slow, quiet enough to stay under a long visit.
const GUILD: MusicStyle = {
  bpm: 68, // 仮
  root: 43, // 仮; G2
  scale: 'harmonic', // 仮
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 820, // 仮
  arp: { wave: 'triangle', cut: 1500, echo: true, pat: THEME_ARP },
  bass: { wave: 'triangle', cut: 300, pat: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0] },
  kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
};

// The build screen: the guild's song with fewer instruments (the pad and the theme alone).
const BUILD: MusicStyle = {
  bpm: 60, // 仮
  root: 43, // 仮
  scale: 'harmonic',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 700,
  arp: { wave: 'triangle', cut: 1250, echo: true, pat: THEME_ARP },
};

// The six battlefields: the theme at another tempo, key, scale, set of instruments and rhythm.
const YARD: MusicStyle = {
  bpm: 116, // 仮; the training yard: light and quick
  root: 45, // 仮; A2
  scale: 'harmonic',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 1100,
  arp: { wave: 'square', cut: 1800, pat: THEME_ARP },
  bass: { wave: 'triangle', cut: 360, pat: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0] },
  kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
};

const FOREST: MusicStyle = {
  bpm: 90, // 仮; the forest: soft and woody
  root: 43,
  scale: 'harmonic',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 900,
  arp: { wave: 'triangle', cut: 1400, echo: true, pat: THEME_ARP },
  bass: { wave: 'triangle', cut: 320, pat: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 2, 0, 0, 0] },
  kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
};

const HIGHLAND: MusicStyle = {
  bpm: 104, // 仮; the highland: open and windy
  root: 46, // 仮; Bb2
  scale: 'minor',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 1000,
  arp: { wave: 'square', cut: 1700, pat: THEME_ARP },
  bass: { wave: 'square', cut: 380, pat: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 2, 0, 0, 0] },
  kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
};

const CRYPT: MusicStyle = {
  bpm: 74, // 仮; the crypt: dark and slow, a low drone and metal
  root: 38, // 仮; D2
  scale: 'phrygian',
  prog: THEME_PROG,
  padWave: 'sawtooth',
  padCut: 480,
  drone: true,
  arp: { wave: 'square', cut: 1000, echo: true, pat: THEME_ARP },
  bass: { wave: 'sawtooth', cut: 260, pat: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0] },
  kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  clank: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
};

const STORM: MusicStyle = {
  bpm: 138, // 仮; the storm: fast and driving
  root: 40, // 仮; E2
  scale: 'phrygian',
  prog: THEME_PROG,
  padWave: 'sawtooth',
  padCut: 900,
  arp: { wave: 'sawtooth', cut: 1600, pat: THEME_ARP },
  bass: { wave: 'sawtooth', cut: 420, pat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0] },
  kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
};

const CAVE: MusicStyle = {
  bpm: 66, // 仮; the cave: scarce and hollow
  root: 36, // 仮; C2
  scale: 'locrian',
  prog: THEME_PROG,
  padWave: 'triangle',
  padCut: 620,
  drone: true,
  wind: true,
  oct: -1,
  arp: { wave: 'triangle', cut: 1200, echo: true, pat: THEME_ARP },
  bass: { wave: 'triangle', cut: 260, pat: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0] },
  kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  hat: [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
};

// The short jingles: victory, defeat, a league conquest, and every league cleared. Each plays one pass and the page
// returns to the screen's song after its ms (the victory is one full bar; the others add a short tail).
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
  bass: { decay: 'exp', wave: 'triangle' as OscillatorType, cut: 240, peak: 0.16, attack: 0.01 }, // 仮; D2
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

const JINGLE_LOSE: MusicStyle = {
  bpm: 96, // 仮
  root: 38,
  scale: 'minor',
  prog: [0],
  padWave: 'triangle',
  padCut: 600,
  arp: { wave: 'triangle', cut: 900, echo: true, pat: [4, _, _, 2, _, _, 1, _, 0, _, _, 2, _, 1, _, 0] },
  bass: { wave: 'triangle', cut: 260, pat: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  kick: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

const JINGLE_CONQUEST: MusicStyle = {
  bpm: 132, // 仮
  root: 48, // 仮; C3
  scale: 'harmonic',
  prog: [0, 4],
  padWave: 'triangle',
  padCut: 1500,
  arp: { wave: 'square', cut: 2400, pat: [0, _, 2, 4, _, 5, _, 4, 2, _, 4, _, 5, _, 4, _] },
  bass: { wave: 'square', cut: 420, pat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 2, 0, 2, 0] },
  kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
};

const JINGLE_CLEAR: MusicStyle = {
  bpm: 100, // 仮
  root: 43,
  scale: 'harmonic',
  prog: [0, 3, 4],
  padWave: 'triangle',
  padCut: 1300,
  arp: { wave: 'triangle', cut: 2000, echo: true, pat: THEME_ARP },
  bass: { wave: 'triangle', cut: 360, pat: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0] },
  kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
};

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
// arrangement of it.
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
export const MUSIC_TUNE = {
  resultDuck: 0.55, // 仮; how far the music drops while a result frame is open
  jingleTailMs: 400, // 仮; ms added to one bar so the last note rings out
} as const;
const barMs = (bpm: number, bars: number): number => (240000 / bpm) * bars;
export const JINGLES: Record<JingleKind, { style: string; ms: number }> = {
  win: { style: 'gl.jingle.win', ms: barMs(150, 1) },
  lose: { style: 'gl.jingle.lose', ms: barMs(96, 1) + MUSIC_TUNE.jingleTailMs },
  conquest: { style: 'gl.jingle.conquest', ms: barMs(132, 2) + MUSIC_TUNE.jingleTailMs },
  clear: { style: 'gl.jingle.clear', ms: barMs(100, 2) + MUSIC_TUNE.jingleTailMs },
};

// Layer levels per scene: the guild keeps the drums faint and the build screen has none; a fight brings them in, and a
// jingle is mostly the theme and a beat.
const GL_LAYER_MIX: Record<string, Record<string, number>> = {
  guild: { pad: 0.9, arp: 0.5, bass: 0.3, drums: 0.25, tension: 0 },
  build: { pad: 0.8, arp: 0.45, bass: 0, drums: 0, tension: 0 },
  field: { pad: 0.75, arp: 0.8, bass: 0.7, drums: 0.85, tension: 0.12 },
  boss: { pad: 0.8, arp: 1, bass: 1, drums: 1, tension: 0.35 },
  jingle: { pad: 0.9, arp: 1, bass: 0.5, drums: 0.5, tension: 0, mel: 1 },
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
