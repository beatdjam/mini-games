import { expect, test } from 'vitest';
import { emptyTally, tallyInto } from '../../src/logic/tally.ts';
import type { BattleEvent } from '../../src/logic/battle.ts';

function hold(actorId: string, rule: number | null, withTarget = true): BattleEvent {
  return {
    actorId,
    action: 'attack',
    rule,
    targets: withTarget ? [{ id: 'grunt-0', damage: 1, heal: 0, effect: 'normal', crit: false }] : [],
  };
}

test('the tally counts each held rule for its member and calls a targetless rule a miss', () => {
  const tally = emptyTally([2, 3]);
  tallyInto(tally, [
    hold('swordsman-0', 1),
    hold('swordsman-0', 1),
    hold('swordsman-0', 0, false),
    hold('archer-1', 0),
    // The fallback has no rule number, and an enemy's action has no member row.
    hold('swordsman-0', null),
    hold('grunt-0', null),
    // A rule past the member's list is not counted.
    hold('archer-1', 9),
  ]);
  expect(tally.hits[0]).toEqual([0, 2]);
  expect(tally.misses[0]).toEqual([1, 0]);
  expect(tally.hits[1]).toEqual([1, 0, 0]);
  expect(tally.misses[1]).toEqual([0, 0, 0]);
});
