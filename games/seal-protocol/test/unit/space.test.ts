// The school to stand in: floors, walls, lines of sight, and the ways between rooms
import { expect, test } from 'vitest';
import type { School } from '../../src/data/school/types.ts';
import { newWalker } from '../../src/logic/mind.ts';
import { newDive } from '../../src/logic/dive.ts';
import { canStand, clearWalk, findPath, walkLength } from '../../src/logic/path.ts';
import { floorAt, isClear, moveBody, ray, roomAt, sees, spotVec } from '../../src/logic/space.ts';
import type { Vec } from '../../src/logic/types.ts';
import { walkTo } from '../../src/logic/walker.ts';
import { SMALL } from '../bots/smallSchool.ts';

const at = (x: number, y: number, z: number): Vec => ({ x, y, z });
const spotsOf = (s: School): Vec[] =>
  [...Object.values(s.spots).flat(), ...Object.values(s.places), s.start, s.exits.gate, s.exits.back].map(o =>
    spotVec(s, o),
  );

test('the floor under the feet: ground, stair and upper floor', () => {
  expect(floorAt(SMALL, 9, 5, 0)).toBe(0);
  expect(floorAt(SMALL, 9, 5, 3.6)).toBe(3.6);
  expect(floorAt(SMALL, 1, 4.3, 1.8)).toBeCloseTo(1.8);
  expect(roomAt(SMALL, 9, 5, 0)).toBe('science');
  expect(roomAt(SMALL, 9, 5, 3.6)).toBe('music');
  expect(roomAt(SMALL, 200, 5, 0)).toBeNull();
});
test('a wall stops a body, a doorway lets it through', () => {
  const p = at(9, 0, 4);
  for (let i = 0; i < 200; i++) moveBody(SMALL, p, -0.05, 0, 0.3);
  expect(p.x).toBeGreaterThan(5.3);
  const q = at(3.6, 0, 8);
  for (let i = 0; i < 60; i++) moveBody(SMALL, q, 0, 0.05, 0.3);
  expect(q.z).toBeGreaterThan(10);
});
test('no one falls off the upper floor or climbs a stair from its side', () => {
  const rail = at(3, 0, 4.5); // beside the ramp on the ground
  for (let i = 0; i < 60; i++) moveBody(SMALL, rail, -0.05, 0, 0.3);
  expect(rail.y).toBeLessThan(0.6);
  expect(rail.x).toBeGreaterThan(2.2);
});
test('rounds stop at windows, sight does not', () => {
  const a = at(20, 1.5, 11);
  const b = at(20, 1.5, 16);
  expect(sees(SMALL, a, b)).toBe(true);
  expect(ray(SMALL, a, at(0, 0, 1), 20).d).toBeLessThan(1.5);
  expect(sees(SMALL, a, at(20, 1.5, 4))).toBe(false);
  expect(sees(SMALL, a, at(20, 5.1, 11))).toBe(false); // the floor between
  expect(ray(SMALL, a, at(0, -1, 0), 20)).toMatchObject({ what: 'floor', d: 1.5 });
});
test('low furniture stops sight only below its top', () => {
  expect(sees(SMALL, at(18.5, 1.5, 1.5), at(18.5, 1.5, 4))).toBe(true);
  expect(sees(SMALL, at(18.5, 0.4, 1.5), at(18.5, 0.4, 4))).toBe(false);
});
test('every spot can be walked to from the start, over the stairs too', () => {
  const start = spotVec(SMALL, SMALL.start);
  for (const s of spotsOf(SMALL)) {
    expect(canStand(SMALL, s)).toBe(true);
    expect(walkLength(SMALL, start, s)).toBeLessThan(90);
  }
});
test('a walker gets from any spot to any other without being caught on a corner', () => {
  const g = newDive(1, SMALL, () => {});
  const spots = spotsOf(SMALL);
  for (let i = 0; i < spots.length; i++) {
    const from = spots[i];
    const to = spots[(i * 17 + 5) % spots.length];
    const body = { ...from, yaw: 0 };
    const w = newWalker();
    const len = walkLength(SMALL, from, to);
    let t = 0;
    while (Math.hypot(body.x - to.x, body.z - to.z) > 0.8 || Math.abs(body.y - to.y) > 0.6) {
      walkTo(g, body, w, to, 3, 0.3, 1 / 60);
      t += 1 / 60;
      if (t > (len / 3) * 1.5 + 3)
        throw new Error(`${JSON.stringify([body, w])} stuck from ${JSON.stringify(from)} to ${JSON.stringify(to)}`);
    }
  }
});
test('a walker pushed behind a corner looks for another way', () => {
  const g = newDive(1, SMALL, () => {});
  const body = { x: 9.5, y: 0, z: 10.7, yaw: 0 };
  const w = newWalker();
  const goal = at(9.5, 0, 6);
  for (let i = 0; i < 30; i++) walkTo(g, body, w, goal, 2, 0.3, 1 / 60);
  Object.assign(body, { x: 17, z: 6 }); // into the next room
  for (let i = 0; i < 60 * 14; i++) walkTo(g, body, w, goal, 2, 0.3, 1 / 60);
  expect(Math.hypot(body.x - goal.x, body.z - goal.z)).toBeLessThan(0.5);
});
test('a straight walk is only clear without a wall between', () => {
  expect(clearWalk(SMALL, at(2, 0, 10.5), at(35, 0, 10.5))).toBe(true);
  expect(clearWalk(SMALL, at(9, 0, 4), at(20, 0, 4))).toBe(false);
  expect(findPath(SMALL, at(9, 0, 4), at(9, 3.6, 5))?.pop()?.y).toBeCloseTo(3.6);
  expect(isClear(SMALL, 5, 4, 0, 0.3)).toBe(false);
});
