// The pointer's false leaps are dropped, and everything a hand does comes through whole.
import { expect, test } from 'vitest';
import { createMouseFilter } from '../src/core/mousejump.ts';

function total(moves: readonly (readonly [number, number])[], every = 8): { x: number; y: number } {
  const filter = createMouseFilter();
  const sum = { x: 0, y: 0 };
  moves.forEach(([x, y], i) => {
    const m = filter(x, y, i * every);
    sum.x += m.x;
    sum.y += m.y;
  });
  return sum;
}

test('one leap among small movements is dropped', () => {
  expect(
    total([
      [4, 0],
      [5, 1],
      [-620, 40],
      [4, 0],
      [3, 0],
    ]),
  ).toEqual({ x: 16, y: 1 });
});
test('a leap at the first movement after a rest is dropped', () => {
  expect(
    total([
      [700, -300],
      [2, 0],
      [3, 1],
    ]),
  ).toEqual({ x: 5, y: 1 });
});
test('a leap there and back is dropped', () => {
  const { x } = total([
    [5, 0],
    [500, 0],
    [-500, 0],
    [5, 0],
    [5, 0],
  ]);
  expect(Math.abs(x)).toBeLessThan(20);
});
test('a fast flick of a mouse with a high resolution comes through whole', () => {
  const flick = [20, 90, 260, 520, 700, 610, 300, 80, 10].map(x => [x, x / 10] as const);
  const sum = total(flick);
  expect(sum.x).toBe(2590);
  expect(sum.y).toBeCloseTo(259);
});
test('a flick that starts at full speed is only a movement late', () => {
  expect(
    total([
      [400, 0],
      [420, 0],
      [380, 0],
      [100, 0],
    ]).x,
  ).toBe(1300);
});
