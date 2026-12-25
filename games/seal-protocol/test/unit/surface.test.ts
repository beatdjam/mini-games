import { describe, expect, it } from 'vitest';
import type { School } from '../../src/data/school/types.ts';
import { floorBelow, surfaceAt } from '../../src/view/fx/surface.ts';

// one room, 6 m by 8 m, with a window in its west wall, a desk and a row of lockers
const school = {
  rooms: [{ id: 'a', kind: 'class', level: 0, high: 3, lamps: true, start: false, x0: 0, z0: 0, x1: 6, z1: 8 }],
  walls: [
    { x0: 0, z0: 0, x1: 0, z1: 8, level: 0, low: 0, high: 1, window: false },
    { x0: 0, z0: 0, x1: 0, z1: 8, level: 0, low: 1, high: 2.4, window: true },
    { x0: 0, z0: 0, x1: 6, z1: 0, level: 0, low: 0, high: 3, window: false },
  ],
  blocks: [
    { x0: 2, z0: 3, x1: 3, z1: 4, level: 0, top: 0.7, look: 'desk', yaw: 0 },
    { x0: 4, z0: 3, x1: 5, z1: 4, level: 0, top: 1.8, look: 'locker', yaw: 0 },
  ],
} as unknown as School; // only what a round can hit

const gun = { x: 3, y: 1.4, z: 7 };
describe('what a round has struck', () => {
  it('knows plaster below a window and glass in it, and faces the gun', () => {
    expect(surfaceAt(school, gun, { x: 0.02, y: 0.5, z: 3 })).toEqual({ stuff: 'plaster', nx: 1, ny: 0, nz: 0 });
    expect(surfaceAt(school, gun, { x: 0.02, y: 1.6, z: 3 })).toEqual({ stuff: 'glass', nx: 1, ny: 0, nz: 0 });
    expect(surfaceAt(school, gun, { x: 3.5, y: 1.6, z: 0.05 })).toEqual({ stuff: 'plaster', nx: 0, ny: 0, nz: 1 });
  });
  it('knows furniture by its look', () => {
    expect(surfaceAt(school, gun, { x: 2.5, y: 0.4, z: 4 })).toEqual({ stuff: 'wood', nx: 0, ny: 0, nz: 1 });
    expect(surfaceAt(school, gun, { x: 2.5, y: 0.7, z: 3.5 })).toEqual({ stuff: 'wood', nx: 0, ny: 1, nz: 0 });
    expect(surfaceAt(school, gun, { x: 4.5, y: 1, z: 4 })).toEqual({ stuff: 'metal', nx: 0, ny: 0, nz: 1 });
  });
  it('knows the floor and the ceiling', () => {
    expect(surfaceAt(school, gun, { x: 1.5, y: 0, z: 5 })).toEqual({ stuff: 'wood', nx: 0, ny: 1, nz: 0 });
    expect(surfaceAt(school, gun, { x: 1.5, y: 3, z: 5 })).toEqual({ stuff: 'plaster', nx: 0, ny: -1, nz: 0 });
  });
  it('turns to the gun when nothing in the plan is near', () => {
    const s = surfaceAt(school, gun, { x: 3, y: 1.4, z: 5 });
    expect([s.nx, s.ny, s.nz]).toEqual([0, 0, 1]);
  });
  it('gives the floor of the storey a height belongs to', () => {
    expect(floorBelow(1.4)).toBe(0);
    expect(floorBelow(3.6)).toBe(3.6);
    expect(floorBelow(5)).toBe(3.6);
  });
});
