import { expect, test } from 'vitest';
import { ALLY_HP_TUNE, ALLY_TUNE } from '../../src/data/allies.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import { catchUp, healthCall, moveAlly, newAlly, stepAlly, type AllyFollow } from '../../src/logic/allies.ts';

const DT = 1 / 60;
const WAY = M1.paths['beach-run'];
const FOLLOW: AllyFollow = {
  holdZ: -85,
  bounds: { minX: -100, maxX: 100, minZ: -300, maxZ: 200 },
  walls: [],
};

test('the ally starts at the first point of its way, facing the second, on the ground and not yet called', () => {
  const ally = newAlly('buddy', WAY);
  expect([ally.x, ally.z]).toEqual([WAY[0].x, WAY[0].z]);
  expect(ally.y).toBe(0);
  expect(ally.hurtCalled).toBe(false);
  expect(ally.down).toBe(false);
  // the first two points are the deck and the foot of the craft's ramp, straight toward -z
  expect(ally.yaw).toBe(0);
});

test('the ally runs at ALLY_TUNE.speed along the way', () => {
  const ally = newAlly('buddy', [
    { x: 0, z: 100 },
    { x: 0, z: 0 },
  ]);
  for (let i = 0; i < 60; i++) stepAlly(ally, DT);
  expect(ally.z).toBeCloseTo(100 - ALLY_TUNE.speed, 6);
  expect(ally.x).toBe(0);
  expect(ally.yaw).toBeCloseTo(0, 6);
});

test('a long step still follows the corners of the way', () => {
  const ally = newAlly('buddy', [
    { x: 0, z: 0 },
    { x: 0, z: -3 },
    { x: 4, z: -3 },
  ]);
  stepAlly(ally, 100 / ALLY_TUNE.speed);
  expect([ally.x, ally.z]).toEqual([4, -3]);
  expect(ally.next).toBe(3);
});

test('the ally runs to the end of its way and stays there', () => {
  const ally = newAlly('buddy', WAY);
  for (let i = 0; i < 60 * 30; i++) stepAlly(ally, DT);
  const last = WAY[WAY.length - 1];
  expect([ally.x, ally.z]).toEqual([last.x, last.z]);
  expect(ally.down).toBe(false);
});

// SB-2305: an ally that has run out its way walks on to the infantry's waiting line, at its own x, `followBack` seaward
// of it, and stops there.
test('an ally that has run out its way walks to its slot seaward of the waiting line and stops', () => {
  const ally = newAlly('cover-b1', [
    { x: 0, z: -60 },
    { x: 0, z: -70 },
  ]);
  ally.next = ally.way.length;
  for (let i = 0; i < 60 * 10; i++) stepAlly(ally, DT, undefined, FOLLOW);
  expect(ally.x).toBeCloseTo(ALLY_TUNE.followSlots['cover-b1'], 6);
  expect(ally.z).toBeCloseTo(FOLLOW.holdZ + ALLY_TUNE.followBack, 6);
  expect(ally.next).toBe(ally.way.length);
});

test('a waiting line seaward of the ally, or less than followGap landward, leaves it where it stands', () => {
  const ally = newAlly('cover-b2', [
    { x: 0, z: -60 },
    { x: 0, z: -70 },
  ]);
  ally.next = ally.way.length;
  for (const holdZ of [-50, -70 + ALLY_TUNE.followGap - 1]) {
    const was = { x: ally.x, z: ally.z };
    for (let i = 0; i < 60; i++) stepAlly(ally, DT, undefined, { ...FOLLOW, holdZ });
    expect([ally.x, ally.z]).toEqual([was.x, was.z]);
  }
});

test('an allyMove puts an ally following the line back on the script’s way', () => {
  const ally = newAlly('cover-b1', [
    { x: 0, z: -60 },
    { x: 0, z: -70 },
  ]);
  ally.next = ally.way.length;
  for (let i = 0; i < 60 * 5; i++) stepAlly(ally, DT, undefined, FOLLOW);
  const lineZ = FOLLOW.holdZ + ALLY_TUNE.followBack;
  expect(ally.z).toBeCloseTo(lineZ, 6);

  const next = [
    { x: ally.x, z: ally.z },
    { x: 0, z: -120 },
  ];
  moveAlly(ally, next);
  stepAlly(ally, DT, undefined, FOLLOW);
  expect(ally.next).toBe(1);
  expect(ally.z).toBeLessThan(lineZ);
});

// SB-2303: the allies call on the radio for their health, not for a fate. The first time the health falls below
// ALLY_TUNE.callAt of the full health it calls once; a fall owes the fall's call instead.
test('an ally calls that it is hit the first time its health falls below callAt', () => {
  const ally = newAlly('cover-b1', WAY);
  const full = ALLY_HP_TUNE.sniper;
  expect(healthCall(ally, full)).toBeNull(); // full health
  ally.hp = full * ALLY_TUNE.callAt; // exactly at the line is not below it
  expect(healthCall(ally, full)).toBeNull();
  ally.hp = full * ALLY_TUNE.callAt - 1;
  expect(healthCall(ally, full)).toBe('hurt');
  expect(ally.hurtCalled).toBe(true);
  expect(healthCall(ally, full)).toBeNull(); // the call comes once
  ally.hp = 0;
  ally.down = true;
  expect(healthCall(ally, full)).toBe('down');
});

test('an ally brought down from above callAt owes only the fall call', () => {
  const ally = newAlly('cover-b1', WAY);
  ally.hp = 0;
  ally.down = true;
  expect(healthCall(ally, ALLY_HP_TUNE.sniper)).toBe('down');
  expect(ally.hurtCalled).toBe(false);
});

test('a way with no point is refused', () => {
  expect(() => newAlly('buddy', [])).toThrow(/no point/);
});

test('moving an ally swaps its way, starts at the next point and faces on from where it stands', () => {
  const ally = newAlly('cover-b1', M1.paths['b1-run-l1b']);
  stepAlly(ally, 60 / ALLY_TUNE.speed); // 60 m along the way, so it stands away from the first point
  const from = { x: ally.x, z: ally.z };
  const next = M1.paths['c1-run-l2b'];
  moveAlly(ally, next);
  expect(ally.next).toBe(1);
  // the state does not jump to the new way's first point: it runs on from where it stood
  expect([ally.x, ally.z]).toEqual([from.x, from.z]);
  // the new way is a copy, not the mission's list
  expect(ally.way).toEqual(next.map(point => ({ ...point })));
  expect(ally.way).not.toBe(next);
  expect(ally.yaw).toBeCloseTo(Math.atan2(-(next[1].x - from.x), -(next[1].z - from.z)), 6);
});

test('a fallen ally keeps the way and the place it fell at', () => {
  const ally = newAlly('buddy', WAY);
  stepAlly(ally, 60 / ALLY_TUNE.speed);
  ally.down = true; // as the enemy's fire leaves it
  const was = { way: ally.way, next: ally.next, x: ally.x, z: ally.z };
  moveAlly(ally, M1.paths['c1-run-l2b']);
  expect(ally.way).toBe(was.way);
  expect(ally.next).toBe(was.next);
  expect([ally.x, ally.z]).toEqual([was.x, was.z]);
});

test('moving an ally along a way with no point is refused', () => {
  const ally = newAlly('buddy', WAY);
  expect(() => moveAlly(ally, [])).toThrow(/no point/);
});

// SB-2044: an ally that has fallen behind the mech runs faster, up to catchMul times. SB-2303 lets every ally catch up,
// as no ally has a fate to keep its pace for any more.
const LONG_WAY = [
  { x: 0, z: 200 },
  { x: 0, z: -200 },
];

test('an ally keeps its pace within catchGap of the mech, ahead of it, or with no mech to follow', () => {
  const ally = newAlly('cover-b1', LONG_WAY);
  expect(catchUp(ally)).toBe(1);
  expect(catchUp(ally, { x: 0, z: ally.z - ALLY_TUNE.catchGap })).toBe(1); // exactly at the gap
  expect(catchUp(ally, { x: 0, z: ally.z + 100 })).toBe(1); // the mech is on the sea side, so the ally is ahead
});

test('an ally behind the mech speeds up evenly from catchGap to catchMul over catchRamp', () => {
  const ally = newAlly('cover-b1', LONG_WAY);
  const half = catchUp(ally, { x: 0, z: ally.z - ALLY_TUNE.catchGap - ALLY_TUNE.catchRamp / 2 });
  expect(half).toBeCloseTo(1 + (ALLY_TUNE.catchMul - 1) / 2, 6);
  expect(catchUp(ally, { x: 0, z: ally.z - ALLY_TUNE.catchGap - ALLY_TUNE.catchRamp })).toBeCloseTo(
    ALLY_TUNE.catchMul,
    6,
  );
  expect(catchUp(ally, { x: 0, z: ally.z - 1000 })).toBeCloseTo(ALLY_TUNE.catchMul, 6);
  const far = { x: 0, z: ally.z - 1000 };
  for (let i = 0; i < 60; i++) stepAlly(ally, DT, far);
  expect(200 - ally.z).toBeCloseTo(ALLY_TUNE.speed * ALLY_TUNE.catchMul, 6);
});

test('the buddy, which fell at beach-mid before, catches up like the rest', () => {
  const ally = newAlly('buddy', LONG_WAY);
  expect(catchUp(ally, { x: 0, z: ally.z - 1000 })).toBeCloseTo(ALLY_TUNE.catchMul, 6);
});
