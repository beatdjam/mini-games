// The heart of the game: opening and shutting the shield with the enemy's volleys has to beat either one alone.
import { expect, test } from 'vitest';
import type { Mission } from '../../src/logic/types.ts';
import { runSortie, type RunOptions } from '../bots/run.ts';

const SEEDS = [11, 12, 13, 14, 15, 16];
const TIMEOUT = 60_000; // whole sorties, many times over
function play(mission: Mission, shield?: RunOptions['shield']): { won: number; deaths: number } {
  const runs = SEEDS.map(seed => runSortie({ mission, seed, shield, maxSec: 480 }));
  return {
    won: runs.filter(r => r.won).length,
    deaths: runs.reduce((a, r) => a + r.g.deaths, 0) / runs.length,
  };
}
for (const mission of ['beach', 'church'] as const)
  test(
    `${mission}: opening and shutting the shield wins, with the fewest defeats`,
    () => {
      const both = play(mission);
      const always = play(mission, 'always');
      const never = play(mission, 'never');
      expect(both.won).toBe(SEEDS.length);
      expect(both.deaths).toBeLessThan(always.deaths);
      expect(both.deaths).toBeLessThan(never.deaths);
      if (mission === 'church') expect(never.won).toBe(0); // rifles cannot stop the rams
    },
    TIMEOUT,
  );
test(
  'a slow player gets through both missions',
  () => {
    for (const mission of ['beach', 'church'] as const)
      for (const seed of SEEDS) expect(runSortie({ mission, seed, skill: 0.3, maxSec: 480 }).won).toBe(true);
  },
  TIMEOUT,
);
