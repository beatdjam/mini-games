// Reading the attribute of a skill and how two attributes meet. The table is in data/elements.ts.
import { ELEMENTS, ELEMENT_BEATS } from '../data/elements.ts';
import { ELEMENT_TUNE } from '../data/tune.ts';
import type { ActionKind } from '../data/gambits.ts';
import type { Element } from '../data/types.ts';

const ACTION_ELEMENT: Partial<Record<ActionKind, Element>> = {
  fireAttack: 'fire',
  waterAttack: 'water',
  windAttack: 'wind',
  earthAttack: 'earth',
  lightAttack: 'light',
  purify: 'light',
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

// The attributes that beat a defender and the ones it beats, both read from ELEMENT_BEATS.
export interface ElementMatchup {
  strong: Element[]; // attacker attributes the defender is weak to
  weak: Element[]; // attacker attributes the defender shrugs off
}

export function elementMatchups(defender: Element | null): ElementMatchup {
  const strong: Element[] = [];
  const weak: Element[] = [];
  if (!defender) return { strong, weak };
  for (const attacker of ELEMENTS) {
    if (ELEMENT_BEATS[attacker] === defender) strong.push(attacker);
    else if (ELEMENT_BEATS[defender] === attacker) weak.push(attacker);
  }
  return { strong, weak };
}

// The cycle the table forms, found by following ELEMENT_BEATS from its first attribute.
export function elementCycle(): Element[] {
  for (const start of ELEMENTS) {
    const path: Element[] = [start];
    let next = ELEMENT_BEATS[start];
    while (next && !path.includes(next)) {
      path.push(next);
      next = ELEMENT_BEATS[next];
    }
    if (next === start) return path;
  }
  return [];
}
