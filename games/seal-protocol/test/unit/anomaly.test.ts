// The one rule that each anomaly goes by, and that keeping to it is safe
import { expect, test } from 'vitest';
import { ANOMALY, MIKAERI } from '../../src/data/tune.ts';
import { flat, vec } from '../../src/logic/geom.ts';
import { mindOf } from '../../src/logic/mind.ts';
import { watched } from '../../src/logic/watch.ts';
import { heard, letIn, put, quiet, run } from '../bots/kit.ts';

const EAST = -Math.PI / 2;
const WEST = Math.PI / 2;

test('mikaeri stands still while it is looked at, and comes when it is not', () => {
  const { g } = quiet(1, 'mikaeri');
  put(g.p, 6, 0, 10.7);
  letIn(g, 18, 0, 10.7);
  g.p.yaw = EAST;
  run(g, 3);
  expect(watched(g)).toBe(true);
  expect(g.anomaly).toMatchObject({ x: 18, charge: 1 });
  g.p.yaw = WEST;
  run(g, 1.5);
  expect(flat(g.p, g.anomaly)).toBeLessThan(9);
  run(g, 4);
  expect(g.p.hp).toBe(100 - ANOMALY.damage);
  expect(g.anomaly.state).toBe('gone');
});
test('looking too long makes the player blink, and only then it moves', () => {
  const s = quiet(1, 'mikaeri');
  put(s.g.p, 6, 0, 10.7);
  letIn(s.g, 18, 0, 10.7);
  s.g.p.yaw = EAST;
  run(s.g, MIKAERI.stareSec - 0.1);
  expect(heard(s, 'blink')).toHaveLength(0);
  run(s.g, 1);
  expect(heard(s, 'blink')).toHaveLength(1);
  expect(s.g.anomaly.x).toBeLessThan(17);
});
test('backing away with the eyes on mikaeri is safe', () => {
  const { g } = quiet(1, 'mikaeri');
  put(g.p, 30, 0, 10.7);
  letIn(g, 34, 0, 10.7);
  g.p.yaw = EAST;
  run(g, 12, { mz: -1 });
  expect(g.p.hp).toBe(100);
  expect(flat(g.p, g.anomaly)).toBeGreaterThan(8);
});
test('yobigoe passes by who stays quiet, and comes to who runs', () => {
  const still = quiet(1, 'yobigoe').g;
  put(still.p, 16, 0, 9.6);
  letIn(still, 22, 0, 11);
  run(still, 6, { mz: 0.6, crouch: true, yaw: WEST });
  expect(still.p.hp).toBe(100);
  expect(still.anomaly.state).toBe('roam');
  const loud = quiet(1, 'yobigoe').g;
  put(loud.p, 16, 0, 10.7);
  letIn(loud, 27, 0, 10.7);
  loud.p.yaw = EAST;
  run(loud, 5, { mz: 1, sprint: true });
  expect(loud.p.hp).toBeLessThan(100);
});
test('yobigoe brushes past who stands still', () => {
  const { g } = quiet(1, 'yobigoe');
  put(g.p, 16, 0, 10.7);
  letIn(g, 16.6, 0, 10.7);
  run(g, 5);
  expect(g.p.hp).toBe(100);
});
test('yobigoe goes to the bell even when the player has left it', () => {
  const { g } = quiet(1, 'yobigoe');
  put(g.p, 14, 0, 10.7);
  letIn(g, 28, 0, 10.7);
  run(g, 1 / 60, { bell: true });
  const rung = vec(g.p);
  put(g.p, 9.5, 0, 7);
  run(g, 5);
  expect(flat(g.anomaly, rung)).toBeLessThan(1.5);
  expect(g.p.hp).toBe(100);
});
test('hikui does not find who stands in the dark, and comes to the torch', () => {
  const { g } = quiet(1, 'hikui');
  g.lit = {};
  put(g.p, 10, 0, 9.6);
  letIn(g, 24, 0, 10.7);
  run(g, 1 / 60, { light: true });
  expect(g.p.torch).toBe(false);
  run(g, 6);
  expect(g.anomaly.state).toBe('roam');
  expect(g.p.hp).toBe(100);
  put(g.anomaly, 24, 0, 10.7);
  run(g, 7, { light: true });
  expect(g.p.hp).toBe(100 - ANOMALY.damage);
  expect(g.p.torch).toBe(false); // eaten
});
test('hikui is lured by a lamp, eats it for good and grows', () => {
  const s = quiet(1, 'hikui');
  const { g } = s;
  g.lit = { class1: true };
  put(g.p, 10, 0, 9.6);
  g.p.torch = false;
  letIn(g, 27, 0, 10.7);
  run(g, 16);
  expect(g.lit.class1).toBe(false);
  expect(g.anomaly.charge).toBeGreaterThan(0);
  expect(heard(s, 'eaten')).toHaveLength(1);
  expect(g.props.find(p => p.kind === 'switch' && p.room === 'class1')?.done).toBe(true);
});
test('rounds do not end it: they slow it and make it reel', () => {
  const s = quiet(1, 'yobigoe');
  put(s.g.p, 6, 0, 10.7);
  letIn(s.g, 20, 0, 10.7);
  run(s.g, 2, { yaw: EAST, aim: true, fire: true, pitch: -0.02 });
  expect(heard(s, 'anomaly').some(e => e.what === 'reel')).toBe(true);
  expect(s.g.anomaly.state).not.toBe('gone');
});
test('it gives signs at first, visits when the taint grows, and stays when it is high', () => {
  const s = quiet(2, 'yobigoe');
  mindOf(s.g).anomaly.waitT = 1;
  put(s.g.p, 9.5, 0, 7);
  run(s.g, 6, { crouch: true });
  expect(heard(s, 'anomaly').map(e => e.what)).toEqual(['sign']);
  s.g.taint = 40;
  mindOf(s.g).anomaly.waitT = 0;
  run(s.g, ANOMALY.staySec + 2, { crouch: true });
  expect(heard(s, 'anomaly').map(e => e.what)).toContain('gone');
  s.g.taint = 80;
  mindOf(s.g).anomaly.waitT = 0;
  s.events.length = 0;
  run(s.g, ANOMALY.staySec + 10, { crouch: true });
  expect(heard(s, 'anomaly').map(e => e.what)).not.toContain('gone');
});
