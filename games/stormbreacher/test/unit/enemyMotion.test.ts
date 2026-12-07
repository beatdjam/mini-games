import { expect, test } from 'vitest';
import { DOWN_SCALE_Y, ENEMY_FALL, ENEMY_GAIT, ENEMY_RECOIL } from '../../src/data/enemyLooks.ts';
import {
  fallHeight,
  fallPitch,
  gaitLean,
  gaitLift,
  gaitSway,
  motionSeed,
  newEnemyMotion,
  recoilDrop,
  recoilPitch,
  stepEnemyMotion,
  type EnemyMotion,
} from '../../src/view/enemyMotion.ts';

const DT = 1 / 60;

// Walks an enemy at `speed` (m/s) for `seconds`, reporting each frame at a steady time step.
function walk(m: EnemyMotion, seconds: number, speed: number): void {
  let t = m.at;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    t += DT;
    stepEnemyMotion(m, m.x + speed * DT, m.z, t, 0);
  }
}

test('walking lifts and sways the body, and standing still settles it back', () => {
  const m = newEnemyMotion('grunt', 0, 0, 0, 0);
  walk(m, 0.5, 3.5);
  expect(m.walk).toBe(1);
  expect(gaitLift(m)).toBeGreaterThan(0);
  expect(gaitLift(m)).toBeLessThanOrEqual(ENEMY_GAIT.grunt.bob);
  expect(Math.abs(gaitSway(m))).toBeGreaterThan(0);
  expect(Math.abs(gaitSway(m))).toBeLessThanOrEqual(ENEMY_GAIT.grunt.sway + 1e-9);
  walk(m, 0.5, 0);
  expect(m.walk).toBe(0);
  expect(gaitLift(m)).toBe(0);
  expect(gaitSway(m)).toBeCloseTo(0, 10);
  expect(gaitLean(m)).toBe(0);
});

test('a faster walk covers the gait cycle faster, and the assault leans forward', () => {
  const slow = newEnemyMotion('grunt', 0, 0, 0, 0);
  const fast = newEnemyMotion('grunt', 0, 0, 0, 0);
  walk(slow, 0.3, 2);
  walk(fast, 0.3, 6);
  expect(fast.phase).toBeGreaterThan(slow.phase);

  const assault = newEnemyMotion('assault', 0, 0, 0, 0);
  walk(assault, 0.5, 6.5);
  expect(gaitLean(assault)).toBeCloseTo(ENEMY_GAIT.assault.lean, 10);
  expect(gaitLean(slow)).toBe(0);
});

test('each soldier starts its gait at a different point of the cycle', () => {
  const a = motionSeed('b-squad-1');
  const b = motionSeed('b-squad-2');
  expect(a).not.toBe(b);
  expect(a).toBeGreaterThanOrEqual(0);
  expect(a).toBeLessThan(1);
  const first = newEnemyMotion('grunt', 0, 0, 0, a);
  const second = newEnemyMotion('grunt', 0, 0, 0, b);
  walk(first, 0.2, 3.5);
  walk(second, 0.2, 3.5);
  expect(gaitLift(first)).not.toBeCloseTo(gaitLift(second), 10);
});

test('a shot tips the body back and sinks it, then it comes back over the kind’s seconds', () => {
  const m = newEnemyMotion('grunt', 0, 0, 0, 0);
  stepEnemyMotion(m, 0, 0, DT, 0.2);
  expect(recoilPitch(m)).toBe(0);
  stepEnemyMotion(m, 0, 0, 2 * DT, 1.5);
  expect(m.recoil).toBe(1);
  expect(recoilPitch(m)).toBeCloseTo(ENEMY_RECOIL.grunt.pitch, 10);
  expect(recoilDrop(m)).toBeCloseTo(ENEMY_RECOIL.grunt.drop, 10);
  let t = 2 * DT;
  for (let i = 0; i < Math.round(ENEMY_RECOIL.grunt.sec / DT) + 1; i++) {
    t += DT;
    stepEnemyMotion(m, 0, 0, t, 0);
  }
  expect(m.recoil).toBe(0);
  expect(recoilPitch(m)).toBe(0);
  expect(recoilDrop(m)).toBe(0);
});

test('the heavy kicks further and longer than a grunt', () => {
  const grunt = newEnemyMotion('grunt', 0, 0, 0, 0);
  const heavy = newEnemyMotion('heavy', 0, 0, 0, 0);
  stepEnemyMotion(grunt, 0, 0, DT, 0);
  stepEnemyMotion(heavy, 0, 0, DT, 0);
  stepEnemyMotion(grunt, 0, 0, 2 * DT, 2);
  stepEnemyMotion(heavy, 0, 0, 2 * DT, 4);
  expect(recoilPitch(heavy)).toBeGreaterThan(recoilPitch(grunt));
  let t = 2 * DT;
  for (let i = 0; i < Math.round((ENEMY_RECOIL.grunt.sec + 0.05) / DT); i++) {
    t += DT;
    stepEnemyMotion(grunt, 0, 0, t, 0);
    stepEnemyMotion(heavy, 0, 0, t, 0);
  }
  expect(grunt.recoil).toBe(0);
  expect(heavy.recoil).toBeGreaterThan(0);
});

test('a fall eases down into the fallen shape, tipping away and back over its seconds', () => {
  expect(fallHeight(0)).toBe(1);
  expect(fallHeight(ENEMY_FALL.sec)).toBeCloseTo(DOWN_SCALE_Y, 10);
  const half = ENEMY_FALL.sec / 2;
  // ease-in: the first half drops less than the second, so it is slower at the start
  const firstDrop = 1 - fallHeight(half);
  const secondDrop = fallHeight(half) - fallHeight(ENEMY_FALL.sec);
  expect(firstDrop).toBeGreaterThan(0);
  expect(firstDrop).toBeLessThan(secondDrop);
  expect(fallPitch(0)).toBe(0);
  expect(fallPitch(ENEMY_FALL.sec)).toBeCloseTo(ENEMY_FALL.pitch, 10);
  expect(fallPitch(ENEMY_FALL.sec * 2)).toBeCloseTo(ENEMY_FALL.pitch, 10);
  expect(fallPitch(half)).toBeCloseTo(ENEMY_FALL.pitch / 2, 10);
});
