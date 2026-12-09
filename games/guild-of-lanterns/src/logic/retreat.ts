// Reading the party's retreat row between floors. The condition table lives here, so the dive loop only asks whether
// the row holds.
import type { RetreatCondition } from '../data/gambits.ts';

// What a retreat condition may look at. The dive fills it after a floor is cleared and before the next one starts.
export interface RetreatView {
  nextFloor: number; // 1-based number of the floor the party would enter
  allyHp: number; // the party's total HP, with a downed ally counted as 0
  allyMaxHp: number;
  allyFell: boolean; // at least one ally is down
  mageMp: number; // the mage's total MP (0 when the mage is down)
  mageMaxMp: number;
}

export function retreatHolds(condition: RetreatCondition, view: RetreatView): boolean {
  switch (condition.kind) {
    case 'never':
      return false;
    case 'reachedFloor':
      return view.nextFloor >= condition.floor;
    case 'allyFell':
      return view.allyFell;
    case 'allyHpBelow':
      return view.allyMaxHp > 0 && view.allyHp <= (view.allyMaxHp * condition.pct) / 100;
    case 'mageMpBelow':
      return view.mageMaxMp > 0 && view.mageMp <= (view.mageMaxMp * condition.pct) / 100;
  }
}
