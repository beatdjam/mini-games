import { expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
// loads the language files and starts the page, as the real page does
import '../../src/main.ts';

const select = (selector: string): HTMLSelectElement => el<HTMLSelectElement>(selector);

test('the page opens, builds a preset, plays one battle at once and runs a hundred', async () => {
  expect(el('#glApp').getBoundingClientRect().width).toBeGreaterThan(0);
  expect(el('[data-i18n="app.title"]').textContent).toBe(t('app.title'));

  // load the flying preset: the archer answers a flying enemy first, the mage a tough one
  select('#glPreset').value = 'flying';
  el<HTMLButtonElement>('#glLoadPreset').click();
  expect(select('#glParty [data-member="2"][data-slot="0"][data-role="when"]').value).toBe('flyingExists');
  expect(select('#glParty [data-member="2"][data-slot="0"][data-role="then"]').value).toBe('attackFlying');
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="when"]').value).toBe('toughExists');

  // play at 4x: the field shows four allies and the enemies before the first action
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="ally"]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]').length).toBeGreaterThan(0);

  // a hit floats its number over the target, and the rule row that held lights up
  await expect.poll(() => document.querySelectorAll('.float-num').length, { timeout: 15000 }).toBeGreaterThan(0);
  await expect
    .poll(() => document.querySelectorAll('#glParty .rule.flash').length, { timeout: 15000 })
    .toBeGreaterThan(0);

  // one battle with the result at once
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  expect(el('#glSeed').textContent).not.toBe('-');
  expect(el('#glResult').hidden).toBe(false);
  const result = el('#glResult').textContent ?? '';
  expect([t('outcome.win'), t('outcome.lose'), t('outcome.draw')].some(outcome => result.includes(outcome))).toBe(true);

  // a hundred runs give a win rate and an average
  el<HTMLButtonElement>('#glBatch').click();
  expect(el('#glBatchResult').hidden).toBe(false);
  const batch = el('#glBatchResult').textContent ?? '';
  expect(batch).toContain(t('batch.winRateLabel'));
  expect(batch).toContain(t('batch.avgHpLabel'));
  expect(batch).toContain('%');
});
