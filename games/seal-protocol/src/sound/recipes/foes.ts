// The remnants: ash in the shape of people. The shade drags itself and whispers, the crawler skitters on nails, the
// veil is heavy cloth. `wind` lasts as long as the wind-up it warns of, and rises so that its end is the blow.
import { recipes } from '../bank.ts';
import type { Kit } from '../kit.ts';

// ash falling apart
const ash = (k: Kit, from: number, to: number, count: number, vol: number): void =>
  k.scatter(count, from, to, at => {
    const late = (at - from) / (to - from);
    k.noise('bandpass', k.rng.rand(700, 4200) * (1 - late * 0.5), k.rng.rand(0.008, 0.03), vol * (1 - late * 0.8), {
      at,
      q: 1.5,
    });
  });

export const FOE_SOUNDS = recipes({
  shadeRise: {
    bus: 'foe',
    len: 1.5,
    level: 0.36,
    reach: 6,
    wet: 0.6,
    draw: k => {
      k.noise('bandpass', 300, 1.2, 0.8, { a: 0.7, to: 900, q: 1.2 });
      k.tone(70, 1.3, 0.8, { a: 0.8, to: 112, am: [17, 0.6] });
      k.sing({
        dur: 1.3,
        vol: 0.5,
        a: 0.7,
        pitch: [
          [0, 78],
          [1.2, 104],
        ],
        vowels: [
          [0, 'u'],
          [1.2, 'o'],
        ],
        breath: 0.7,
      });
      ash(k, 0.1, 1.2, 40, 0.18);
    },
  },
  shadeWind: {
    bus: 'alarm',
    len: 0.52,
    level: 0.46,
    reach: 8,
    wet: 0.3,
    draw: k => {
      k.sing({
        dur: 0.5,
        vol: 1,
        a: 0.36,
        pitch: [
          [0, 118],
          [0.46, 255],
        ],
        vowels: [
          [0, 'o'],
          [0.46, 'a'],
        ],
        breath: 0.6,
      });
      k.noise('bandpass', 700, 0.5, 0.5, { a: 0.42, to: 2600, q: 1.6 });
    },
  },
  shadeStrike: {
    bus: 'foe',
    len: 0.3,
    level: 0.5,
    reach: 6,
    wet: 0.3,
    draw: k => {
      k.noise('bandpass', 2200, 0.2, 1, { a: 0.03, to: 420, q: 0.9 });
      k.tone(130, 0.16, 0.5, { to: 58, a: 0.02 });
    },
  },
  shadeReel: {
    bus: 'foe',
    len: 0.5,
    level: 0.42,
    reach: 6,
    wet: 0.3,
    draw: k => {
      k.sing({
        dur: 0.42,
        vol: 0.9,
        a: 0.02,
        pitch: [
          [0, 215],
          [0.4, 96],
        ],
        vowels: [
          [0, 'e'],
          [0.4, 'u'],
        ],
        breath: 0.6,
      });
      ash(k, 0, 0.35, 26, 0.35);
    },
  },
  shadeDead: {
    bus: 'foe',
    len: 1.5,
    level: 0.46,
    reach: 7,
    wet: 0.5,
    draw: k => {
      k.sing({
        dur: 0.9,
        vol: 0.6,
        a: 0.02,
        pitch: [
          [0, 170],
          [0.85, 58],
        ],
        vowels: [
          [0, 'a'],
          [0.8, 'u'],
        ],
        breath: 1,
      });
      k.noise('lowpass', 1700, 0.5, 0.8, { to: 200, a: 0.01 });
      ash(k, 0.05, 1.4, 90, 0.5);
    },
  },
  // one dragged step
  shadeMove: {
    bus: 'foe',
    len: 0.55,
    level: 0.27,
    takes: 3,
    reach: 4.5,
    wet: 0.5,
    draw: k => {
      k.noise('bandpass', 760, 0.4, 1, { a: 0.18, to: 480, q: 1.4, am: [38, 0.6] });
      k.noise('bandpass', 1900, 0.32, 0.35, { a: 0.16, q: 1.6, am: [38, 0.8] });
      k.tone(118, 0.09, 0.45, { at: 0.36, to: 74 });
      k.noise('lowpass', 1100, 0.05, 0.6, { at: 0.36 });
    },
  },
  crawlerRise: {
    bus: 'foe',
    len: 0.9,
    level: 0.4,
    reach: 6,
    wet: 0.5,
    draw: k => {
      k.scatter(24, 0, 0.75, at => {
        k.noise('bandpass', k.rng.rand(1800, 3600), 0.012, k.rng.rand(0.4, 1), { at, q: 3 });
        k.tone(k.rng.rand(420, 700), 0.016, 0.4, { at });
      });
      k.noise('bandpass', 1200, 0.5, 0.4, { a: 0.3, to: 2600, q: 2, am: [46, 1] });
    },
  },
  crawlerWind: {
    bus: 'alarm',
    len: 0.42,
    level: 0.44,
    reach: 8,
    wet: 0.3,
    draw: k => {
      k.tone(520, 0.4, 0.6, { a: 0.3, to: 1460, wave: 'sawtooth', lp: 3200, am: [63, 0.9] });
      k.noise('bandpass', 1900, 0.4, 0.8, { a: 0.33, to: 4600, q: 3 });
    },
  },
  crawlerStrike: {
    bus: 'foe',
    len: 0.24,
    level: 0.46,
    reach: 6,
    wet: 0.3,
    draw: k => {
      k.noise('bandpass', 3600, 0.15, 1, { a: 0.02, to: 900, q: 1.2 });
      k.tone(900, 0.12, 0.35, { to: 260, wave: 'sawtooth', lp: 2400 });
    },
  },
  crawlerReel: {
    bus: 'foe',
    len: 0.35,
    level: 0.4,
    reach: 6,
    wet: 0.3,
    draw: k => {
      k.tone(1300, 0.26, 0.5, { to: 420, wave: 'sawtooth', lp: 2600, am: [71, 0.9] });
      ash(k, 0, 0.28, 24, 0.5);
    },
  },
  crawlerDead: {
    bus: 'foe',
    len: 1.1,
    level: 0.44,
    reach: 7,
    wet: 0.5,
    draw: k => {
      k.tone(980, 0.5, 0.4, { to: 160, wave: 'sawtooth', lp: 2200, am: [52, 1] });
      k.noise('lowpass', 2400, 0.3, 0.6, { to: 300 });
      ash(k, 0.03, 1, 80, 0.6);
    },
  },
  // a run of nails
  crawlerMove: {
    bus: 'foe',
    len: 0.4,
    level: 0.32,
    takes: 3,
    reach: 4.5,
    wet: 0.45,
    draw: k => {
      for (let i = 0; i < 6; i++) {
        const at = i * 0.052 + k.rng.rand(0, 0.015);
        k.noise('bandpass', k.rng.rand(2300, 3900), 0.014, k.rng.rand(0.5, 1), { at, q: 2.5 });
        k.tone(k.rng.rand(380, 560), 0.018, 0.5, { at });
      }
    },
  },
  veilRise: {
    bus: 'foe',
    len: 1.8,
    level: 0.42,
    reach: 7,
    wet: 0.6,
    draw: k => {
      k.noise('lowpass', 500, 1.5, 0.9, { a: 0.9, to: 1500, am: [7, 0.7] });
      k.tone(52, 1.6, 1, { a: 0.9, to: 66 });
      k.tone(78, 1.6, 0.4, { a: 1, to: 99, wave: 'triangle' });
    },
  },
  veilWind: {
    bus: 'alarm',
    len: 0.72,
    level: 0.5,
    reach: 8,
    wet: 0.4,
    draw: k => {
      k.tone(82, 0.69, 0.9, { a: 0.58, to: 205, wave: 'sawtooth', lp: 1300 });
      k.noise('bandpass', 420, 0.69, 0.8, { a: 0.61, to: 1700, q: 1, am: [21, 0.7] });
    },
  },
  veilStrike: {
    bus: 'foe',
    len: 0.5,
    level: 0.6,
    reach: 7,
    wet: 0.4,
    draw: k => {
      k.noise('lowpass', 2300, 0.32, 1, { a: 0.03, to: 180 });
      k.tone(88, 0.36, 0.9, { to: 36, a: 0.02 });
    },
  },
  veilReel: {
    bus: 'foe',
    len: 0.7,
    level: 0.42,
    reach: 6,
    wet: 0.4,
    draw: k => {
      k.noise('bandpass', 900, 0.5, 0.9, { to: 380, am: [26, 0.8] });
      k.tone(122, 0.5, 0.7, { to: 60, wave: 'triangle' });
    },
  },
  // the cloth comes down, and there is nothing in it
  veilDead: {
    bus: 'foe',
    len: 2.1,
    level: 0.5,
    reach: 8,
    wet: 0.6,
    draw: k => {
      k.noise('lowpass', 1500, 1.1, 0.9, { to: 160, am: [13, 0.6] });
      k.tone(98, 1.2, 0.8, { to: 30 });
      k.tone(64, 0.3, 0.9, { at: 0.75, to: 34 });
      ash(k, 0.2, 2, 100, 0.4);
    },
  },
  veilMove: {
    bus: 'foe',
    len: 0.95,
    level: 0.3,
    takes: 3,
    reach: 5,
    wet: 0.5,
    draw: k => {
      k.noise('bandpass', 480, 0.8, 1, { a: 0.35, to: 900, q: 0.9, am: [11, 0.8] });
      k.noise('bandpass', 1700, 0.6, 0.3, { a: 0.3, q: 1.2, am: [11, 1] });
      k.tone(74, 0.26, 0.42, { at: 0.5, to: 52, a: 0.02 });
      k.noise('lowpass', 500, 0.12, 0.7, { at: 0.5, a: 0.01 });
    },
  },
  // ---- what the rounds do where they land ----
  hitWall: {
    bus: 'hit',
    len: 0.35,
    level: 0.24,
    takes: 4,
    reach: 5,
    wet: 0.4,
    draw: (k, take) => {
      k.noise('lowpass', 3600, 0.05, 1, { to: 700 });
      k.tone(260 + take * 30, 0.05, 0.5, { to: 110 });
      k.scatter(12, 0.03, 0.3, at => k.noise('bandpass', k.rng.rand(1500, 5000), 0.01, k.rng.rand(0.06, 0.2), { at }));
    },
  },
  hitFoe: {
    bus: 'hit',
    len: 0.24,
    level: 0.34,
    takes: 4,
    reach: 9,
    wet: 0.15,
    draw: (k, take) => {
      k.tone(210 + take * 18, 0.07, 0.9, { to: 80 });
      k.noise('bandpass', 1300, 0.05, 1, { q: 0.8, to: 600 });
      ash(k, 0.01, 0.2, 14, 0.35);
    },
  },
  // the head: a dry clack of wood on top, which nothing else has
  hitHead: {
    bus: 'hit',
    len: 0.35,
    level: 0.44,
    takes: 3,
    reach: 14,
    wet: 0.25,
    draw: (k, take) => {
      k.tone(190, 0.09, 0.7, { to: 64 });
      k.noise('highpass', 2600, 0.03, 0.6);
      k.struck(
        1180 + take * 30,
        [
          [1, 1, 0.09],
          [2.42, 0.5, 0.05],
          [4.1, 0.2, 0.03],
        ],
        0.8,
        0.004,
      );
      ash(k, 0.02, 0.3, 24, 0.4);
    },
  },
  // the veil's cloth swallows it
  hitShroud: {
    bus: 'hit',
    len: 0.35,
    level: 0.34,
    takes: 3,
    reach: 8,
    wet: 0.2,
    draw: k => {
      k.noise('lowpass', 620, 0.16, 1, { a: 0.004 });
      k.tone(104, 0.14, 0.8, { to: 62 });
      k.noise('bandpass', 1700, 0.12, 0.2, { at: 0.03, am: [40, 1] });
    },
  },
  // a round into an anomaly that is not open: it is turned aside, with nothing ringing after it
  hitTurned: {
    bus: 'hit',
    len: 0.2,
    level: 0.3,
    takes: 3,
    reach: 14,
    wet: 0.2,
    draw: (k, take) => {
      k.noise('lowpass', 750, 0.07, 1, { a: 0.003 });
      k.tone(172 + take * 9, 0.08, 0.8, { to: 118 });
      k.noise('bandpass', 1500, 0.07, 0.16, { at: 0.02, to: 700, q: 1.6 });
    },
  },
  // into an open one: it goes in to the core, and the core rings. Played higher as the binding fills
  hitCore: {
    bus: 'hit',
    len: 0.8,
    level: 0.56,
    takes: 2,
    reach: 14,
    wet: 0.5,
    draw: k => {
      k.noise('highpass', 2600, 0.02, 0.6);
      k.tone(160, 0.14, 0.9, { to: 56 });
      k.noise('bandpass', 1000, 0.06, 0.6);
      k.struck(
        587,
        [
          [1, 0.7, 0.6],
          [2.02, 0.5, 0.42],
          [3.01, 0.3, 0.26],
          [5.4, 0.15, 0.1],
        ],
        0.9,
        0.002,
      );
    },
  },
  hitPool: {
    bus: 'hit',
    len: 0.7,
    level: 0.34,
    takes: 2,
    reach: 7,
    wet: 0.4,
    draw: k => {
      k.tone(190, 0.16, 1, { to: 520, a: 0.01, at: 0.02 });
      k.noise('lowpass', 1000, 0.1, 0.8);
      k.noise('highpass', 3000, 0.55, 0.22, { a: 0.03, at: 0.05 });
    },
  },
});
