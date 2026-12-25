// The clues and the notebook: what is laid out always settles every slot, and never crosses the truth off
import { expect, test } from 'vitest';
import { PLACES, SEALS } from '../../src/data/ids.ts';
import { POOL } from '../../src/data/tune.ts';
import { above } from '../../src/logic/geom.ts';
import { sendRound } from '../../src/logic/gun.ts';
import { choose, hearBell, placeVec, SLOTS } from '../../src/logic/notebook.ts';
import { finishProp } from '../../src/logic/use.ts';
import type { Game } from '../../src/logic/types.ts';
import { heard, quiet } from '../bots/kit.ts';

const DOWN = { x: 0, y: -1, z: 0 };
function testPools(g: Game): void {
  for (const pool of g.props.filter(p => p.kind === 'pool'))
    for (const ammo of SEALS)
      for (let i = 0; i < POOL.rounds && !pool.done; i++) sendRound(g, above(pool, 1), DOWN, ammo);
}
const kinds = (g: Game, kind: string): Game['props'] => g.props.filter(p => p.kind === kind);

test('whatever the seed, the clues that were laid out settle all four slots on the truth', () => {
  for (let seed = 0; seed < 150; seed++) {
    const { g, events } = quiet(seed);
    // this seed's own anomaly: the traces carry its mark
    for (const p of [...kinds(g, 'trace'), ...kinds(g, 'paper'), ...kinds(g, 'relic')]) finishProp(g, p);
    testPools(g);
    for (const p of PLACES) if (g.left.place.length > 1) hearBell(g, placeVec(g, p));
    for (const slot of SLOTS) expect(g.left[slot]).toEqual([g.truth[slot]]);
    expect(g.chosen).toEqual(g.truth);
    expect(g.relics).toContain(g.truth.calm);
    expect(events.filter(e => e.type === 'solved')).toHaveLength(4);
  }
});
test('there are spares: any two traces, any one pool and each wrong relic once are enough', () => {
  for (let seed = 0; seed < 50; seed++) {
    const { g } = quiet(seed);
    expect(kinds(g, 'trace').length).toBeGreaterThan(2);
    expect(kinds(g, 'pool').length).toBeGreaterThan(1);
    expect(new Set(kinds(g, 'paper').map(p => p.what)).size).toBe(3);
    expect(new Set(kinds(g, 'relic').map(p => p.what)).size).toBe(4);
    expect(kinds(g, 'paper').map(p => p.what)).not.toContain(g.truth.calm);
  }
});
test('a trace crosses off one kind and a second settles it', () => {
  const s = quiet(3);
  const [a, b, c] = kinds(s.g, 'trace');
  finishProp(s.g, a);
  expect(s.g.left.kind).toHaveLength(2);
  finishProp(s.g, b);
  expect(s.g.left.kind).toEqual([s.g.truth.kind]);
  finishProp(s.g, c);
  expect(heard(s, 'found').map(e => e.clue !== null)).toEqual([true, true, false]);
});
test('a pool takes a few rounds of a kind to tell, and only the right one washes it away', () => {
  const { g } = quiet(4);
  const pool = kinds(g, 'pool')[0];
  const wrong = SEALS.filter(k => k !== g.truth.bind);
  for (let i = 0; i < 9; i++) sendRound(g, above(pool, 1), DOWN, 'ball');
  for (let i = 0; i < POOL.rounds - 1; i++) sendRound(g, above(pool, 1), DOWN, wrong[0]);
  expect(g.left.bind).toHaveLength(3);
  sendRound(g, above(pool, 1), DOWN, wrong[0]);
  expect(g.left.bind).toHaveLength(2);
  expect(pool.done).toBe(false);
  for (let i = 0; i < POOL.rounds; i++) sendRound(g, above(pool, 1), DOWN, g.truth.bind);
  expect(pool.done).toBe(true);
  expect(g.chosen.bind).toBe(g.truth.bind);
});
test('the bell tells nothing new twice at one spot, and settles the place it is rung at', () => {
  for (let seed = 0; seed < 30; seed++) {
    const { g } = quiet(seed);
    const at = placeVec(g, g.left.place.find(p => p !== g.truth.place) ?? 'stage');
    expect(hearBell(g, at)?.slot).toBe('place');
    expect(g.left.place).toHaveLength(3);
    expect(hearBell(g, at)).toBeNull();
    hearBell(g, placeVec(g, g.truth.place));
    expect(g.left.place).toEqual([g.truth.place]);
  }
});
test('the player may pick anything, and clear it again', () => {
  const { g } = quiet(5);
  choose(g, 'calm', 'watch');
  expect(g.chosen.calm).toBe('watch');
  choose(g, 'calm', null);
  expect(g.chosen.calm).toBeNull();
});
