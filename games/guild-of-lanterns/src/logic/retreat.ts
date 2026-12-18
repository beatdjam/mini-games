// Reading the party's retreat rows between floors. The condition table lives here, so the dive loop only asks whether
// a row holds.
import type { RetreatCondition, RetreatRule } from '../data/gambits.ts';
import type { OmenKind } from '../data/types.ts';

// One ally's HP for a condition that looks at a single ally. A downed ally stays in the list with alive false.
export interface RetreatMemberHp {
  hp: number;
  maxHp: number;
  alive: boolean;
}

// What a retreat condition may look at. The dive fills it after a floor is cleared and before the next one starts.
export interface RetreatView {
  nextFloor: number; // 1-based number of the floor the party would enter; the floor just cleared is one less
  allyHp: number; // the party's total HP, with a downed ally counted as 0
  allyMaxHp: number;
  allyFell: boolean; // at least one ally is down
  mageMp: number; // the mage's total MP (0 when the mage is down)
  mageMaxMp: number;
  members: readonly RetreatMemberHp[]; // each ally's own HP
  carry: number; // the carried load: money + materials × DIVE_TUNE.carryMaterialWeight
  carryCapacity: number;
  nextOmen: OmenKind | null; // the omen of the floor about to be entered; null when there is none
}

// The first row that holds, read from the top. A row that holds early wins, and no row holding returns null.
export function retreatRowHolds(rules: readonly RetreatRule[], view: RetreatView): number | null {
  for (let i = 0; i < rules.length; i++) {
    if (retreatHolds(rules[i]!.when, view)) return i;
  }
  return null;
}

export function retreatHolds(condition: RetreatCondition, view: RetreatView): boolean {
  switch (condition.kind) {
    case 'never':
      return false;
    case 'reachedFloor':
      // The floor just cleared is nextFloor - 1, so the row holds once the party has cleared floor n.
      return view.nextFloor > condition.floor;
    case 'allyFell':
      return view.allyFell;
    case 'allyHpBelow':
      return view.allyMaxHp > 0 && view.allyHp <= (view.allyMaxHp * condition.pct) / 100;
    case 'anyAllyHpBelow':
      return view.members.some(
        member => member.alive && member.maxHp > 0 && member.hp <= (member.maxHp * condition.pct) / 100,
      );
    case 'mageMpBelow':
      return view.mageMaxMp > 0 && view.mageMp <= (view.mageMaxMp * condition.pct) / 100;
    case 'carryAtLeast':
      return view.carryCapacity > 0 && view.carry * 100 >= view.carryCapacity * condition.pct;
    case 'nextFloorOmen':
      return view.nextOmen === condition.omen;
  }
}

// A copy of a retreat row, so a saved party and the dive it starts never share one.
export function cloneRetreat(rule: RetreatRule): RetreatRule {
  switch (rule.when.kind) {
    case 'reachedFloor':
      return { when: { kind: rule.when.kind, floor: rule.when.floor } };
    case 'allyHpBelow':
    case 'anyAllyHpBelow':
    case 'mageMpBelow':
    case 'carryAtLeast':
      return { when: { kind: rule.when.kind, pct: rule.when.pct } };
    case 'nextFloorOmen':
      return { when: { kind: rule.when.kind, omen: rule.when.omen } };
    default:
      return { when: { kind: rule.when.kind } };
  }
}
