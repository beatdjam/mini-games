// The three anomalies. Each has one theme, tied to its rule:
//   mikaeri  the wood of a neck turning, in the dark behind you; watched, it is silent
//   yobigoe  a voice calling "ooi"; the surer it is of you, the shorter and nearer the calls
//   hikui    the hum of a fluorescent lamp and wings against it; both grow with the light it has eaten
import { recipes } from '../bank.ts';
import type { Kit } from '../kit.ts';

// wood turning on wood: slips, faster or slower
function creak(k: Kit, at: number, dur: number, from: number, to: number, vol: number, f = 430): void {
  let t = 0;
  while (t < dur) {
    const slips = from + ((to - from) * t) / dur;
    const v = f * k.rng.rand(0.94, 1.06) * (1 + (0.25 * t) / dur);
    k.struck(
      v,
      [
        [1, 1, 0.03],
        [2.13, 0.6, 0.022],
        [3.71, 0.4, 0.014],
      ],
      vol * k.rng.rand(0.5, 1),
      at + t,
    );
    t += k.rng.rand(0.7, 1.3) / slips;
  }
}
const WOMAN = 1.14;
// a fluorescent tube on 50 Hz mains
function hum(k: Kit, at: number, dur: number, vol: number, a: number, bend = 1): void {
  for (const [n, gain] of [
    [1, 1],
    [2, 0.6],
    [3, 0.34],
    [5, 0.2],
    [7, 0.13],
    [11, 0.07],
  ])
    k.tone(100 * n, dur, vol * gain, { at, a, to: 100 * n * bend, hold: dur * 0.3 });
}
const wings = (k: Kit, at: number, dur: number, vol: number, hz: number, f = 1500): void => {
  k.noise('bandpass', f, dur, vol, { at, a: dur * 0.4, q: 1.1, am: [hz, 1], hold: dur * 0.3 });
  k.noise('bandpass', f * 2.3, dur, vol * 0.45, { at, a: dur * 0.4, q: 1.6, am: [hz * 1.31, 1], hold: dur * 0.3 });
};

// the high note every opening ends on (D6 and the A over it)
const now = (k: Kit, at: number): void => {
  k.struck(
    1174.66,
    [
      [1, 0.8, 0.6],
      [1.498, 0.5, 0.5],
      [2.996, 0.2, 0.25],
    ],
    0.62,
    at,
  );
};

export const ANOMALY_SOUNDS = recipes({
  // ---- mikaeri ----
  mikaeriMove: {
    bus: 'haunt',
    len: 4,
    level: 0.6,
    loop: true,
    reach: 6,
    wet: 0.4,
    draw: k => {
      creak(k, 0, 4.55, 17, 17, 0.7);
      // bare feet, light and too quick
      for (let i = 0; i < 25; i++) {
        const at = i * 0.182;
        k.tone(170, 0.04, 0.55, { at, to: 95 });
        k.noise('lowpass', 900, 0.03, 0.45, { at });
      }
      k.noise('bandpass', 560, 4.6, 0.12, { q: 2, a: 0.01, hold: 4.55 });
    },
  },
  mikaeriSign: {
    bus: 'haunt',
    len: 1.9,
    level: 0.4,
    takes: 2,
    reach: 9,
    wet: 0.9,
    draw: k => {
      creak(k, 0, 0.7, 9, 24, 0.8, 380);
      creak(k, 1.05, 0.6, 26, 10, 0.6, 420);
    },
  },
  mikaeriAppear: {
    bus: 'alarm',
    len: 2.2,
    level: 0.56,
    reach: 12,
    wet: 0.6,
    draw: k => {
      creak(k, 0, 0.55, 14, 60, 1, 520);
      k.struck(
        622,
        [
          [1, 0.6, 1.5],
          [1.06, 0.6, 1.4],
          [2.41, 0.3, 0.8],
        ],
        0.5,
        0.56,
      );
      k.tone(62, 1.2, 0.9, { at: 0.56, to: 41 });
    },
  },
  mikaeriHunt: {
    bus: 'alarm',
    len: 1.3,
    level: 0.5,
    reach: 12,
    wet: 0.4,
    draw: k => {
      creak(k, 0, 0.9, 20, 70, 1, 480);
      for (let i = 0; i < 9; i++) k.tone(180, 0.045, 0.7, { at: 0.9 * (1 - 0.82 ** i), to: 90 });
      k.noise('bandpass', 500, 1.1, 0.4, { a: 0.8, to: 1700, q: 1.6 });
    },
  },
  mikaeriStrike: {
    bus: 'alarm',
    len: 0.7,
    level: 0.85,
    reach: 14,
    wet: 0.3,
    draw: k => {
      k.struck(
        700,
        [
          [1, 1, 0.2],
          [2.3, 0.7, 0.14],
          [4.2, 0.4, 0.09],
        ],
        1,
      );
      k.noise('bandpass', 2400, 0.3, 0.8, { to: 500, a: 0.004 });
      k.noise('bandpass', 1150, 0.16, 0.9, { a: 0.002, q: 1 });
      k.tone(120, 0.4, 0.45, { to: 40 });
    },
  },
  mikaeriReel: {
    bus: 'haunt',
    len: 0.8,
    level: 0.5,
    reach: 9,
    wet: 0.4,
    draw: k => {
      creak(k, 0, 0.6, 66, 14, 1, 560);
      k.tone(210, 0.2, 0.6, { to: 90 });
    },
  },
  mikaeriGone: {
    bus: 'haunt',
    len: 1.6,
    level: 0.4,
    reach: 10,
    wet: 0.9,
    draw: k => {
      creak(k, 0, 1.2, 40, 5, 0.8, 360);
      k.noise('bandpass', 1300, 1.2, 0.3, { to: 260, a: 0.05, q: 1.2 });
    },
  },
  mikaeriRage: {
    bus: 'alarm',
    len: 1.8,
    level: 0.66,
    reach: 14,
    wet: 0.5,
    draw: k => {
      creak(k, 0, 1.6, 90, 30, 1, 600);
      creak(k, 0.05, 1.6, 70, 26, 0.8, 410);
      k.tone(74, 1.4, 0.8, { to: 48, a: 0.02 });
    },
  },
  // ---- yobigoe ----
  yobigoeBreath: {
    bus: 'haunt',
    len: 5,
    level: 0.2,
    loop: true,
    reach: 6,
    wet: 0.7,
    draw: k => {
      const o = { dur: 5.6, a: 0.02, hold: 5.4, size: WOMAN, breath: 0.9, shake: 30 };
      k.sing({
        ...o,
        vol: 0.7,
        pitch: [
          [0, 196],
          [5.6, 196],
        ],
        vowels: [
          [0, 'n'],
          [1.5, 'u'],
          [3, 'o'],
          [5, 'n'],
        ],
      });
      k.sing({
        ...o,
        vol: 0.4,
        pitch: [
          [0, 207],
          [5.6, 207],
        ],
        vowels: [
          [0, 'u'],
          [2.4, 'n'],
          [4.6, 'u'],
        ],
      });
    },
  },
  // "ooi", from somewhere in the building
  yobigoeFar: {
    bus: 'haunt',
    len: 2,
    level: 0.24,
    takes: 3,
    reach: 11,
    wet: 1.1,
    draw: (k, take) => {
      const f = [262, 233, 277][take];
      k.sing({
        dur: 1.8,
        vol: 1,
        a: 0.16,
        hold: 1,
        size: WOMAN,
        breath: 0.3,
        shake: 22,
        pitch: [
          [0, f * 0.94],
          [0.25, f],
          [0.95, f * 1.02],
          [1.25, f * 1.22],
          [1.75, f * 0.98],
        ],
        vowels: [
          [0, 'o'],
          [0.95, 'o'],
          [1.25, 'i'],
          [1.8, 'i'],
        ],
      });
    },
  },
  yobigoeCall: {
    bus: 'haunt',
    len: 1.3,
    level: 0.28,
    takes: 3,
    reach: 8,
    wet: 0.7,
    draw: (k, take) => {
      const f = [277, 262, 294][take];
      k.sing({
        dur: 1.15,
        vol: 1,
        a: 0.08,
        hold: 0.7,
        size: WOMAN,
        breath: 0.35,
        shake: 26,
        pitch: [
          [0, f * 0.95],
          [0.5, f],
          [0.72, f * 1.26],
          [1.1, f * 1.05],
        ],
        vowels: [
          [0, 'o'],
          [0.5, 'o'],
          [0.75, 'i'],
          [1.1, 'i'],
        ],
      });
    },
  },
  // it has heard something: "n?"
  yobigoeHear: {
    bus: 'alarm',
    len: 0.7,
    level: 0.32,
    reach: 12,
    wet: 0.5,
    draw: k =>
      k.sing({
        dur: 0.55,
        vol: 1,
        a: 0.05,
        hold: 0.3,
        size: WOMAN,
        breath: 0.2,
        pitch: [
          [0, 247],
          [0.2, 240],
          [0.5, 392],
        ],
        vowels: [
          [0, 'n'],
          [0.5, 'a'],
        ],
      }),
  },
  yobigoeHunt: {
    bus: 'haunt',
    len: 0.75,
    level: 0.38,
    takes: 3,
    reach: 9,
    wet: 0.5,
    draw: (k, take) => {
      const f = [330, 349, 311][take];
      // three throats that do not agree
      for (const [n, bend] of [
        [1, 0],
        [1.06, 0.02],
        [0.5, 0.01],
      ])
        k.sing({
          at: bend,
          dur: 0.62,
          vol: 0.6,
          a: 0.04,
          hold: 0.35,
          size: WOMAN,
          breath: 0.5,
          shake: 45,
          pitch: [
            [0, f * n],
            [0.28, f * n * 1.05],
            [0.6, f * n * 1.4],
          ],
          vowels: [
            [0, 'o'],
            [0.3, 'a'],
            [0.6, 'i'],
          ],
        });
    },
  },
  yobigoeAppear: {
    bus: 'alarm',
    len: 2.2,
    level: 0.42,
    reach: 12,
    wet: 0.8,
    draw: k => {
      for (const n of [1, 1.06, 1.5, 0.5])
        k.sing({
          dur: 1.9,
          vol: 0.5,
          a: 0.5,
          hold: 0.7,
          size: WOMAN,
          breath: 0.6,
          shake: 50,
          pitch: [
            [0, 180 * n],
            [1.1, 233 * n],
            [1.9, 220 * n],
          ],
          vowels: [
            [0, 'n'],
            [0.8, 'o'],
            [1.6, 'a'],
          ],
        });
      k.tone(58, 1.6, 0.4, { a: 0.4 });
    },
  },
  yobigoeStart: {
    bus: 'alarm',
    len: 1.2,
    level: 0.42,
    reach: 12,
    wet: 0.5,
    draw: k => {
      // a breath in, then the call
      k.noise('bandpass', 1500, 0.4, 0.6, { a: 0.32, to: 3100, q: 1.4 });
      for (const n of [1, 1.08])
        k.sing({
          at: 0.36,
          dur: 0.75,
          vol: 0.8,
          a: 0.03,
          hold: 0.45,
          size: WOMAN,
          breath: 0.4,
          shake: 50,
          pitch: [
            [0, 294 * n],
            [0.6, 494 * n],
          ],
          vowels: [
            [0, 'o'],
            [0.4, 'a'],
          ],
        });
    },
  },
  yobigoeStrike: {
    bus: 'alarm',
    len: 0.9,
    level: 0.74,
    reach: 14,
    wet: 0.4,
    draw: k => {
      for (const n of [1, 1.09, 0.51])
        k.sing({
          dur: 0.7,
          vol: 0.8,
          a: 0.01,
          hold: 0.25,
          size: WOMAN,
          breath: 0.8,
          shake: 80,
          pitch: [
            [0, 523 * n],
            [0.6, 330 * n],
          ],
          vowels: [
            [0, 'a'],
            [0.6, 'e'],
          ],
        });
      k.tone(120, 0.4, 0.8, { to: 42 });
    },
  },
  yobigoeReel: {
    bus: 'haunt',
    len: 0.8,
    level: 0.42,
    reach: 9,
    wet: 0.5,
    draw: k => {
      for (const n of [1, 0.94])
        k.sing({
          dur: 0.65,
          vol: 0.8,
          a: 0.01,
          size: WOMAN,
          breath: 0.6,
          shake: 70,
          pitch: [
            [0, 440 * n],
            [0.6, 175 * n],
          ],
          vowels: [
            [0, 'e'],
            [0.5, 'u'],
          ],
        });
    },
  },
  yobigoeGone: {
    bus: 'haunt',
    len: 2.2,
    level: 0.26,
    reach: 10,
    wet: 1.2,
    draw: k =>
      k.sing({
        dur: 2,
        vol: 1,
        a: 0.1,
        size: WOMAN,
        breath: 1,
        shake: 30,
        pitch: [
          [0, 262],
          [1.9, 165],
        ],
        vowels: [
          [0, 'o'],
          [1, 'u'],
          [1.9, 'n'],
        ],
      }),
  },
  yobigoeRage: {
    bus: 'alarm',
    len: 1.9,
    level: 0.68,
    reach: 14,
    wet: 0.6,
    draw: k => {
      for (const n of [1, 1.06, 1.41, 0.5, 0.53])
        k.sing({
          at: 0.02 * n,
          dur: 1.7,
          vol: 0.5,
          a: 0.04,
          hold: 1,
          size: WOMAN,
          breath: 0.6,
          shake: 90,
          pitch: [
            [0, 294 * n],
            [0.6, 415 * n],
            [1.6, 247 * n],
          ],
          vowels: [
            [0, 'o'],
            [0.5, 'a'],
            [1.6, 'o'],
          ],
        });
    },
  },
  // ---- hikui ----
  hikuiHum: {
    bus: 'haunt',
    len: 4,
    level: 0.3,
    loop: true,
    reach: 6,
    wet: 0.3,
    draw: k => {
      const whole = { a: 0.01, hold: 4.55 };
      for (const [n, gain] of [
        [1, 1],
        [2, 0.7],
        [3, 0.4],
        [5, 0.26],
        [7, 0.18],
        [11, 0.1],
        [15, 0.06],
      ])
        k.tone(100 * n + (n > 2 ? 0.25 * n : 0), 4.6, gain * 0.5, { ...whole });
      k.noise('highpass', 5200, 4.6, 0.05, { ...whole, am: [100, 1] });
      // the starter ticks
      k.scatter(9, 0.2, 3.9, at => k.noise('highpass', 3000, 0.008, 0.5, { at }));
    },
  },
  hikuiWing: {
    bus: 'haunt',
    len: 3,
    level: 0.44,
    loop: true,
    reach: 6,
    wet: 0.35,
    draw: k => {
      const whole = { a: 0.01, hold: 3.55 };
      k.noise('bandpass', 1200, 3.6, 0.8, { ...whole, q: 1, am: [27, 1] });
      k.noise('bandpass', 2700, 3.6, 0.4, { ...whole, q: 1.5, am: [33.7, 1] });
      // it knocks against the glass
      k.scatter(12, 0, 3, at => {
        k.struck(
          k.rng.rand(1900, 2500),
          [
            [1, 1, 0.03],
            [1.7, 0.5, 0.02],
          ],
          0.4,
          at,
        );
      });
    },
  },
  hikuiSign: {
    bus: 'haunt',
    len: 1.8,
    level: 0.36,
    takes: 2,
    reach: 9,
    wet: 0.6,
    draw: k => {
      k.scatter(7, 0, 0.7, at => hum(k, at, 0.07, 0.4, 0.004));
      hum(k, 0.75, 0.9, 0.5, 0.05, 0.97);
      wings(k, 0.7, 1, 0.4, 24);
    },
  },
  hikuiAppear: {
    bus: 'alarm',
    len: 2,
    level: 0.54,
    reach: 12,
    wet: 0.4,
    draw: k => {
      hum(k, 0, 1.7, 0.7, 0.9, 0.84);
      wings(k, 0, 1.8, 1, 19, 1100);
      k.tone(50, 1.6, 0.8, { a: 0.9 });
    },
  },
  hikuiHunt: {
    bus: 'alarm',
    len: 1.1,
    level: 0.52,
    reach: 12,
    wet: 0.4,
    draw: k => {
      hum(k, 0, 0.95, 0.5, 0.6, 1.5);
      wings(k, 0, 1, 1.2, 38, 1700);
      k.struck(
        2100,
        [
          [1, 0.6, 0.05],
          [1.8, 0.4, 0.04],
        ],
        0.7,
        0.02,
      );
    },
  },
  hikuiStrike: {
    bus: 'alarm',
    len: 0.9,
    level: 0.72,
    reach: 14,
    wet: 0.3,
    draw: k => {
      const hot = k.drive(1);
      k.tone(100, 0.4, 0.9, { wave: 'sawtooth', lp: 2600, out: hot });
      k.noise('highpass', 2500, 0.2, 0.7, { am: [100, 1], out: hot });
      k.tone(86, 0.5, 0.8, { to: 36 });
      wings(k, 0.05, 0.5, 0.7, 45);
    },
  },
  hikuiReel: {
    bus: 'haunt',
    len: 0.8,
    level: 0.48,
    reach: 9,
    wet: 0.4,
    draw: k => {
      hum(k, 0, 0.5, 0.8, 0.005, 0.5);
      wings(k, 0, 0.7, 0.9, 52, 2100);
      k.scatter(8, 0, 0.4, at => k.noise('highpass', 3500, 0.01, 0.6, { at }));
    },
  },
  hikuiGone: {
    bus: 'haunt',
    len: 1.5,
    level: 0.38,
    reach: 10,
    wet: 0.7,
    draw: k => {
      hum(k, 0, 1, 0.6, 0.01, 0.4);
      wings(k, 0, 1.3, 0.8, 30, 2400);
      k.struck(2900, [[1, 0.4, 0.05]], 0.7);
    },
  },
  hikuiRage: {
    bus: 'alarm',
    len: 1.8,
    level: 0.66,
    reach: 14,
    wet: 0.4,
    draw: k => {
      const hot = k.drive(0.9);
      k.tone(100, 1.5, 0.6, { wave: 'sawtooth', lp: 1900, to: 62, out: hot });
      k.tone(106, 1.5, 0.5, { wave: 'sawtooth', lp: 1900, to: 71, out: hot });
      wings(k, 0, 1.7, 1.2, 41, 1300);
    },
  },
  // a lamp that is eaten: the tube sings up, goes out, and the glass cools
  eaten: {
    bus: 'haunt',
    len: 1.6,
    level: 0.5,
    reach: 10,
    wet: 0.5,
    draw: k => {
      k.tone(400, 0.32, 0.5, { a: 0.26, to: 1700, wave: 'sawtooth', lp: 4000, am: [100, 0.8] });
      k.noise('highpass', 2200, 0.05, 1, { at: 0.32 });
      k.struck(
        3300,
        [
          [1, 0.5, 0.16],
          [1.47, 0.4, 0.1],
          [2.2, 0.3, 0.07],
        ],
        0.7,
        0.32,
      );
      k.tone(140, 0.4, 0.7, { at: 0.33, to: 44 });
      k.scatter(9, 0.5, 1.5, at => k.struck(k.rng.rand(3500, 5600), [[1, 0.3, 0.03]], 0.5, at));
    },
  },
  blink: {
    bus: 'alarm',
    len: 0.35,
    level: 0.26,
    draw: k => {
      k.tone(84, 0.14, 1, { to: 46, a: 0.012 });
      k.tone(72, 0.12, 0.6, { to: 44, a: 0.012, at: 0.15 });
    },
  },
  // ---- the opening ----
  // Lured by its own rule, it stands open for a moment. Each theme breaks off, and the same high note comes out of it:
  // the note says "now", the theme says why.
  mikaeriOpen: {
    bus: 'alarm',
    len: 0.95,
    level: 0.62,
    reach: 16,
    wet: 0.35,
    draw: k => {
      // the neck turns too far, and stops with a crack
      creak(k, 0, 0.16, 50, 110, 0.7, 560);
      k.struck(
        760,
        [
          [1, 1, 0.12],
          [2.3, 0.7, 0.08],
          [4.2, 0.4, 0.05],
        ],
        1,
        0.17,
      );
      k.noise('highpass', 2400, 0.012, 0.8, { at: 0.17 });
      now(k, 0.18);
    },
  },
  yobigoeOpen: {
    bus: 'alarm',
    len: 0.95,
    level: 0.6,
    reach: 16,
    wet: 0.35,
    draw: k => {
      // the call catches in the throat
      for (const n of [1, 1.06])
        k.sing({
          dur: 0.2,
          vol: 0.9,
          a: 0.02,
          hold: 0.15,
          size: WOMAN,
          breath: 0.4,
          shake: 40,
          pitch: [
            [0, 330 * n],
            [0.18, 620 * n],
          ],
          vowels: [
            [0, 'o'],
            [0.18, 'a'],
          ],
        });
      k.noise('bandpass', 2300, 0.12, 0.7, { at: 0.18, a: 0.07, to: 3600, q: 1.6 });
      now(k, 0.18);
    },
  },
  hikuiOpen: {
    bus: 'alarm',
    len: 0.95,
    level: 0.6,
    reach: 16,
    wet: 0.35,
    draw: k => {
      // the hum runs up until the tube gives
      k.tone(200, 0.18, 0.5, { a: 0.12, to: 800, wave: 'sawtooth', lp: 3600 });
      wings(k, 0, 0.18, 0.8, 48, 1900);
      k.struck(
        3100,
        [
          [1, 0.6, 0.12],
          [1.47, 0.4, 0.08],
        ],
        0.6,
        0.18,
      );
      now(k, 0.18);
    },
  },
  // it closes again: short, dull, and falling
  anomalyShut: {
    bus: 'alarm',
    len: 0.35,
    level: 0.34,
    reach: 16,
    wet: 0.3,
    draw: k => {
      k.noise('bandpass', 1500, 0.14, 0.7, { a: 0.06, to: 420, q: 1.4 });
      k.tone(330, 0.16, 0.8, { at: 0.1, to: 150 });
      k.noise('lowpass', 800, 0.05, 0.8, { at: 0.12 });
    },
  },
});
