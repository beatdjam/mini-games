// The one rule that each anomaly goes by, and that keeping to it is safe
import { expect, test } from 'vitest';
import { KINDS } from '../../src/data/ids.ts';
import { KUZE } from '../../src/data/school/kuze.ts';
import { ANOMALY, GRACE, MIKAERI, SEAL, SHOW } from '../../src/data/tune.ts';
import { flat, vec } from '../../src/logic/geom.ts';
import { mindOf } from '../../src/logic/mind.ts';
import { watched } from '../../src/logic/watch.ts';
import { altarUse } from '../../src/logic/dive.ts';
import { addClue, placeVec } from '../../src/logic/notebook.ts';
import { moveBody } from '../../src/logic/space.ts';
import { heard, letIn, put, quiet, run } from '../bots/kit.ts';
import type { Scene } from '../bots/kit.ts';

const EAST = -Math.PI / 2;
const WEST = Math.PI / 2;

test('mikaeri stands still while it is looked at, and comes when it is not', () => {
  const { g } = quiet(1, 'mikaeri');
  put(g.p, 6, 0, 10.7);
  letIn(g, 18, 0, 10.7);
  g.p.yaw = EAST;
  run(g, MIKAERI.stareSec - 0.2);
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
test('nothing is heard of it before the first clue; then signs, then visits once the player has got on', () => {
  const s = quiet(2, 'yobigoe');
  const { g } = s;
  const m = mindOf(g).anomaly;
  m.waitT = 1;
  put(g.p, 9.5, 0, 7);
  run(g, 60, { crouch: true });
  expect(heard(s, 'anomaly')).toHaveLength(0);
  addClue(g, 'kind', 'yobigoe', null);
  m.show = 'done';
  m.waitT = 0;
  g.taint = 40;
  run(g, 1, { crouch: true });
  expect(words(s)).toEqual(['sign']);
  // time alone does not bring it, nor do clues alone
  g.t = GRACE.sec + 1;
  run(g, 40, { crouch: true });
  expect(words(s)).not.toContain('appear');
  addClue(g, 'kind', 'yobigoe', null);
  g.t = 60;
  run(g, 40, { crouch: true });
  expect(words(s)).not.toContain('appear');
  g.t = GRACE.sec + 1;
  run(g, 25 + ANOMALY.staySec, { crouch: true });
  expect(words(s)).toEqual(expect.arrayContaining(['appear', 'gone']));
  g.taint = 80;
  m.waitT = 0;
  s.events.length = 0;
  run(g, ANOMALY.staySec + 10, { crouch: true });
  expect(words(s)).not.toContain('gone');
});
test('it never comes near before it was seen from afar, not even at the altar', () => {
  const s = withAltar('mikaeri');
  mindOf(s.g).anomaly.waitT = 0;
  run(s.g, 12);
  expect(mindOf(s.g).anomaly.show).not.toBe('done');
  expect(s.g.p.hp).toBe(100);
});

// an altar at the shrine, with the player a step from it
function withAltar(kind: 'mikaeri' | 'yobigoe' | 'hikui'): Scene {
  const s = quiet(1, kind);
  const { g } = s;
  g.lit = {};
  g.altar = { ...placeVec(g, 'shrine'), place: 'shrine', chant: 0, candles: false };
  g.stage = 'seal';
  put(g.p, g.altar.x, 0, g.altar.z + 1.5);
  return s;
}
const words = (s: Scene): string[] => heard(s, 'anomaly').map(e => e.what);

test('mikaeri is open for a moment when it was let come and then caught', () => {
  const s = quiet(1, 'mikaeri');
  put(s.g.p, 6, 0, 10.7);
  letIn(s.g, 12, 0, 10.7);
  s.g.p.yaw = EAST;
  run(s.g, 2);
  expect(words(s)).not.toContain('open'); // looking alone does not do it
  s.g.p.yaw = WEST;
  run(s.g, 0.9);
  s.g.p.yaw = EAST;
  run(s.g, 0.1);
  expect(s.g.anomaly.open).toBe(1);
  run(s.g, MIKAERI.openSec);
  expect(s.g.anomaly.open).toBe(0);
  expect(words(s)).toEqual(expect.arrayContaining(['open', 'shut']));
});
test('yobigoe is open while it listens where nobody is, and stays to listen through other sounds', () => {
  const s = withAltar('yobigoe');
  const { g } = s;
  letIn(g, g.p.x - 9, 0, g.p.z);
  run(g, 1 / 60, { bell: true });
  put(g.p, g.p.x, 0, g.p.z - 4);
  run(g, 3);
  expect(g.anomaly.open).toBe(1);
  const at = vec(g.anomaly);
  run(g, 0.8, { fire: true, pitch: 1.2 });
  expect(flat(at, g.anomaly)).toBeLessThan(0.1);
  expect(g.p.hp).toBe(100);
  run(g, 1.5);
  expect(words(s)).toContain('shut');
});
test('yobigoe is not open to who stands where the sound was', () => {
  const s = withAltar('yobigoe');
  letIn(s.g, s.g.p.x - 9, 0, s.g.p.z);
  run(s.g, 4, { bell: true });
  expect(s.g.p.hp).toBe(100 - ANOMALY.damage);
  expect(words(s)).not.toContain('open');
});
test("hikui is open while it eats the altar's candles, which can be lit again", () => {
  const s = withAltar('hikui');
  const { g } = s;
  g.p.torch = false;
  run(g, 1, { use: true });
  expect(g.altar?.candles).toBe(true);
  put(g.p, g.p.x, 0, g.p.z + 1.5);
  letIn(g, g.p.x - 9, 0, g.p.z - 3);
  run(g, 3.2);
  expect(g.anomaly.open).toBe(1);
  run(g, 3);
  expect(g).toMatchObject({ anomaly: { open: 0, charge: 0.25 }, altar: { candles: false }, p: { hp: 100 } });
  expect(altarUse(g)).toBe('candles');
});
test('its first sight comes soon after the first clue, from afar, and it goes before it can touch', () => {
  for (const kind of KINDS) {
    const s = quiet(4, kind);
    const { g } = s;
    put(g.p, 3, 0, 10.7);
    addClue(g, 'kind', kind, null);
    let first = 0;
    let nearest = Infinity;
    // walks up and down the corridor, right into it
    run(g, 90, {}, () => {
      g.p.yaw = Math.floor(g.t / 10) % 2 ? WEST : EAST;
      moveBody(g.school, g.p, (g.p.yaw === EAST ? 2.6 : -2.6) / 60, 0, 0.3);
      if (!watched(g)) return;
      first ||= g.t;
      nearest = Math.min(nearest, flat(g.p, g.anomaly));
    });
    expect(first).toBeGreaterThan(SHOW.after - 1);
    expect(first).toBeLessThan(60);
    expect(nearest).toBeGreaterThan(SHOW.least - 0.2);
    expect(g.p.hp).toBe(100);
  }
});

test('a blow at the altar does not send it away: it backs off, keeps half the binding, and waits before the next', () => {
  for (const kind of KINDS) {
    const s = withAltar(kind);
    const { g } = s;
    const altar = placeVec(g, 'shrine');
    mindOf(g).anomaly.show = 'done';
    letIn(g, g.p.x, 0, g.p.z + 1);
    g.p.yaw = 0; // the back to it
    g.anomaly.state = 'strike';
    g.anomaly.stateT = 0;
    g.anomaly.bind = 60;
    run(g, ANOMALY.windSec + 0.05);
    expect(g.p.hp).toBe(100 - ANOMALY.damage);
    expect(g.anomaly.state).toBe('reel');
    // (a little of it slipped away during the wind-up)
    expect(g.anomaly.bind).toBeGreaterThan(60 * ANOMALY.blowKeeps - 1);
    const hit = g.t;
    let farthest = 0;
    // stands there with the torch on and makes noise: the most that draws it
    run(g, ANOMALY.blowRest - 0.3, { yaw: 0, fire: true, pitch: 1.2 }, () => {
      farthest = Math.max(farthest, flat(g.anomaly, altar));
    });
    expect(g.t - hit).toBeGreaterThan(7);
    expect(g.p.hp).toBe(100 - ANOMALY.damage);
    expect(farthest).toBeLessThan(SEAL.field + ANOMALY.dazeBack + 0.5);
    expect(words(s)).not.toContain('gone');
  }
});
test('without an altar a blow still sends it away', () => {
  const s = quiet(1, 'yobigoe');
  put(s.g.p, 9.5, 0, 7);
  letIn(s.g, 10.3, 0, 7);
  s.g.anomaly.state = 'strike';
  run(s.g, 1);
  expect(s.g.anomaly.state).toBe('gone');
});

test('whoever waits at an altar in a small room is not left alone for ever', () => {
  const s = quiet(1, 'yobigoe', KUZE);
  const { g } = s;
  g.stage = 'seal';
  g.altar = { ...placeVec(g, 'music'), place: 'music', chant: 0, candles: false };
  Object.assign(g.p, { x: g.altar.x, y: g.altar.y, z: g.altar.z + 1.7, yaw: 0 });
  mindOf(g).anomaly.waitT = 0;
  run(g, 150);
  expect(mindOf(g).anomaly.show).toBe('done');
  expect(words(s)).toContain('appear');
});
