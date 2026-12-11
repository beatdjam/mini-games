// How often each rule held in one battle. The page counts the battle's events into this shape and shows it on the
// builder's rows and the member cards; a batch shows the average instead.
import type { BattleEvent } from './battle.ts';

export interface BattleTally {
  hits: number[][];
  misses: number[][];
}

// A tally with a cell for every rule on every member's list.
export function emptyTally(rowLengths: readonly number[]): BattleTally {
  return {
    hits: rowLengths.map(length => new Array<number>(length).fill(0)),
    misses: rowLengths.map(length => new Array<number>(length).fill(0)),
  };
}

// One rule held: count it for the acting member. An event with no rule (the fallback, or an enemy action) is left out;
// a rule that fired with no target is a miss, not a hit.
export function tallyInto(tally: BattleTally, events: readonly BattleEvent[]): void {
  for (const event of events) {
    if (event.rule === null) continue;
    const memberIndex = Number(event.actorId.split('-').pop());
    const row = tally.hits[memberIndex];
    if (!row || event.rule >= row.length) continue;
    if (event.targets.length === 0) tally.misses[memberIndex][event.rule]++;
    else row[event.rule]++;
  }
}
