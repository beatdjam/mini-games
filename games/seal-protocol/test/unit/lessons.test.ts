// The lessons, where to go next, and that a lost player loses nothing by the time
import { expect, test } from 'vitest';
import { PLACES } from '../../src/data/ids.ts';
import { KUZE } from '../../src/data/school/kuze.ts';
import { SEAL, SEAL_LESSON, TAINT } from '../../src/data/tune.ts';
import { choose, leads, newDive, sealStep } from '../../src/logic/dive.ts';
import { firstRoom } from '../../src/logic/layout.ts';
import { placeVec } from '../../src/logic/notebook.ts';
import { setAltar } from '../../src/logic/seal.ts';
import { finishProp } from '../../src/logic/use.ts';
import { heard, letIn, put, quiet, run } from '../bots/kit.ts';
import { SMALL } from '../bots/smallSchool.ts';

const SEEDS = Array.from({ length: 30 }, (_, i) => i);

test('the first lesson leaves the kind and the binding to find, the second the relic too', () => {
  for (const seed of SEEDS) {
    const one = newDive(seed, KUZE, () => {}, 1);
    expect(one.truth.kind).toBe('mikaeri');
    expect(KUZE.places[one.truth.place].level).toBe(0);
    expect(one.relics).toEqual([one.truth.calm]);
    expect(one.chosen).toEqual({ kind: null, bind: null, calm: one.truth.calm, place: one.truth.place });
    expect(one.props.some(p => p.kind === 'paper' || p.kind === 'relic')).toBe(false);
    const two = newDive(seed, KUZE, () => {}, 2);
    expect(two.truth.kind).not.toBe('mikaeri');
    expect(two.left.place).toEqual([two.truth.place]);
    expect(two.left.calm).toHaveLength(4);
    expect(newDive(seed, KUZE, () => {}).left.place).toHaveLength(PLACES.length);
  }
});
test('the first clue is in the office, and `leads` begins there', () => {
  expect(firstRoom(KUZE)).toBe('office');
  for (const lesson of [1, 2, 3] as const)
    for (const seed of SEEDS) {
      const g = newDive(seed, KUZE, () => {}, lesson);
      expect(g.props.some(p => p.kind === 'trace' && p.room === 'office')).toBe(true);
      expect(leads(g)[0]).toEqual({ slot: 'kind', room: 'office' });
    }
});
// goes to each room that is named, and takes what clue lies there
test('following `leads` alone settles everything', () => {
  for (const seed of SEEDS) {
    const g = newDive(seed, SMALL, () => {}, 2);
    for (let i = 0; i < 20 && leads(g).length; i++) {
      const [lead] = leads(g);
      const kind = { kind: 'trace', bind: 'pool', calm: 'paper', place: 'none' }[lead.slot];
      const relic = g.left.calm.length === 1 && lead.slot === 'calm';
      const prop = g.props.find(p => !p.done && p.room === lead.room && p.kind === (relic ? 'relic' : kind));
      if (!prop) throw new Error(`nothing for ${lead.slot} in ${lead.room}`);
      if (prop.kind === 'pool') g.left.bind = [g.truth.bind];
      else finishProp(g, prop);
    }
    expect(leads(g)).toEqual([]);
    expect(g.left.kind).toEqual([g.truth.kind]);
    expect(g.relics).toContain(g.truth.calm);
  }
});
test('waiting costs next to nothing, before the altar and at it', () => {
  const { g } = quiet(3);
  run(g, 300);
  expect(g.taint).toBeLessThan(5);
  const at = newDive(5, SMALL, () => {}, 1);
  choose(at, 'kind', 'mikaeri');
  choose(at, 'bind', 'salt');
  Object.assign(at.p, placeVec(at, at.truth.place));
  setAltar(at, at.truth.place);
  run(at, 120);
  expect(at.taint).toBeLessThan(TAINT.altar + 3);
});
test('`sealStep` names the one thing to do next, and a hit tells why it did not bind', () => {
  const s = quiet(6, 'mikaeri');
  const { g } = s;
  g.truth.place = 'shrine';
  g.chosen = { ...g.truth };
  g.relics = [g.truth.calm];
  Object.assign(g.p, placeVec(g, 'shrine'), { yaw: 0 });
  expect(sealStep(g)).toBeNull();
  setAltar(g, 'shrine');
  const last = (): string | undefined => heard(s, 'shot').pop()?.why;
  const shoot = (): void => run(g, 0.05, { fire: true, yaw: 0, pitch: 0, aim: true });
  const wait = (): void => run(g, 0.3, { yaw: 0, aim: true });
  expect(sealStep(g)).toBe('ammo');
  letIn(g, g.p.x, 0, g.p.z - 4);
  wait();
  shoot();
  expect(last()).toBe('ammo');
  run(g, 2, { ammo: g.truth.bind, yaw: 0 });
  expect(sealStep(g)).toBe('bind');
  shoot();
  expect(last()).toBe('closed');
  put(g.anomaly, g.p.x, 0, g.p.z - SEAL.field - 1);
  expect(sealStep(g)).toBe('lure');
  wait();
  shoot();
  expect(last()).toBe('far');
  put(g.anomaly, g.p.x, 0, g.p.z - 3);
  g.anomaly.state = 'bound';
  g.anomaly.bind = 100;
  expect(sealStep(g)).toBe('chant');
  g.p.yaw = Math.PI;
  expect(sealStep(g)).toBe('face');
  g.p.x -= 4;
  expect(sealStep(g)).toBe('near');
});
test('the first lesson gives more time at the altar', () => {
  expect(100 / SEAL_LESSON[1].hold).toBeCloseTo(12, 0);
  expect(SEAL_LESSON[1].chantSec).toBe(8);
  expect(SEAL_LESSON[1].perHit).toBeGreaterThan(SEAL_LESSON[3].perHit);
});
