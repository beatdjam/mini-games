// Reading the attribute of a skill and how two attributes meet. The table is in data/elements.ts.
import { ELEMENT_BEATS } from '../data/elements.ts';
import { ELEMENT_TUNE } from '../data/tune.ts';
import type { ActionKind } from '../data/gambits.ts';
import type { Element } from '../data/types.ts';

const ACTION_ELEMENT: Partial<Record<ActionKind, Element>> = {
  fireAttack: 'fire',
  waterAttack: 'water',
  windAttack: 'wind',
  earthAttack: 'earth',
  lightAttack: 'light',
};

// The event actions include a few that are not skills (heal, enemyAttack); they have no attribute.
export function elementOfAction(action: string): Element | null {
  return ACTION_ELEMENT[action as ActionKind] ?? null;
}

export function elementBeats(attacker: Element, defender: Element | null): boolean {
  return defender !== null && ELEMENT_BEATS[attacker] === defender;
}

export function elementMultiplier(attacker: Element | null, defender: Element | null): number {
  if (!attacker || !defender) return 1;
  if (ELEMENT_BEATS[attacker] === defender) return ELEMENT_TUNE.strongMul;
  if (ELEMENT_BEATS[defender] === attacker) return ELEMENT_TUNE.weakMul;
  return 1;
}
