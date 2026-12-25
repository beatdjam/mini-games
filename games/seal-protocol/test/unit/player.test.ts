// The player's body and hands
import { expect, test } from 'vitest';
import { AMMO } from '../../src/data/ids.ts';
import { GUN, MOVE, START_ROUNDS, USE } from '../../src/data/tune.ts';
import { flat, vec } from '../../src/logic/geom.ts';
import type { Controls, Game } from '../../src/logic/types.ts';
import { heard, put, quiet, run } from '../bots/kit.ts';

function speedOf(more: Partial<Controls>): number {
  const { g } = quiet();
  put(g.p, 2, 0, 10.7);
  g.p.yaw = -Math.PI / 2; // along the corridor, toward +x
  run(g, 0.5, more);
  const from = vec(g.p);
  run(g, 1, more);
  return flat(from, g.p);
}
const total = (g: Game): number => g.p.mag + AMMO.reduce((sum, k) => sum + g.p.reserve[k], 0);

test('walking, running, crouching and stepping back have their own speeds', () => {
  expect(speedOf({ mz: 1 })).toBeCloseTo(MOVE.walk, 1);
  expect(speedOf({ mz: 1, sprint: true })).toBeCloseTo(MOVE.sprint, 1);
  expect(speedOf({ mz: 1, crouch: true })).toBeCloseTo(MOVE.crouch, 1);
  expect(speedOf({ mz: 1, sprint: true, aim: true })).toBeLessThan(MOVE.walk);
});
test('yaw 0 looks to -z, and right is +x', () => {
  const { g } = quiet();
  put(g.p, 18, 0, 22);
  g.p.yaw = 0;
  run(g, 0.5, { mz: 1 });
  expect(g.p.z).toBeLessThan(21.5);
  const x = g.p.x;
  run(g, 0.5, { mx: 1 });
  expect(g.p.x).toBeGreaterThan(x + 0.5);
});
test('steps are heard as far as the way of walking says', () => {
  const s = quiet();
  put(s.g.p, 5, 0, 20);
  run(s.g, 2, { mz: 1, yaw: -Math.PI / 2, crouch: true });
  const soft = heard(s, 'step').pop()?.loud ?? 0;
  run(s.g, 2, { mz: 1, yaw: -Math.PI / 2, sprint: true });
  expect(heard(s, 'step').pop()?.loud ?? 0).toBeGreaterThan(soft * 5);
});
test('changing the rounds keeps every one of them', () => {
  const s = quiet();
  const { g } = s;
  const all = total(g);
  expect(all).toBe(AMMO.reduce((sum, k) => sum + START_ROUNDS[k], 0));
  run(g, 1, { fire: true, pitch: 1.2 });
  const shots = heard(s, 'shot').length;
  expect(shots).toBeGreaterThan(8);
  run(g, GUN.reloadSec + 0.1, { ammo: 'iron' });
  expect(g.p).toMatchObject({ ammo: 'iron', mag: GUN.mag, doing: 'none' });
  expect(total(g)).toBe(all - shots);
});
test('an empty gun clicks, then loads the same kind by itself', () => {
  const s = quiet();
  run(s.g, 3.4, { fire: true, pitch: 1.2 });
  expect(heard(s, 'reload').map(e => e.phase)).toEqual(['start']);
  s.g.p.doing = 'none';
  s.g.p.mag = 0;
  s.g.p.reserve.ball = 0;
  run(s.g, 0.1, { fire: true });
  expect(heard(s, 'dry').length).toBeGreaterThan(0);
});
test('each round throws the view, and the kick is there for one step', () => {
  const s = quiet();
  run(s.g, 1 / 60, { fire: true });
  expect(s.g.p.kick?.up).toBeGreaterThan(0);
  run(s.g, 1 / 60);
  expect(s.g.p.kick?.up).toBe(0);
});
test('the sights gather the rounds, and firing scatters them', () => {
  const { g } = quiet();
  const hip = g.p.spread;
  run(g, 1.2, { aim: true });
  expect(g.p.spread).toBeLessThan(hip / 4);
  run(g, 1, { aim: true, fire: true, pitch: 1.2 });
  expect(g.p.spread).toBeGreaterThan(GUN.sights * 2);
});
test('a bandage takes its time and heals', () => {
  const { g } = quiet();
  g.p.hp = 30;
  run(g, MOVE.healSec - 0.1, { heal: true });
  expect(g.p.hp).toBe(30);
  run(g, 0.2);
  expect(g.p).toMatchObject({ hp: 30 + MOVE.heal, bandages: MOVE.bandages - 1, doing: 'none' });
});
test('use takes what is near, after its time, once per press', () => {
  const s = quiet();
  const { g } = s;
  const prop = g.props.find(p => p.kind === 'supply' && p.what === 'bandage');
  if (!prop) throw new Error('no bandage was laid out');
  g.props = [prop, { ...prop, id: 'other' }];
  put(g.p, prop.x, prop.y, prop.z);
  run(g, USE.supply - 0.1, { use: true });
  expect(g.p.doing).toBe('use');
  run(g, 3, { use: true });
  expect(g.p.bandages).toBe(MOVE.bandages + 1);
  run(g, 0.1);
  run(g, 1, { use: true });
  expect(g.p.bandages).toBe(MOVE.bandages + 2);
});
test('the gate lets the player out at any time; the back way only after the sealing', () => {
  const back = quiet();
  put(back.g.p, 18, 0, -5);
  run(back.g, 3, { use: true });
  expect(back.g.stage).not.toBe('out');
  const gate = quiet();
  put(gate.g.p, 9, 0, 25);
  run(gate.g, 3, { use: true });
  expect(gate.g.stage).toBe('out');
});
