import { expect, test } from 'vitest';
import { createSoldierKit } from '../../src/view/soldierKit.ts';

const MEN = 24;
const TRIANGLES_MAX = 100_000; // for all of them; the whole field is drawn with a shadow pass on top
test('the kit is whole, and light enough for every man on screen', () => {
  let triangles = 0;
  for (const [name, geometry] of Object.entries(createSoldierKit())) {
    const { array, count } = geometry.attributes.position;
    expect(count, name).toBeGreaterThan(0);
    expect([...array].every(Number.isFinite), name).toBe(true);
    triangles += count / 3;
  }
  expect(triangles * MEN).toBeLessThan(TRIANGLES_MAX);
});
