// The instruments of the score: drums, low strings, plucked strings, a flute, and a machine under them. Each is drawn
// once at the pitch `ROOT` names and played faster or slower for the other notes.
import { recipes } from '../bank.ts';

export const D1 = 36.708;
export const D2 = D1 * 2;
export const D3 = D1 * 4;
export const D4 = D1 * 8;

export const MUSIC_SOUNDS = recipes({
  // the big drum's skin
  taiko: {
    bus: 'music',
    len: 1.1,
    level: 0.6,
    takes: 3,
    wet: 0.5,
    draw: (k, take) => {
      const v = 1 + (take - 1) * 0.02;
      k.tone(98 * v, 0.95, 1, { to: 58, slide: 0.14 });
      k.tone(156 * v, 0.3, 0.4, { to: 104 });
      k.noise('lowpass', 1300, 0.05, 0.8);
      k.noise('bandpass', 420, 0.12, 0.7);
      k.tone(236 * v, 0.12, 0.35, { to: 170 });
    },
  },
  // its rim
  rim: {
    bus: 'music',
    len: 0.16,
    level: 0.28,
    takes: 3,
    wet: 0.4,
    draw: (k, take) => {
      k.struck(
        1010 + take * 24,
        [
          [1, 1, 0.06],
          [1.83, 0.6, 0.04],
          [2.9, 0.3, 0.02],
        ],
        0.9,
      );
      k.noise('highpass', 2500, 0.012, 0.6);
    },
  },
  // the small, tight drum
  shime: {
    bus: 'music',
    len: 0.3,
    level: 0.32,
    takes: 3,
    wet: 0.35,
    draw: (k, take) => {
      k.tone(430 + take * 9, 0.14, 1, { to: 372 });
      k.tone(690, 0.07, 0.5, { to: 610 });
      k.noise('bandpass', 2100, 0.05, 0.6);
    },
  },
  kane: {
    bus: 'music',
    len: 0.7,
    level: 0.11,
    wet: 0.5,
    draw: k =>
      k.struck(
        1870,
        [
          [1, 1, 0.5],
          [1.48, 0.7, 0.36],
          [2.26, 0.5, 0.25],
          [3.41, 0.3, 0.12],
        ],
        0.7,
      ),
  },
  // cellos and a bass, bowed hard (D2)
  bow: {
    bus: 'music',
    len: 2.4,
    level: 0.3,
    wet: 0.4,
    draw: k => {
      for (const [n, cents] of [
        [1, 6],
        [1.004, 9],
        [0.5, 4],
        [2.003, 8],
      ])
        k.tone(D2 * n, 2.3, n > 1.5 ? 0.2 : 0.5, { a: 0.07, hold: 1.9, wave: 'sawtooth', lp: 720, vib: [5.2, cents] });
      k.noise('bandpass', 1300, 2.2, 0.05, { a: 0.05, hold: 1.8, q: 0.8 });
    },
  },
  // the machine: a filtered pulse (D2)
  pulse: {
    bus: 'music',
    len: 0.24,
    level: 0.24,
    draw: k => {
      k.tone(D2, 0.2, 0.7, { wave: 'sawtooth', lp: 520 });
      k.tone(D2 * 1.005, 0.2, 0.5, { wave: 'square', lp: 380 });
      k.tone(D1, 0.22, 0.6);
    },
  },
  // a lute struck with a big plectrum (D3)
  biwa: {
    bus: 'music',
    len: 1.5,
    level: 0.3,
    takes: 2,
    wet: 0.5,
    draw: k => {
      k.string(D3, 1.4, 1, 0, 0.9);
      k.noise('bandpass', 1700, 0.03, 0.7);
      k.tone(210, 0.05, 0.5, { to: 130 });
    },
  },
  koto: { bus: 'music', len: 2.6, level: 0.28, wet: 0.8, draw: k => k.string(D4, 2.5, 1, 0, 0.55) }, // D4
  // a bamboo flute, more air than tone (D4)
  flute: {
    bus: 'music',
    len: 2.8,
    level: 0.15,
    wet: 1,
    draw: k => {
      k.tone(D4, 2.6, 0.9, { a: 0.28, hold: 1.3, vib: [4.6, 22] });
      k.tone(D4 * 2, 2.4, 0.2, { a: 0.4, hold: 1, vib: [4.6, 22] });
      k.noise('bandpass', D4 * 2, 2.5, 0.5, { a: 0.1, hold: 1.2, q: 6 });
      k.noise('bandpass', 2300, 0.2, 0.2, { a: 0.03, q: 1 });
    },
  },
  // the reeds as one chord, swelling and going (D)
  reeds: {
    bus: 'music',
    len: 5.6,
    level: 0.15,
    wet: 0.9,
    draw: k => {
      for (const f of [440, 493.88, 587.33, 659.26, 880])
        for (const [n, gain] of [
          [1, 1],
          [2.003, 0.4],
          [2.997, 0.26],
        ])
          k.tone(f * n, 5.4, gain * 0.3, { a: 1.9, hold: 1.4 });
    },
  },
  // a low drone with a wound in it, for the sparse times (D1)
  dark: {
    bus: 'music',
    len: 7,
    level: 0.2,
    wet: 0.7,
    draw: k => {
      k.tone(D2, 6.8, 0.7, { a: 2.6, hold: 1.5, vib: [0.4, 20] });
      k.tone(D2 * 1.06, 6.8, 0.35, { a: 3, hold: 1 });
      k.tone(D1, 6.8, 0.5, { a: 2, hold: 2 });
      k.noise('bandpass', 330, 6.4, 0.16, { a: 3, q: 4 });
    },
  },
});
