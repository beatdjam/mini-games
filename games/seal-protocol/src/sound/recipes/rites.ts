// The rites: the kagura bell and the place's answer, the altar, the chant with what gathers over it, the binding, the
// seal. All of it is tuned to D, so that it stays in tune with the music (recipes/music.ts).
import { recipes } from '../bank.ts';
import type { Kit, Partial3 } from '../kit.ts';

const JINGLE: readonly Partial3[] = [
  [1, 1, 0.42],
  [1.51, 0.5, 0.26],
  [2.24, 0.45, 0.2],
  [3.17, 0.2, 0.1],
];
// a bowl rings on and on, each partial as two that beat slowly against each other
function bowl(k: Kit, f: number, vol: number, decay: number, at = 0, soft = 0.002): void {
  for (const [ratio, gain, long] of [
    [1, 1, 1],
    [2.005, 0.42, 0.8],
    [3.01, 0.2, 0.55],
    [4.98, 0.08, 0.3],
  ]) {
    k.tone(f * ratio, decay * long, vol * gain, { at, a: soft });
    k.tone(f * ratio * 1.0022, decay * long, vol * gain * 0.6, { at, a: soft });
  }
}
// free reeds: a pure, slightly nasal tone that swells
const reed = (k: Kit, f: number, vol: number, dur: number, a: number, hold: number): void => {
  k.tone(f, dur, vol, { a, hold });
  k.tone(f * 2.003, dur, vol * 0.5, { a, hold });
  k.tone(f * 2.997, dur, vol * 0.36, { a, hold });
  k.tone(f * 4.006, dur, vol * 0.16, { a, hold });
};
const held = (notes: readonly number[]) => (k: Kit) => {
  for (const f of notes) {
    reed(k, f, 0.3, 6.6, 0.01, 6.55);
    reed(k, f * 1.0016, 0.22, 6.6, 0.01, 6.55);
  }
};
export const SHO = [
  [293.66, 440],
  [493.88, 587.33, 659.26],
  [739.99, 880, 1174.66],
] as const;

export const RITE_SOUNDS = recipes({
  // twelve small bells on a stem, shaken once
  bell: {
    bus: 'rite',
    len: 1.1,
    level: 0.3,
    takes: 3,
    wet: 0.7,
    draw: k => {
      const small = [2349, 2489, 2637, 2794, 2960, 3136, 3322, 3520, 2217, 2700, 3050, 3400];
      small.forEach((f, i) => {
        k.struck(f * k.rng.rand(0.99, 1.01), JINGLE, k.rng.rand(0.35, 1), 0.012 * i + k.rng.rand(0, 0.02));
        k.struck(f * k.rng.rand(0.99, 1.01), JINGLE, k.rng.rand(0.15, 0.5), 0.2 + 0.014 * i + k.rng.rand(0, 0.03));
      });
      k.noise('highpass', 6500, 0.2, 0.25, { a: 0.02 });
    },
  },
  // the place answers: three layers, each sung over the one before as the player comes nearer
  answerLow: {
    bus: 'rite',
    len: 6.5,
    level: 0.34,
    wet: 0.9,
    draw: k => bowl(k, 587.33, 1, 9, 0, 0.03),
  },
  answerMid: {
    bus: 'rite',
    len: 6.5,
    level: 0.28,
    wet: 0.9,
    draw: k => {
      bowl(k, 880, 1, 9, 0, 0.05);
      bowl(k, 293.66, 0.7, 9, 0.05, 0.08);
    },
  },
  answerHigh: {
    bus: 'rite',
    len: 6.5,
    level: 0.24,
    wet: 1,
    draw: k => {
      bowl(k, 1174.66, 0.8, 8, 0.06, 0.05);
      bowl(k, 1479.98, 0.6, 8, 0.14, 0.08);
      bowl(k, 1760, 0.4, 8, 0.22, 0.1);
      k.scatter(10, 0.3, 3, at => k.tone(k.rng.pick([2349.3, 2637, 2960, 3520]), 1.4, 0.07, { at, a: 0.02 }));
    },
  },
  altar: {
    bus: 'rite',
    len: 3.4,
    level: 0.42,
    wet: 0.6,
    draw: k => {
      k.tone(170, 0.12, 1, { to: 82 });
      k.noise('lowpass', 1400, 0.05, 0.7);
      k.tone(150, 0.1, 0.7, { at: 0.26, to: 80 });
      k.noise('bandpass', 2600, 0.24, 0.2, { at: 0.42, a: 0.1, am: [44, 1] });
      bowl(k, 587.33, 0.5, 2.6, 0.62);
    },
  },
  // a match, and the wick takes it
  candleLit: {
    bus: 'rite',
    len: 1.5,
    level: 0.38,
    takes: 2,
    reach: 7,
    wet: 0.4,
    draw: k => {
      k.noise('highpass', 2300, 0.13, 0.8, { a: 0.02, to: 4200 });
      k.noise('bandpass', 620, 0.55, 0.9, { at: 0.1, a: 0.07, to: 380, q: 0.8, am: [17, 0.5] });
      k.scatter(6, 0.25, 0.7, at => k.noise('highpass', 3600, 0.006, 0.4, { at }));
      bowl(k, 1174.66, 0.3, 1.2, 0.16, 0.01);
    },
  },
  // a breath, and the smoke
  candleOut: {
    bus: 'rite',
    len: 0.9,
    level: 0.38,
    takes: 2,
    reach: 9,
    wet: 0.4,
    draw: k => {
      k.noise('bandpass', 900, 0.22, 1, { a: 0.06, to: 330, q: 0.8 });
      k.noise('highpass', 4200, 0.5, 0.16, { at: 0.16, a: 0.03 });
      k.tone(587.33, 0.5, 0.3, { at: 0.08, a: 0.01, to: 494 });
    },
  },
  // the words of the rite, on one low note, with a fall at the end of each line
  chant: {
    bus: 'rite',
    len: 8,
    level: 0.4,
    loop: true,
    wet: 0.6,
    draw: k => {
      const words = 'aiaeouaoieaouaeiaoeauoie'.split('') as ('a' | 'i' | 'u' | 'e' | 'o')[]; // only vowels in it
      const beat = 0.36;
      const line = [1, 1, 1, 1, 1, 1, 1, 1.122, 1, 1, 0.891, 0.891];
      const sung = (n: number, vol: number, size: number, lag: number): void => {
        for (let half = 0; half < 2; half++) {
          const at = half * 4 + 0.25;
          const pitch = line.map((p, i) => [i * beat * 0.8, 146.83 * n * p] as const);
          const vowels = line.map((_, i) => [i * beat * 0.8 + lag, words[half * 12 + i]] as const);
          k.sing({ at, dur: 3.7, vol, a: 0.1, hold: 3.1, size, breath: 0.14, shake: 9, pitch, vowels });
        }
      };
      sung(1, 1, 1.12, 0);
      sung(1.003, 0.5, 1.02, 0.03);
      sung(0.5, 0.35, 1, 0.01);
      // the consonants: small breaths on the beat
      for (let half = 0; half < 2; half++)
        for (let i = 0; i < 12; i++)
          k.noise('bandpass', k.rng.pick([2400, 3300, 1500]), 0.045, 0.24, {
            at: half * 4 + 0.25 + i * beat * 0.8,
            q: 1.5,
            a: 0.01,
          });
    },
  },
  sho1: { bus: 'rite', len: 6, level: 0.15, loop: true, wet: 0.7, draw: held(SHO[0]) },
  sho2: { bus: 'rite', len: 6, level: 0.13, loop: true, wet: 0.7, draw: held(SHO[1]) },
  sho3: { bus: 'rite', len: 6, level: 0.12, loop: true, wet: 0.7, draw: held(SHO[2]) },
  // a bowl struck now and then over the chant; played higher as it goes on
  chantBell: { bus: 'rite', len: 3.4, level: 0.26, wet: 0.7, draw: k => bowl(k, 587.33, 1, 3.2) },
  // the chant broke off: everything that had gathered slides down and scatters
  chantBreak: {
    bus: 'rite',
    len: 1.8,
    level: 0.42,
    wet: 0.8,
    draw: k => {
      for (const f of [293.66, 440, 587.33, 739.99]) k.tone(f, 1.4, 0.3, { to: f * 0.56, a: 0.004, lp: 2600 });
      k.scatter(12, 0, 0.8, at => k.struck(k.rng.rand(1900, 3300), JINGLE, 0.2 * (1 - at), at));
      k.noise('bandpass', 1500, 0.8, 0.4, { to: 300 });
    },
  },
  // ---- the binding ----
  bindClose: {
    bus: 'rite',
    len: 2.6,
    level: 0.56,
    wet: 0.6,
    draw: k => {
      // rope pulled tight, then struck
      k.noise('bandpass', 700, 0.22, 0.9, { a: 0.18, to: 2100, q: 2, am: [60, 1] });
      k.tone(130, 0.3, 1, { at: 0.2, to: 52 });
      k.noise('lowpass', 2600, 0.06, 0.8, { at: 0.2 });
      bowl(k, 440, 0.4, 2.2, 0.2);
      bowl(k, 659.26, 0.25, 2, 0.21);
    },
  },
  // the rope holding: it is played higher as the binding runs out
  bindStrain: {
    bus: 'haunt',
    len: 3,
    level: 0.32,
    loop: true,
    reach: 14,
    wet: 0.4,
    draw: k => {
      const whole = { a: 0.01, hold: 3.55 };
      k.tone(147, 3.6, 0.6, { ...whole, wave: 'sawtooth', lp: 900, am: [13, 0.5] });
      k.tone(155.6, 3.6, 0.4, { ...whole, wave: 'sawtooth', lp: 900, am: [9, 0.6] });
      k.scatter(46, 0, 3.5, at => k.noise('bandpass', k.rng.rand(500, 1300), 0.03, k.rng.rand(0.2, 0.8), { at, q: 5 }));
    },
  },
  // a strand gives: the binding is about to break
  bindWarn: {
    bus: 'alarm',
    len: 0.3,
    level: 0.62,
    reach: 20,
    wet: 0.3,
    draw: k => {
      k.string(622, 0.28, 0.9, 0, 0.95);
      k.noise('highpass', 2600, 0.02, 0.7);
    },
  },
  bindSnap: {
    bus: 'alarm',
    len: 1.2,
    level: 0.66,
    reach: 20,
    wet: 0.4,
    draw: k => {
      k.noise('highpass', 1700, 0.05, 1);
      k.string(233, 1, 1, 0, 0.95);
      k.string(155.6, 1.1, 0.9, 0.015, 0.95);
      k.noise('bandpass', 1300, 0.35, 0.5, { a: 0.02, to: 3400 });
      k.tone(120, 0.4, 0.7, { to: 46 });
    },
  },
  // the protocol was wrong: the rope tears, and a chord that belongs to no key
  wrong: {
    bus: 'alarm',
    len: 2.8,
    level: 0.72,
    wet: 0.7,
    draw: k => {
      const hot = k.drive(0.9);
      k.noise('lowpass', 3800, 0.3, 1, { to: 160, out: hot });
      k.tone(110, 1, 0.9, { to: 29, out: hot });
      for (const f of [146.8, 155.6, 220, 233.1, 311.1])
        k.tone(f, 2.4, 0.17, { wave: 'sawtooth', lp: 1500, a: 0.01, to: f * 0.94 });
      k.struck(
        415,
        [
          [1, 0.5, 1.2],
          [1.41, 0.4, 1],
          [2.83, 0.3, 0.6],
        ],
        0.6,
        0.02,
      );
    },
  },
  // the end: a blow that empties the building, and then the whole chord, clean
  sealed: {
    bus: 'rite',
    len: 8,
    level: 0.86,
    wet: 0.9,
    draw: k => {
      k.noise('bandpass', 500, 0.7, 0.35, { a: 0.62, to: 3800, q: 1.2 });
      k.tone(110, 1.7, 1, { at: 0.7, to: 32, slide: 0.5 });
      k.noise('lowpass', 2400, 0.6, 0.6, { at: 0.7, to: 90 });
      for (const [f, v] of [
        [293.66, 0.34],
        [440, 0.3],
        [587.33, 0.3],
        [739.99, 0.2],
        [880, 0.2],
        [1174.66, 0.14],
      ])
        bowl(k, f, v, 7, 0.72);
      k.scatter(26, 0.8, 4.5, at => k.struck(k.rng.pick([2349, 2637, 2960, 3520, 3951]), JINGLE, 0.09, at));
    },
  },
});
