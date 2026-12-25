// The building at night. The beds go round for ever; the rest happens now and then, and turns wrong as the taint rises
// (see ambience.ts).
import { recipes } from '../bank.ts';

export const ROOM_SOUNDS = recipes({
  wind: {
    bus: 'room',
    len: 9,
    level: 0.24,
    loop: true,
    draw: k => {
      const whole = { a: 0.01, hold: 9.55 };
      k.noise('bandpass', 260, 9.6, 1, { ...whole, q: 0.8, am: [0.22, 0.7] });
      k.noise('bandpass', 620, 9.6, 0.3, { ...whole, q: 5, am: [0.33, 1] });
      k.noise('bandpass', 1500, 9.6, 0.08, { ...whole, q: 1, am: [0.44, 1] });
    },
  },
  // the room itself: almost nothing, but its absence is heard
  still: {
    bus: 'room',
    len: 6,
    level: 0.075,
    loop: true,
    draw: k => {
      const whole = { a: 0.01, hold: 6.55 };
      k.noise('lowpass', 190, 6.6, 1, whole);
      k.tone(50, 6.6, 0.16, whole);
      k.noise('bandpass', 2400, 6.6, 0.03, { ...whole, q: 0.7 });
    },
  },
  lampHum: {
    bus: 'room',
    len: 3,
    level: 0.06,
    loop: true,
    draw: k => {
      const whole = { a: 0.01, hold: 3.55 };
      for (const [f, gain] of [
        [100, 1],
        [200, 0.8],
        [300, 0.4],
        [500, 0.3],
        [700, 0.2],
        [1100, 0.1],
      ])
        k.tone(f, 3.6, gain * 0.4, whole);
      k.noise('highpass', 6000, 3.6, 0.04, { ...whole, am: [100, 1] });
    },
  },
  // the building is coming down
  quake: {
    bus: 'room',
    len: 6,
    level: 0.4,
    loop: true,
    draw: k => {
      const whole = { a: 0.01, hold: 6.55 };
      k.noise('lowpass', 95, 6.6, 1, { ...whole, am: [0.5, 0.6] });
      k.noise('lowpass', 240, 6.6, 0.4, { ...whole, am: [7.3, 0.7] });
      k.scatter(26, 0, 6.3, at =>
        k.noise('bandpass', k.rng.rand(300, 1200), 0.05, k.rng.rand(0.1, 0.35), { at, q: 2 }),
      );
    },
  },
  debris: {
    bus: 'room',
    len: 1.5,
    level: 0.4,
    takes: 3,
    reach: 9,
    wet: 0.8,
    draw: k => {
      k.noise('lowpass', 900, 0.4, 1, { to: 120 });
      k.tone(86, 0.4, 0.9, { to: 34 });
      k.scatter(26, 0.05, 1.3, at =>
        k.noise('bandpass', k.rng.rand(600, 3600), 0.03, 0.4 * (1.3 - at), { at, q: 1.5 }),
      );
    },
  },
  // a beam settles
  beam: {
    bus: 'room',
    len: 1.7,
    level: 0.15,
    takes: 3,
    reach: 9,
    wet: 1.2,
    draw: (k, take) => {
      let at = 0;
      const f = [190, 235, 160][take];
      while (at < 1.2) {
        k.struck(
          f * (1 + at * 0.16),
          [
            [1, 1, 0.07],
            [2.31, 0.5, 0.04],
            [4.1, 0.25, 0.025],
          ],
          k.rng.rand(0.3, 1),
          at,
        );
        at += k.rng.rand(0.018, 0.075) * (1 + at);
      }
    },
  },
  drip: {
    bus: 'room',
    len: 0.4,
    level: 0.1,
    takes: 3,
    reach: 6,
    wet: 1.6,
    draw: (k, take) => {
      const f = 900 + take * 170;
      k.tone(f, 0.07, 1, { to: f * 1.75, a: 0.002 });
      k.tone(f * 1.3, 0.05, 0.4, { at: 0.09, to: f * 2 });
    },
  },
  rattle: {
    bus: 'room',
    len: 1.1,
    level: 0.12,
    takes: 2,
    reach: 7,
    wet: 0.7,
    draw: k => {
      k.scatter(17, 0, 0.9, at =>
        k.struck(
          k.rng.rand(600, 900),
          [
            [1, 1, 0.03],
            [2.7, 0.6, 0.02],
          ],
          k.rng.rand(0.2, 0.9),
          at,
        ),
      );
      k.noise('bandpass', 420, 1, 0.3, { a: 0.4 });
    },
  },
  // far off: a dog, a level crossing. Already dull, and with their own distance in them
  dog: {
    bus: 'room',
    len: 1.7,
    level: 0.055,
    takes: 2,
    wet: 1,
    draw: (k, take) => {
      for (const at of take ? [0, 0.34, 1] : [0, 0.52]) {
        k.tone(430, 0.16, 1, { at, a: 0.02, to: 260, wave: 'sawtooth', lp: 950 });
        k.noise('bandpass', 700, 0.12, 0.5, { at, a: 0.02, q: 1 });
      }
    },
  },
  crossing: {
    bus: 'room',
    len: 9,
    level: 0.05,
    wet: 0.8,
    draw: k => {
      for (let i = 0; i < 18; i++) {
        const vol = Math.sin((Math.PI * (i + 1)) / 19);
        for (const f of [699, 748]) k.tone(f, 0.4, vol, { at: i * 0.46, a: 0.004, lp: 1300 });
      }
    },
  },
  // ---- what the taint does to it ----
  overhead: {
    bus: 'room',
    len: 2.6,
    level: 0.17,
    takes: 2,
    reach: 9,
    wet: 0.9,
    draw: (k, take) => {
      const steps = take ? [0, 0.5, 1, 1.5, 1.66, 1.8] : [0, 0.62, 1.24, 1.86];
      for (const at of steps) {
        k.tone(78, 0.16, 1, { at, to: 48 });
        k.noise('lowpass', 420, 0.07, 0.5, { at });
      }
    },
  },
  // a breath that runs backwards
  gasp: {
    bus: 'room',
    len: 1.7,
    level: 0.15,
    takes: 2,
    reach: 6,
    wet: 1,
    draw: (k, take) => {
      k.noise('bandpass', 700 + take * 300, 1.5, 1, { a: 1.44, to: 2300, q: 2.2 });
      k.sing({
        dur: 1.5,
        vol: 0.4,
        a: 1.42,
        size: 1.1,
        breath: 1,
        pitch: [
          [0, 130],
          [1.5, 208],
        ],
        vowels: [
          [0, 'u'],
          [1.5, 'a'],
        ],
      });
    },
  },
  // the school's bell, at an hour when nobody rings it, and out of tune
  chime: {
    bus: 'room',
    len: 7.5,
    level: 0.11,
    reach: 12,
    wet: 1.3,
    draw: k => {
      [440, 349.23, 392, 261.63].forEach((f, i) => {
        const v = f * [1, 0.985, 0.96, 0.92][i];
        k.tone(v, 2.6, 0.8, { at: i * 0.95, a: 0.006, to: v * 0.985, vib: [0.8, 18] });
        k.tone(v * 2.01, 1.6, 0.3, { at: i * 0.95, a: 0.006, vib: [0.8, 18] });
        k.tone(v * 3.02, 0.9, 0.12, { at: i * 0.95 });
      });
    },
  },
  groan: {
    bus: 'alarm',
    len: 3.6,
    level: 0.42,
    wet: 0.8,
    draw: k => {
      k.tone(55, 3.3, 0.7, { a: 1.3, to: 41, vib: [3, 40] });
      k.tone(82, 3.3, 0.8, { a: 1.5, to: 58, wave: 'sawtooth', lp: 700, vib: [2.3, 60] });
      k.tone(196, 3, 0.3, { a: 1.6, to: 131, wave: 'sawtooth', lp: 900, vib: [1.7, 70] });
      k.noise('bandpass', 240, 3, 0.5, { a: 1.4, to: 130, q: 2 });
    },
  },
  relief: {
    bus: 'room',
    len: 2.4,
    level: 0.12,
    wet: 0.8,
    draw: k => {
      k.noise('bandpass', 900, 2, 0.4, { a: 0.5, to: 350 });
      k.tone(293.66, 2, 0.4, { a: 0.4 });
      k.tone(440, 2, 0.25, { a: 0.6 });
    },
  },
  // the iron gate of the school
  gate: {
    bus: 'room',
    len: 2.6,
    level: 0.3,
    reach: 9,
    wet: 0.5,
    draw: k => {
      k.tone(410, 1.2, 0.4, { a: 0.3, to: 560, wave: 'sawtooth', lp: 2400, am: [23, 0.8], vib: [3.1, 70] });
      k.tone(620, 1.1, 0.2, { a: 0.4, to: 540, wave: 'sawtooth', lp: 3000, am: [31, 0.8] });
      k.tone(96, 0.5, 1, { at: 1.35, to: 52 });
      k.struck(
        287,
        [
          [1, 0.6, 1],
          [1.62, 0.5, 0.8],
          [2.71, 0.4, 0.5],
          [4.2, 0.3, 0.3],
        ],
        0.8,
        1.35,
      );
    },
  },
});
