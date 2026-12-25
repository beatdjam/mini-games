// What the player does: the rifle, the reload, the cases, the steps, the bandage and the heart.
import { recipes } from '../bank.ts';
import type { Kit } from '../kit.ts';

// the parts all four rounds share: the crack, the punch in the chest, the bolt
function rifle(k: Kit, take: number): void {
  const hot = k.drive(1.5);
  const v = 1 + (take - 1) * 0.05;
  k.noise('highpass', 1700 * v, 0.03, 0.95, { a: 0.0004, out: hot });
  k.noise('lowpass', 5200 * v, 0.11, 1, { to: 420, a: 0.0006, out: hot });
  k.tone(172 * v, 0.15, 0.95, { to: 47, slide: 0.07, a: 0.0008, out: hot });
  k.tone(74, 0.2, 0.5, { to: 38, a: 0.004, out: hot });
  k.noise('bandpass', 900, 0.16, 0.22, { to: 240, at: 0.012, a: 0.01 });
  // the bolt, back and home
  k.noise('bandpass', 3100, 0.016, 0.2, { at: 0.034, q: 3 });
  k.struck(
    1240 * v,
    [
      [1, 0.5, 0.03],
      [2.3, 0.4, 0.02],
    ],
    0.12,
    0.036,
  );
  k.noise('bandpass', 2200, 0.02, 0.15, { at: 0.062, q: 2.5 });
}
const shell = (f: number, damp: number, knock: number) => (k: Kit, take: number) => {
  const at = [0, 0.11, 0.18, 0.215];
  at.forEach((t, i) => {
    const vol = 0.8 * 0.5 ** i;
    const v = f * (1 + take * 0.06) * (1 + 0.04 * i);
    k.struck(
      v,
      [
        [1, 0.6, 0.12 * damp],
        [1.51, 0.45, 0.08 * damp],
        [2.63, 0.3, 0.05 * damp],
      ],
      vol,
      t,
    );
    if (knock) k.tone(knock, 0.03, vol * 0.7, { at: t, to: knock * 0.7 });
  });
};

export const PLAYER = recipes({
  shotBall: { bus: 'gun', len: 0.3, level: 0.7, takes: 3, wet: 0.5, draw: rifle },
  // grains of salt spray out behind the crack
  shotSalt: {
    bus: 'gun',
    len: 0.36,
    level: 0.7,
    takes: 3,
    wet: 0.5,
    draw: (k, take) => {
      rifle(k, take);
      k.noise('highpass', 5200, 0.09, 0.5, { a: 0.002, to: 3600 });
      k.scatter(26, 0.02, 0.24, at =>
        k.noise('highpass', k.rng.rand(5000, 9000), 0.006, k.rng.rand(0.1, 0.32), { at }),
      );
    },
  },
  // heavier, and the barrel rings
  shotIron: {
    bus: 'gun',
    len: 0.5,
    level: 0.72,
    takes: 3,
    wet: 0.55,
    draw: (k, take) => {
      rifle(k, take);
      k.tone(118, 0.22, 0.6, { to: 36, slide: 0.1 });
      k.struck(
        1870,
        [
          [1, 0.5, 0.3],
          [1.42, 0.4, 0.22],
          [2.71, 0.3, 0.13],
          [3.9, 0.2, 0.07],
        ],
        0.34,
      );
    },
  },
  // a snap of paper, and a breath of a bell after it
  shotPaper: {
    bus: 'gun',
    len: 0.55,
    level: 0.7,
    takes: 3,
    wet: 0.6,
    draw: (k, take) => {
      rifle(k, take);
      k.noise('bandpass', 2600, 0.15, 0.6, { q: 1.2, to: 1500, am: [58, 1], at: 0.012 });
      k.struck(
        2349,
        [
          [1, 0.5, 0.42],
          [2.76, 0.2, 0.22],
        ],
        0.18,
        0.01,
      );
    },
  },
  dry: {
    bus: 'gun',
    len: 0.12,
    level: 0.3,
    takes: 2,
    wet: 0.2,
    draw: k => {
      k.noise('bandpass', 2600, 0.014, 0.8, { q: 2 });
      k.struck(
        1650,
        [
          [1, 0.6, 0.04],
          [2.4, 0.4, 0.03],
        ],
        0.7,
      );
      k.tone(310, 0.03, 0.5, { to: 190 });
    },
  },
  magOut: {
    bus: 'gun',
    len: 0.4,
    level: 0.34,
    takes: 2,
    wet: 0.2,
    draw: k => {
      k.noise('bandpass', 2900, 0.018, 0.9, { q: 2 });
      k.struck(
        1420,
        [
          [1, 0.6, 0.05],
          [1.83, 0.4, 0.04],
        ],
        0.5,
      );
      k.noise('bandpass', 1500, 0.16, 0.4, { at: 0.03, a: 0.05, to: 2500, q: 1.4 });
      k.tone(190, 0.05, 0.5, { at: 0.17, to: 120 });
    },
  },
  magIn: {
    bus: 'gun',
    len: 0.4,
    level: 0.42,
    takes: 2,
    wet: 0.25,
    draw: k => {
      k.noise('bandpass', 1900, 0.09, 0.3, { a: 0.05, to: 1200, q: 1.4 });
      k.noise('lowpass', 2600, 0.03, 1, { at: 0.1 });
      k.tone(235, 0.07, 0.9, { at: 0.1, to: 110 });
      k.struck(
        980,
        [
          [1, 0.6, 0.06],
          [2.1, 0.5, 0.05],
          [3.3, 0.3, 0.03],
        ],
        0.6,
        0.102,
      );
      k.noise('highpass', 4200, 0.008, 0.6, { at: 0.125 });
    },
  },
  charge: {
    bus: 'gun',
    len: 0.42,
    level: 0.44,
    takes: 2,
    wet: 0.25,
    draw: k => {
      k.noise('bandpass', 2400, 0.07, 0.6, { a: 0.02, to: 3600, q: 1.6 });
      k.struck(
        1330,
        [
          [1, 0.5, 0.04],
          [2.2, 0.4, 0.03],
        ],
        0.6,
        0.06,
      );
      k.noise('bandpass', 3400, 0.03, 1, { at: 0.17, q: 1.2 });
      k.tone(260, 0.06, 0.7, { at: 0.17, to: 120 });
      k.struck(
        1710,
        [
          [1, 0.6, 0.09],
          [1.6, 0.5, 0.07],
          [2.9, 0.3, 0.05],
        ],
        0.7,
        0.171,
      );
    },
  },
  shellBoard: { bus: 'step', len: 0.36, level: 0.085, takes: 3, wet: 0.35, draw: shell(3300, 0.7, 420) },
  shellResin: { bus: 'step', len: 0.36, level: 0.1, takes: 3, wet: 0.45, draw: shell(4100, 1.1, 0) },
  shellGym: { bus: 'step', len: 0.36, level: 0.085, takes: 3, wet: 0.5, draw: shell(3000, 0.7, 240) },
  shellSoil: {
    bus: 'step',
    len: 0.1,
    level: 0.04,
    takes: 2,
    draw: k => k.noise('lowpass', 900, 0.05, 1),
  },
  // boots on the four floors: heel, then sole
  stepBoard: {
    bus: 'step',
    len: 0.3,
    level: 0.24,
    takes: 4,
    wet: 0.3,
    draw: (k, take) => {
      const v = 1 + (take - 1.5) * 0.07;
      k.tone(148 * v, 0.09, 1, { to: 82 });
      k.tone(305 * v, 0.045, 0.45, { to: 240 });
      k.noise('lowpass', 1500, 0.03, 0.7);
      k.noise('bandpass', 700, 0.06, 0.3, { at: 0.07, a: 0.01 });
      // every other board gives
      if (take % 2) k.tone(520 * v, 0.12, 0.1, { at: 0.06, a: 0.03, to: 610, wave: 'sawtooth', lp: 1500, am: [47, 1] });
    },
  },
  stepResin: {
    bus: 'step',
    len: 0.24,
    level: 0.24,
    takes: 4,
    wet: 0.45,
    draw: (k, take) => {
      const v = 1 + (take - 1.5) * 0.06;
      k.noise('bandpass', 2100 * v, 0.02, 0.8, { q: 1 });
      k.tone(120 * v, 0.06, 0.8, { to: 70 });
      k.noise('bandpass', 1300 * v, 0.05, 0.35, { at: 0.075, a: 0.008 });
      if (take === 3) k.tone(1650, 0.06, 0.09, { at: 0.08, a: 0.02, to: 1900, wave: 'triangle' });
    },
  },
  stepGym: {
    bus: 'step',
    len: 0.4,
    level: 0.22,
    takes: 4,
    wet: 0.6,
    draw: (k, take) => {
      const v = 1 + (take - 1.5) * 0.05;
      k.tone(96 * v, 0.22, 1, { to: 62 });
      k.tone(210 * v, 0.07, 0.4, { to: 150 });
      k.noise('lowpass', 1900, 0.025, 0.5);
      if (take === 3) k.tone(1250, 0.08, 0.16, { at: 0.05, a: 0.02, to: 1580, wave: 'sawtooth', lp: 3200 });
    },
  },
  stepSoil: {
    bus: 'step',
    len: 0.28,
    level: 0.17,
    takes: 4,
    draw: k => {
      k.noise('lowpass', 420, 0.1, 1, { a: 0.006 });
      k.scatter(14, 0, 0.16, at =>
        k.noise('bandpass', k.rng.rand(900, 3200), 0.012, k.rng.rand(0.15, 0.5), { at, q: 1.4 }),
      );
    },
  },
  // the straps and plates of the vest when running
  gear: {
    bus: 'step',
    len: 0.22,
    level: 0.05,
    takes: 3,
    draw: k => {
      k.noise('bandpass', 1100, 0.14, 0.8, { a: 0.05, to: 1700 });
      k.struck(
        2700,
        [
          [1, 0.3, 0.03],
          [1.7, 0.2, 0.03],
        ],
        0.5,
        0.06,
      );
    },
  },
  torchOn: {
    bus: 'ui',
    len: 0.06,
    level: 0.16,
    wet: 0.2,
    draw: k => {
      k.noise('bandpass', 3300, 0.01, 1, { q: 2 });
      k.tone(900, 0.02, 0.6, { to: 600, at: 0.012 });
    },
  },
  torchOff: {
    bus: 'ui',
    len: 0.06,
    level: 0.14,
    wet: 0.2,
    draw: k => {
      k.noise('bandpass', 2100, 0.012, 1, { q: 2 });
      k.tone(560, 0.025, 0.6, { to: 340, at: 0.01 });
    },
  },
  bandage: {
    bus: 'ui',
    len: 2.4,
    level: 0.16,
    wet: 0.1,
    draw: k => {
      k.noise('bandpass', 2600, 0.16, 0.9, { a: 0.02, am: [90, 1], q: 1.5 });
      for (let i = 0; i < 4; i++)
        k.noise('bandpass', 1300 + i * 120, 0.3, 0.5, { at: 0.38 + i * 0.44, a: 0.16, to: 2100, q: 1.2 });
      k.noise('bandpass', 3400, 0.08, 0.7, { at: 2.2, am: [120, 1] });
    },
  },
  healed: {
    bus: 'ui',
    len: 0.9,
    level: 0.13,
    wet: 0.4,
    draw: k => {
      k.noise('bandpass', 800, 0.7, 0.5, { a: 0.12, to: 420, q: 0.9 });
      k.tone(294, 0.7, 0.4, { a: 0.05 });
      k.tone(440, 0.7, 0.25, { a: 0.09, at: 0.07 });
    },
  },
  rummage: {
    bus: 'ui',
    len: 0.36,
    level: 0.1,
    takes: 4,
    wet: 0.2,
    draw: (k, take) => {
      k.noise('bandpass', 1500 + take * 300, 0.22, 0.7, { a: 0.07, am: [31, 0.8], to: 2600 });
      k.tone(330 + take * 60, 0.04, 0.5, { at: k.rng.rand(0.08, 0.2), to: 210 });
    },
  },
  heart: {
    bus: 'alarm',
    len: 0.42,
    level: 0.42,
    draw: k => {
      k.tone(66, 0.13, 1, { to: 42, a: 0.008 });
      k.noise('bandpass', 260, 0.05, 0.9, { a: 0.006 });
      k.tone(132, 0.09, 0.6, { to: 84, a: 0.006 });
      k.tone(58, 0.15, 0.7, { to: 38, a: 0.01, at: 0.19 });
      k.noise('bandpass', 220, 0.05, 0.6, { a: 0.006, at: 0.19 });
      k.tone(116, 0.09, 0.45, { to: 76, a: 0.008, at: 0.19 });
    },
  },
  // a claw through cloth, and the plate taking it
  hurt: {
    bus: 'alarm',
    len: 0.5,
    level: 0.72,
    takes: 2,
    wet: 0.2,
    draw: k => {
      const hot = k.drive(1.1);
      k.tone(150, 0.2, 1, { to: 44, out: hot });
      k.noise('lowpass', 2400, 0.1, 0.9, { to: 300, out: hot });
      k.noise('bandpass', 3000, 0.16, 0.4, { a: 0.01, to: 1100, am: [70, 0.8] });
    },
  },
  // the anomaly's touch: the air goes out of the room, then the blow
  hurtBig: {
    bus: 'alarm',
    len: 1.5,
    level: 0.86,
    wet: 0.4,
    draw: k => {
      const hot = k.drive(1.2);
      k.tone(108, 0.7, 1, { to: 27, slide: 0.35, out: hot });
      k.noise('lowpass', 1800, 0.35, 0.8, { to: 90, out: hot });
      k.tone(277, 1.3, 0.16, { a: 0.02, to: 262, wave: 'sawtooth', lp: 1100 });
      k.tone(294, 1.3, 0.16, { a: 0.02, to: 311, wave: 'sawtooth', lp: 1100 });
      k.noise('highpass', 2600, 0.5, 0.12, { a: 0.03, to: 5200 });
    },
  },
  down: {
    bus: 'alarm',
    len: 2.4,
    level: 0.7,
    wet: 0.5,
    draw: k => {
      k.tone(92, 1.8, 1, { to: 24, slide: 1.2 });
      k.noise('lowpass', 900, 1.6, 0.6, { to: 60 });
      k.noise('lowpass', 1500, 0.09, 0.8, { at: 0.28 });
      k.tone(115, 0.14, 0.8, { at: 0.28, to: 50 });
    },
  },
});
