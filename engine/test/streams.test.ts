import { expect, test, vi } from 'vitest';
import { createStreams } from '../src/core/streams.ts';

const SALT = { field: 0x9e3779b9, allyFx: 0x7f4a7c15 };
const first = (r: { next: () => number }, n: number): number[] => Array.from({ length: n }, () => r.next());

test('streams: the same seed gives the same sequence', () => {
  const streams = createStreams(SALT);
  streams.seed(7);
  const a = first(streams.rng(), 3);
  streams.seed(7);
  const b = first(streams.rng(), 3);
  expect(a).toEqual(b);
});

test('streams: a stream starts from the seed mixed with its salt', () => {
  const streams = createStreams(SALT);
  streams.seed(7);
  expect(first(streams.stream('field'), 3)).toEqual([0.9823943767696619, 0.3341257639694959, 0.6892532545607537]);
  expect(first(streams.stream('allyFx'), 3)).toEqual([0.4037020462565124, 0.8614429915323853, 0.7703873987775296]);
});

test('streams: each name has its own sequence, and asking again gives the same generator', () => {
  const streams = createStreams(SALT);
  streams.seed(7);
  const field = streams.stream('field');
  expect(field).toBe(streams.stream('field'));
  expect(streams.stream('allyFx').next()).not.toBe(field.next());
  expect(streams.stream('field').next()).not.toBe(streams.stream('allyFx').next());
});

test('streams: seeding again starts the streams over', () => {
  const streams = createStreams(SALT);
  streams.seed(7);
  const a = first(streams.stream('field'), 3);
  streams.seed(7);
  const b = first(streams.stream('field'), 3);
  expect(b).toEqual(a);
});

test('streams: not seeded, a stream draws from Math.random', () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.25);
  try {
    const streams = createStreams(SALT);
    expect(streams.rng().next()).toBe(0.25);
    expect(streams.stream('field').next()).toBe(0.25);
  } finally {
    random.mockRestore();
  }
});

test('streams: one salt used twice is refused, since the two streams would draw the same numbers', () => {
  expect(() => createStreams({ a: 1, b: 1 })).toThrow('b');
  // the same 32 bits
  expect(() => createStreams({ a: 1, b: 2 ** 32 + 1 })).toThrow('b');
});

test('streams: not seeded, the draws stay in range', () => {
  const r = createStreams(SALT).stream('field');
  const seen = new Set(Array.from({ length: 200 }, () => r.randi(1, 3)));
  expect([...seen].sort()).toEqual([1, 2, 3]);
  expect(r.shuffle([1, 2, 3]).sort()).toEqual([1, 2, 3]);
  expect(['x', 'y']).toContain(r.pick(['x', 'y']));
});
