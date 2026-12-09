import { expect, test } from 'vitest';
import { ELEMENT_TUNE } from '../../src/data/tune.ts';
import { elementCycle, elementMatchups, elementMultiplier, elementOfAction } from '../../src/logic/elements.ts';

test('one attribute beats the next and is weak to the one before it', () => {
  expect(elementMultiplier('fire', 'wind')).toBe(ELEMENT_TUNE.strongMul);
  expect(elementMultiplier('wind', 'earth')).toBe(ELEMENT_TUNE.strongMul);
  expect(elementMultiplier('earth', 'water')).toBe(ELEMENT_TUNE.strongMul);
  expect(elementMultiplier('water', 'fire')).toBe(ELEMENT_TUNE.strongMul);
  expect(elementMultiplier('light', 'dark')).toBe(ELEMENT_TUNE.strongMul);
  expect(elementMultiplier('fire', 'water')).toBe(ELEMENT_TUNE.weakMul);
  expect(elementMultiplier('wind', 'fire')).toBe(ELEMENT_TUNE.weakMul);
});

test('an enemy attribute names the attributes that beat it and the ones it beats', () => {
  expect(elementMatchups('wind')).toEqual({ strong: ['fire'], weak: ['earth'] });
  expect(elementMatchups('earth')).toEqual({ strong: ['wind'], weak: ['water'] });
  expect(elementMatchups('fire')).toEqual({ strong: ['water'], weak: ['wind'] });
  expect(elementMatchups('water')).toEqual({ strong: ['earth'], weak: ['fire'] });
  expect(elementMatchups('light')).toEqual({ strong: [], weak: ['dark'] });
  expect(elementMatchups('dark')).toEqual({ strong: ['light'], weak: [] });
  expect(elementMatchups(null)).toEqual({ strong: [], weak: [] });
});

test('the chart reads its cycle from the table', () => {
  expect(elementCycle()).toEqual(['fire', 'wind', 'earth', 'water']);
});

test('an unrelated or missing attribute has no effect', () => {
  expect(elementMultiplier('fire', 'earth')).toBe(1);
  expect(elementMultiplier('fire', null)).toBe(1);
  expect(elementMultiplier(null, 'wind')).toBe(1);
});

test('only the mage skills carry an attribute', () => {
  expect(elementOfAction('fireAttack')).toBe('fire');
  expect(elementOfAction('waterAttack')).toBe('water');
  expect(elementOfAction('windAttack')).toBe('wind');
  expect(elementOfAction('earthAttack')).toBe('earth');
  expect(elementOfAction('lightAttack')).toBe('light');
  expect(elementOfAction('attackNearest')).toBe(null);
  expect(elementOfAction('heavyBlow')).toBe(null);
});
