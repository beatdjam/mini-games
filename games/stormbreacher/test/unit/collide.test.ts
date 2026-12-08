import { expect, test } from 'vitest';
import { rectDistance, type GroundRect } from '@engine/world/index.ts';
import { MOVE_TUNE } from '../../src/data/tune.ts';
import { newMech, stepMech, type MechEvent, type MechInput, type MechState } from '../../src/logic/mech.ts';

const idle: MechInput = {
  moveX: 0,
  moveZ: 0,
  turn: 0,
  jump: false,
  jumpHeld: false,
  boost: false,
  fire: false,
};

const input = (over: Partial<MechInput>): MechInput => ({ ...idle, ...over });

test('the mech stops at a wall hit head-on and does not enter it', () => {
  const rect: GroundRect = { x: 0, z: -5, halfW: 5, halfD: 0.5, yaw: 0 };
  const world = { rects: [rect], radius: 1 };
  const m = newMech();
  for (let i = 0; i < 120; i++) {
    stepMech(m, input({ moveZ: 1 }), 1 / 60, MOVE_TUNE, 0, world);
    expect(rectDistance(rect, m.x, m.z)).toBeGreaterThanOrEqual(1 - 1e-6);
  }
  expect(m.z).toBeCloseTo(-3.5, 6);
  expect(m.x).toBeCloseTo(0, 6);
});

// Walks the mech into the square from the front right for 2 s and returns what happened.
function runSlide(): { mech: MechState; events: MechEvent[]; frames: { x: number; z: number }[] } {
  const rect: GroundRect = { x: 0, z: 0, halfW: 2, halfD: 2, yaw: 0 };
  const world = { rects: [rect], radius: 1 };
  const m = newMech();
  m.x = -1;
  m.z = 4;
  m.yaw = 0;
  const events: MechEvent[] = [];
  const frames: { x: number; z: number }[] = [];
  for (let i = 0; i < 120; i++) {
    events.push(...stepMech(m, input({ moveX: 1, moveZ: 1 }), 1 / 60, MOVE_TUNE, 0, world));
    expect(rectDistance(rect, m.x, m.z)).toBeGreaterThanOrEqual(1 - 1e-6);
    frames.push({ x: m.x, z: m.z });
  }
  return { mech: m, events, frames };
}

test('a glancing hit slides along the wall', () => {
  const { mech, frames } = runSlide();
  const touched = frames.some(frame => frame.x >= -2 && frame.x <= 2 && frame.z < 3.01);
  expect(touched).toBe(true);
  expect(mech.x).toBeGreaterThan(2);
});

test('a long frame still cannot pass a thin wall at boost speed', () => {
  const rect: GroundRect = { x: 0, z: -5, halfW: 5, halfD: 0.1, yaw: 0 };
  const world = { rects: [rect], radius: 1 };
  const m = newMech();
  for (let i = 0; i < 8; i++) {
    stepMech(m, input({ boost: true }), 0.25, MOVE_TUNE, 0, world);
    expect(m.z).toBeGreaterThanOrEqual(-5 + 0.1 + 1 - 1e-6);
  }
  // without the world the mech runs through the wall
  const free = newMech();
  for (let i = 0; i < 8; i++) stepMech(free, input({ boost: true }), 0.25, MOVE_TUNE, 0);
  expect(free.z).toBeLessThan(-5);
  // with one long step per frame the wall is missed, which proves the splitting is what stops it
  const unbroken = newMech();
  const longTune = { ...MOVE_TUNE, maxStep: 0.25 };
  for (let i = 0; i < 8; i++) stepMech(unbroken, input({ boost: true }), 0.25, longTune, 0, world);
  expect(unbroken.z).toBeLessThan(-5);
});

test('the same input gives the same result', () => {
  const first = runSlide();
  const second = runSlide();
  expect(second.mech).toEqual(first.mech);
  expect(second.events).toEqual(first.events);
});
