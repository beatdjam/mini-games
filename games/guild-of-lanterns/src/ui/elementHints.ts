// The small marks and notes a card shows about attributes. The matchups themselves live in logic/elements.ts.
import { t } from '@engine/core/index.ts';
import { ELEMENT_VIEW } from '../data/view.ts';
import type { Element } from '../data/types.ts';
import { elementMatchups } from '../logic/elements.ts';

export function elementColor(element: Element): string {
  return ELEMENT_VIEW.colors[element];
}

export function elementNames(elements: readonly Element[]): string {
  return elements.map(element => t(`element.${element}`)).join(t('list.sep'));
}

// A colored chip with the attribute's name.
export function elementChip(element: Element, className: string): HTMLElement {
  const chip = document.createElement('span');
  chip.className = `${className} ${element}`;
  chip.textContent = t(`element.${element}`);
  chip.style.color = elementColor(element);
  return chip;
}

// The opponent's weak attributes and the ones it shrugs off. An enemy with no attribute shows neither.
export function weaknessNotes(defender: Element | null): HTMLElement[] {
  if (!defender) return [];
  const match = elementMatchups(defender);
  const notes: HTMLElement[] = [];
  if (match.strong.length) notes.push(note('weak-to', t('enemy.weakTo', { elements: elementNames(match.strong) })));
  if (match.weak.length) notes.push(note('resists', t('enemy.resists', { elements: elementNames(match.weak) })));
  return notes;
}

function note(kind: 'weak-to' | 'resists', text: string): HTMLElement {
  const node = document.createElement('span');
  node.className = `element-note ${kind}`;
  node.textContent = text;
  return node;
}
