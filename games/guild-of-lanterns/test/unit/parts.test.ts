import { expect, test } from 'vitest';
import { COMMON_ACTIONS } from '../../src/data/gambits.ts';
import { barWidth } from '../../src/ui/parts/bars.ts';
import { skillActions } from '../../src/ui/parts/chips.ts';
import { elementChartModel } from '../../src/ui/parts/elementChart.ts';
import { soundValueText } from '../../src/ui/parts/soundSettings.ts';

test('the element chart draws the cycle, then the edges outside it', () => {
  const { cycle, pairs } = elementChartModel();
  expect(cycle).toEqual(['fire', 'wind', 'earth', 'water']);
  expect(pairs).toEqual([{ from: 'light', to: 'dark' }]);
});

test('a member shows the skills beyond the four every class has', () => {
  expect(skillActions(COMMON_ACTIONS)).toEqual([]);
  expect(skillActions([...COMMON_ACTIONS, 'fireAttack', 'guard'])).toEqual(['fireAttack']);
});

test('a band fills by its value over its maximum and stays inside the bar', () => {
  expect(barWidth(5, 10)).toBe('50%');
  expect(barWidth(20, 10)).toBe('100%');
  expect(barWidth(-1, 10)).toBe('0%');
  expect(barWidth(null, 10)).toBe('100%');
  expect(barWidth(5, 0)).toBe('100%');
});

test('a volume reads with two decimals', () => {
  expect(soundValueText(0.5)).toBe('0.50');
  expect(soundValueText(1)).toBe('1.00');
});
