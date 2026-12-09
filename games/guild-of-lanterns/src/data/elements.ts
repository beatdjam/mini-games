// The attributes and what each one beats. Everything here is provisional (仮).
import type { Element } from './types.ts';

// The party's five; dark belongs to the enemy and no ally skill carries it.
export const ALLY_ELEMENTS: readonly Element[] = ['fire', 'water', 'wind', 'earth', 'light'];

export const ELEMENTS: readonly Element[] = [...ALLY_ELEMENTS, 'dark'];

// One attribute beats the next: fire > wind > earth > water > fire, and light > dark.
export const ELEMENT_BEATS: Record<Element, Element | null> = {
  fire: 'wind',
  wind: 'earth',
  earth: 'water',
  water: 'fire',
  light: 'dark',
  dark: null,
};
