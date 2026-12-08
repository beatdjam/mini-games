import { expect, test } from 'vitest';
import { GAMBITS } from '../../src/data/gambits.ts';
import { runBattle } from '../../src/logic/battle.ts';

test('the same seed and settings give the same battle', () => {
  const options = { encounter: 'mixed', seed: 123, level: 1, gambits: GAMBITS.smart } as const;
  const first = runBattle(options);
  const second = runBattle(options);
  expect(second).toEqual(first);
});

test('another seed gives the battle its own draws', () => {
  const first = runBattle({ encounter: 'sky', seed: 1, level: 1, gambits: GAMBITS.smart });
  const second = runBattle({ encounter: 'sky', seed: 2, level: 1, gambits: GAMBITS.smart });
  expect(second).not.toEqual(first);
});
