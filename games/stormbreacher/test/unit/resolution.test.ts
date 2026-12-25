import { expect, test } from 'vitest';
import { createResolution, type Resolution } from '../../src/view/resolution.ts';

const SLOW = 0.02;
// shows `sec` seconds of frames, each as long as `frame` says for the resolution of the moment
function show(r: Resolution, sec: number, frame: (scale: number, n: number) => number): void {
  let n = 0;
  for (let t = 0; t < sec; n++) {
    const long = frame(r.scale(), n);
    r.watch(long);
    t += long;
  }
}

test('a picture that comes in time stays sharp, whatever hitch there is', () => {
  const r = createResolution(SLOW);
  show(r, 60, (_, n) => (n % 200 === 0 ? 0.05 : 1 / 60));
  expect(r.scale()).toBe(1);
});
test('every other frame a frame late is too slow', () => {
  const r = createResolution(SLOW);
  show(r, 5, (_, n) => (n % 2 ? 1 / 30 : 1 / 60));
  expect(r.scale()).toBeLessThan(1);
});
test('it goes down only as far as it takes', () => {
  const r = createResolution(SLOW);
  show(r, 60, scale => 0.008 + 0.018 * scale * scale);
  expect(r.scale()).toBeLessThan(1);
  expect(r.scale()).toBeGreaterThan(0.6);
});
test('it stays low when that helped, even if the frames are still slow', () => {
  const r = createResolution(SLOW);
  show(r, 60, scale => 0.02 + 0.03 * scale * scale);
  expect(r.scale()).toBeLessThan(0.5);
});
test('it is sharp again when fewer pixels did not help', () => {
  const r = createResolution(SLOW);
  show(r, 60, () => 1 / 30);
  expect(r.scale()).toBe(1);
});
