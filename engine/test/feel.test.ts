import { expect, test } from 'vitest';
import {
  addShake,
  addShakeCapped,
  extendHitStop,
  feelStep,
  newFeel,
  playerHits,
  setHitStop,
  type FeelStepTune,
} from '../src/render/feel.ts';

const TUNE: FeelStepTune = { boostFov: 10, fovRate: 8, shakeDecay: 10 };
const DT = 1 / 60;

test('feel: the field of view moves toward its target at fovRate', () => {
  const f = newFeel(72);
  const boosted = feelStep(f, DT, true, 72, TUNE);
  expect(boosted.fov).toBeCloseTo(72 + 10 * (1 - Math.exp(-TUNE.fovRate * DT)), 12);
  const eased = feelStep(f, DT, false, 72, TUNE);
  expect(eased.fov).toBeLessThan(boosted.fov);
  expect(eased.fov).toBeGreaterThan(72);
});

test('feel: the shake dies away at shakeDecay and becomes exactly zero when tiny', () => {
  const f = newFeel(72);
  addShake(f, 1);
  feelStep(f, DT, false, 72, TUNE);
  expect(f.shake).toBeCloseTo(Math.exp(-TUNE.shakeDecay * DT), 12);

  f.shake = 1e-5;
  feelStep(f, 0, false, 72, TUNE);
  expect(f.shake, 'a shake below 1e-4 is dropped').toBe(0);
});

test('feel: the same seed gives the same shake offsets in the same order', () => {
  const a = newFeel(72);
  const b = newFeel(72);
  addShake(a, 0.5);
  addShake(b, 0.5);
  const first = feelStep(a, DT, false, 72, TUNE).offset;
  const again = feelStep(b, DT, false, 72, TUNE).offset;
  expect(again.toArray()).toEqual(first.toArray());
  expect(b.seed).toBe(a.seed);

  const next = feelStep(a, DT, false, 72, TUNE).offset;
  expect(next.toArray(), 'the sequence moves on each frame').not.toEqual(first.toArray());
});

test('feel: the hit stop counts down and keeps the longer of two times', () => {
  const f = newFeel(72);
  setHitStop(f, 0.05);
  expect(feelStep(f, DT, false, 72, TUNE).stopped).toBe(true);
  expect(f.stopT).toBeCloseTo(0.05 - DT, 12);

  extendHitStop(f, 0.01);
  expect(f.stopT, 'a shorter stop does not shorten it').toBeCloseTo(0.05 - DT, 12);
  extendHitStop(f, 0.2);
  expect(f.stopT).toBe(0.2);

  setHitStop(f, 0);
  expect(feelStep(f, DT, false, 72, TUNE).stopped).toBe(false);
});

test('feel: a capped shake stops at the cap and a negative amount adds nothing', () => {
  const f = newFeel(72);
  addShakeCapped(f, 0.7, 0.9);
  addShakeCapped(f, 0.7, 0.9);
  expect(f.shake).toBe(0.9);
  addShakeCapped(f, -0.5, 0.9);
  expect(f.shake).toBe(0.9);
  f.shake = 0.1;
  addShakeCapped(f, -0.5, 0.9);
  expect(f.shake).toBe(0.1);
});

test('feel: playerHits keeps only the enemies the caller’s shot or fist touched, and their kills', () => {
  const hits = playerHits([
    { kind: 'hit', enemy: 'shot', weapon: 'gun' },
    { kind: 'hit', enemy: 'no-weapon', weapon: null },
    { kind: 'hit', enemy: null, weapon: 'gun' },
    { kind: 'melee', hit: true, enemy: 'fist' },
    { kind: 'melee', hit: false, enemy: 'missed' },
    { kind: 'shot' },
    { kind: 'enemyDown', id: 'shot' },
    { kind: 'enemyDown', id: 'fist' },
    { kind: 'enemyDown', id: 'no-weapon' },
    { kind: 'enemyDown', id: 'other' },
  ]);
  expect([...hits.hits]).toEqual(['shot', 'fist']);
  expect([...hits.kills]).toEqual(['shot', 'fist']);
});
