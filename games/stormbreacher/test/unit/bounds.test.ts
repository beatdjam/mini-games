// Nobody goes where there is no way: through a wall beside its hole, off the river, or past the end of the road.
import { expect, test } from 'vitest';
import { AREAS } from '../../src/data/areas.ts';
import { CHURCH_Z } from '../../src/data/field.ts';
import { BRIDGE, ROUTES } from '../../src/data/routes.ts';
import { spawnEnemy } from '../../src/logic/combat.ts';
import { seedDice } from '../../src/logic/dice.ts';
import { newSortie, stepSortie } from '../../src/logic/sortie.ts';
import type { Controls, Enemy, Game, Mission } from '../../src/logic/types.ts';
import { breakWall, holeAt } from '../../src/logic/walls.ts';

const STEP = 1 / 60;
const still: Controls = { mx: 0, mz: 0, yaw: 0, fire: false, guard: false, dash: false, aim: null };
function alone(mission: Mission): Game {
  seedDice(1);
  const g = newSortie(mission, () => {});
  g.enemies = [];
  return g;
}
// steps it with nobody else about, and with a mech that nothing hurts
function watch(g: Game, c: Controls, sec: number, keep: Enemy[], each: () => void): void {
  for (let i = 0; i < sec / STEP; i++) {
    g.enemies = g.enemies.filter(e => keep.includes(e));
    g.mech.hp = 100;
    stepSortie(g, c, STEP);
    each();
  }
}
test.each(['ram', 'tank'] as const)('a %s left behind a wall comes through the hole or not at all', kind => {
  const g = alone('station');
  const [wall] = g.walls;
  breakWall(g, wall, wall.parts[0]);
  g.mech.x = 12;
  g.mech.z = wall.z + 25;
  const e = spawnEnemy(g, kind, 9, wall.z - 8, { stop: wall.z + 20 });
  let z = e.z;
  watch(g, still, 40, [e], () => {
    if (e.hp > 0 && z < wall.z && e.z >= wall.z) expect(holeAt(wall, e.x), `at x ${e.x}`).toBeDefined();
    z = e.z;
    g.mech.x = 12;
    g.mech.z = wall.z + 25;
  });
  if (kind === 'ram') expect(e.z).toBeGreaterThan(wall.z);
});
test('a barge stays on the river when the mech has left the bridge', () => {
  const g = alone('bridge');
  for (const w of g.walls) breakWall(g, w, w.parts[0]);
  g.mech.z = BRIDGE.farZ - 20;
  const e = spawnEnemy(g, 'barge', BRIDGE.bargeX, BRIDGE.farZ + 30, { lift: BRIDGE.bargeLift });
  watch(g, still, 20, [e], () => {
    g.mech.z = BRIDGE.farZ - 20;
  });
  expect(e.z).toBeGreaterThan(BRIDGE.farZ + 8);
});
test.each(['town', 'station', 'capital', 'bridge'] as const)(
  '%s: a charge over the edge does not throw the mech back',
  id => {
    const g = alone(id);
    for (const w of g.walls) breakWall(g, w, w.parts[0]);
    g.march!.part = 0;
    Object.assign(g.mech, { z: ROUTES[id].endZ + 3, guard: 1, press: 99 });
    let last = g.mech.z;
    const c = { ...still, guard: true };
    watch(g, { ...c, fire: true }, 2, [], () => {
      expect(g.mech.z - last, `from ${last}`).toBeLessThan(1);
      last = g.mech.z;
    });
    expect(g.mech.z).toBeLessThan(ROUTES[id].endZ);
    // and nobody walks further out from there
    watch(g, { ...still, mz: 1 }, 2, [], () => {});
    expect(g.mech.z).toBeGreaterThan(last - 0.5);
  },
);
test('a charge at the side of the churchyard goes from where the mech stands', () => {
  const g = alone('church');
  const x = AREAS.church.half - 3;
  Object.assign(g.mech, { x, z: CHURCH_Z - 20, guard: 1, press: 50 });
  watch(g, { ...still, guard: true, fire: true }, 0.2, [], () => {});
  expect(g.mech.charge).not.toBeNull();
  expect(g.mech.x).toBeCloseTo(x, 0);
});
