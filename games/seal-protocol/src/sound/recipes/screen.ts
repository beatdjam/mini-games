// The notebook, the finds and the lamps: paper, pencil and wooden clappers. No beeps: nothing here is a machine but
// the radio.
import { recipes } from '../bank.ts';
import type { Kit } from '../kit.ts';

const clapper = (k: Kit, at: number, vol: number, f = 1480): void => {
  k.struck(
    f,
    [
      [1, 1, 0.12],
      [1.36, 0.6, 0.08],
      [2.74, 0.4, 0.04],
    ],
    vol,
    at,
  );
  k.noise('highpass', 2800, 0.008, vol * 0.7, { at });
};
const page = (k: Kit, at: number, dur: number, vol: number, up: boolean): void => {
  k.noise('bandpass', up ? 1500 : 3600, dur, vol, { at, a: dur * 0.5, to: up ? 4200 : 1300, q: 0.9, am: [36, 0.6] });
};

export const SCREEN_SOUNDS = recipes({
  bookOpen: {
    bus: 'ui',
    len: 0.42,
    level: 0.17,
    draw: k => {
      page(k, 0, 0.26, 1, true);
      k.tone(190, 0.06, 0.6, { at: 0.24, to: 120 });
    },
  },
  bookClose: {
    bus: 'ui',
    len: 0.34,
    level: 0.18,
    draw: k => {
      page(k, 0, 0.14, 0.7, false);
      k.tone(170, 0.08, 1, { at: 0.13, to: 90 });
      k.noise('lowpass', 1600, 0.04, 0.8, { at: 0.13 });
    },
  },
  pageTurn: { bus: 'ui', len: 0.3, level: 0.13, takes: 3, draw: k => page(k, 0, 0.26, 1, true) },
  // a pencil mark
  pick: {
    bus: 'ui',
    len: 0.2,
    level: 0.15,
    draw: k => {
      k.noise('bandpass', 3300, 0.09, 1, { a: 0.03, q: 1.4, am: [130, 0.7] });
      k.tone(880, 0.05, 0.2, { at: 0.08 });
    },
  },
  press: {
    bus: 'ui',
    len: 0.14,
    level: 0.17,
    draw: k =>
      k.struck(
        980,
        [
          [1, 1, 0.05],
          [2.5, 0.4, 0.03],
        ],
        1,
      ),
  },
  back: {
    bus: 'ui',
    len: 0.14,
    level: 0.15,
    draw: k =>
      k.struck(
        660,
        [
          [1, 1, 0.05],
          [2.4, 0.4, 0.03],
        ],
        1,
      ),
  },
  deny: {
    bus: 'ui',
    len: 0.24,
    level: 0.22,
    draw: k => {
      k.tone(165, 0.09, 1, { to: 110 });
      k.tone(156, 0.1, 1, { at: 0.11, to: 98 });
      k.noise('lowpass', 900, 0.03, 0.5);
    },
  },
  radio: {
    bus: 'ui',
    len: 0.22,
    level: 0.12,
    draw: k => {
      k.noise('bandpass', 1900, 0.16, 0.8, { q: 1.5, a: 0.004 });
      k.tone(1320, 0.03, 0.5, { at: 0.01, wave: 'square', lp: 2600 });
    },
  },
  // a candidate is crossed off: two strokes of the pencil
  crossOff: {
    bus: 'ui',
    len: 0.5,
    level: 0.23,
    draw: k => {
      k.noise('bandpass', 2600, 0.15, 1, { a: 0.05, to: 3900, q: 1.2, am: [140, 0.6] });
      k.noise('bandpass', 3600, 0.17, 1, { at: 0.2, a: 0.05, to: 2300, q: 1.2, am: [120, 0.6] });
      k.tone(330, 0.05, 0.4, { at: 0.36, to: 220 });
    },
  },
  // one candidate is left: the clappers, and the note the bowls ring on
  solved: {
    bus: 'ui',
    len: 2.4,
    level: 0.36,
    wet: 0.5,
    draw: k => {
      clapper(k, 0, 0.8);
      clapper(k, 0.17, 1);
      for (const [f, at] of [
        [587.33, 0.19],
        [880, 0.26],
        [1174.66, 0.33],
      ])
        k.struck(
          f,
          [
            [1, 0.5, 1.9],
            [2.01, 0.2, 1.2],
            [3.02, 0.1, 0.6],
          ],
          0.55,
          at,
        );
    },
  },
  foundTrace: {
    bus: 'ui',
    len: 1.7,
    level: 0.28,
    wet: 0.7,
    draw: k => {
      k.struck(
        311.1,
        [
          [1, 0.6, 1.4],
          [1.5, 0.4, 1],
          [2.97, 0.3, 0.7],
        ],
        0.8,
      );
      k.noise('bandpass', 600, 1.1, 0.3, { a: 0.5, to: 1300, q: 2 });
    },
  },
  foundPaper: {
    bus: 'ui',
    len: 0.7,
    level: 0.2,
    wet: 0.2,
    draw: k => {
      page(k, 0, 0.3, 1, true);
      page(k, 0.26, 0.3, 0.7, false);
    },
  },
  foundRelic: {
    bus: 'ui',
    len: 2.2,
    level: 0.28,
    wet: 0.6,
    draw: k => {
      k.string(587.33, 1.6, 0.7, 0, 0.6);
      k.string(698.46, 1.6, 0.6, 0.16, 0.6);
      k.string(880, 1.8, 0.6, 0.32, 0.6);
    },
  },
  foundSupply: {
    bus: 'ui',
    len: 0.4,
    level: 0.24,
    wet: 0.2,
    draw: k => {
      k.noise('bandpass', 1900, 0.06, 0.8);
      k.struck(
        1250,
        [
          [1, 0.6, 0.07],
          [1.7, 0.5, 0.05],
        ],
        0.7,
        0.05,
      );
      k.struck(
        1500,
        [
          [1, 0.6, 0.1],
          [1.9, 0.4, 0.07],
        ],
        0.7,
        0.14,
      );
      k.tone(220, 0.06, 0.6, { at: 0.14, to: 140 });
    },
  },
  foundLoot: {
    bus: 'ui',
    len: 1.1,
    level: 0.23,
    wet: 0.3,
    draw: k => {
      k.noise('bandpass', 1300, 0.12, 0.5, { a: 0.03 });
      k.struck(
        1174.66,
        [
          [1, 0.5, 0.8],
          [2.4, 0.3, 0.4],
        ],
        0.8,
        0.08,
      );
      k.struck(
        1318.5,
        [
          [1, 0.4, 0.8],
          [2.4, 0.2, 0.4],
        ],
        0.7,
        0.17,
      );
    },
  },
  lampOn: {
    bus: 'ui',
    len: 1,
    level: 0.24,
    reach: 6,
    wet: 0.4,
    draw: k => {
      k.noise('bandpass', 1800, 0.015, 1, { q: 1.5 });
      k.tone(420, 0.03, 0.8, { to: 240 });
      // the tube stutters awake
      for (const [at, dur] of [
        [0.16, 0.05],
        [0.29, 0.04],
        [0.37, 0.09],
        [0.52, 0.44],
      ]) {
        k.tone(200, dur, 0.28, { at, wave: 'sawtooth', lp: 1900, a: 0.003 });
        k.struck(3100, [[1, 0.3, 0.05]], 0.6, at);
      }
    },
  },
  lampOff: {
    bus: 'ui',
    len: 0.2,
    level: 0.24,
    reach: 6,
    wet: 0.4,
    draw: k => {
      k.noise('bandpass', 1500, 0.018, 1, { q: 1.5 });
      k.tone(330, 0.035, 0.8, { to: 190 });
    },
  },
});
