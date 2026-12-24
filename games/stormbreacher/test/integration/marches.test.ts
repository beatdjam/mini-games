// The four marches after the church can be won, whoever plays: no part of them may wait for something that cannot come.
import { expect, test } from 'vitest';
import { MARCH_IDS } from '../../src/data/routes.ts';
import { runSortie } from '../bots/run.ts';

const SEEDS = [1, 2, 3];
const ENOUGH_SEC = 420;

for (const mission of MARCH_IDS)
  test(`${mission}: a slow player and a good one both get through`, () => {
    for (const seed of SEEDS)
      for (const skill of [0.3, 0.8]) {
        const { g, won } = runSortie({ mission, seed, skill, maxSec: ENOUGH_SEC });
        expect(won, `seed ${seed}, skill ${skill}, stopped in part ${g.march?.part}`).toBe(true);
        expect(g.men.some(m => !m.dead)).toBe(true);
      }
  }, 60000);
test('the convoy is across when the crossing ends', () => {
  const { g } = runSortie({ mission: 'bridge', seed: 1, maxSec: ENOUGH_SEC });
  const across = g.march?.trucks.filter(t => !t.dead) ?? [];
  expect(across.length).toBeGreaterThan(0);
  expect(g.phase).toBe('won');
});
