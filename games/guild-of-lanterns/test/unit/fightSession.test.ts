import { expect, test } from 'vitest';
import { BATTLE_TUNE } from '../../src/data/tune.ts';
import { parseSpeed, skipMoveSound, stepDelayMs } from '../../src/ui/fight/session.ts';

test('a speed button reads as a multiplier or "instant", and a bad value falls back to one', () => {
  expect(parseSpeed('1')).toBe(1);
  expect(parseSpeed('4')).toBe(4);
  expect(parseSpeed('instant')).toBe('instant');
  expect(parseSpeed(undefined)).toBe(1);
  expect(parseSpeed('0')).toBe(1);
  expect(parseSpeed('-2')).toBe(1);
  expect(parseSpeed('slow')).toBe(1);
});

test('a step waits one battle step over the speed, plus the slow after a fall', () => {
  const step = BATTLE_TUNE.dt * 1000;
  expect(stepDelayMs(1)).toBe(step);
  expect(stepDelayMs(2)).toBe(step / 2);
  expect(stepDelayMs(4)).toBe(step / 4);
  // "instant" never runs the timer, but the wait stays well defined.
  expect(stepDelayMs('instant')).toBe(step);
  expect(stepDelayMs(1, 0.2)).toBeCloseTo(step + 200);
  expect(stepDelayMs(4, 0.2)).toBeCloseTo(step / 4 + 200);
});

test('at 4x and faster every other step leaves out a move sound', () => {
  expect(skipMoveSound(1, 1)).toBe(false);
  expect(skipMoveSound(2, 1)).toBe(false);
  expect(skipMoveSound(4, 0)).toBe(false);
  expect(skipMoveSound(4, 1)).toBe(true);
  expect(skipMoveSound(8, 1)).toBe(true);
  expect(skipMoveSound('instant', 1)).toBe(false);
});
