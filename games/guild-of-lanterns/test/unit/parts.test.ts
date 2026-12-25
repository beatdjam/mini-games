import { expect, test } from 'vitest';
import { setSfxMaster, sfxMaster } from '../../../../engine/src/audio/audioCore.ts';
import { COMMON_ACTIONS } from '../../src/data/gambits.ts';
import { barWidth } from '../../src/ui/parts/bars.ts';
import { loadPageState, pageData } from '../../src/ui/app/state.ts';
import { skillActions } from '../../src/ui/parts/chips.ts';
import { elementChartModel } from '../../src/ui/parts/elementChart.ts';
import { applySoundSettings, soundValueText } from '../../src/ui/parts/soundSettings.ts';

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

test('the mute and the effects volume reach a sound that has already started', () => {
  loadPageState();
  const { settings } = pageData();
  const kept = { ...settings };
  // the bus the effects go through, as it is once the first tap has started the audio
  setSfxMaster({ gain: { value: 1 } } as GainNode);
  const level = (): number => {
    applySoundSettings();
    return sfxMaster!.gain.value;
  };
  try {
    Object.assign(settings, { sfx: 1, muted: false });
    const full = level();
    expect(full).toBeGreaterThan(0);
    settings.sfx = 0.5;
    expect(level()).toBeCloseTo(full / 2);
    settings.muted = true;
    expect(level()).toBe(0);
    settings.muted = false;
    expect(level()).toBeCloseTo(full / 2);
  } finally {
    Object.assign(settings, kept);
    setSfxMaster(null);
  }
});
