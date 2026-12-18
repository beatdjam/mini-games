import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { castingGuild } from '../fixtures.ts';
import { describeAction, describeCondition } from '../../src/ui/describe.ts';
import { ELEMENT_VIEW, PIXEL_FX_VIEW } from '../../src/data/view.ts';
import {
  bootPage,
  canvasHasColor,
  change,
  $build,
  $guild,
  openTrial,
  select,
  selectMember,
  setSeed,
} from './helpers.ts';

beforeAll(async () => {
  await bootPage(castingGuild());
});

test('the trial one battle and the dive still work', async () => {
  openTrial();
  expect($guild().hidden).toBe(true);
  expect($build().hidden).toBe(false);
  expect(select('#glDungeon').value).toBe('single');

  // the gale encounter shows the wind element on its enemies, and the elements preset offers the mage skills
  change('#glEncounter', 'gale');
  expect(el('#glBoard').querySelectorAll('.enemy-element.wind').length).toBeGreaterThan(0);
  expect(el('#glBoard .element-note.weak-to').textContent).toContain(t('element.fire'));
  select('#glPreset').value = 'elements';
  el<HTMLButtonElement>('#glLoadPreset').click();
  selectMember(3);
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="when"]').value).toBe('enemyWeakTo:fire');
  expect(document.querySelector('#glParty [data-member="3"][data-slot="0"][data-role="value"]')).toBeNull();
  expect(select('#glParty [data-member="3"][data-slot="0"][data-role="then"]').value).toBe('fireAttack');
  // The explanation of a row appears in the one line under the rules column when the row is picked.
  el('#glParty .rule[data-member="3"][data-slot="0"]').click();
  const help = el('#glRuleHelp');
  expect(help.hidden).toBe(false);
  expect(help.textContent).toContain(describeCondition({ kind: 'enemyWeakTo', element: 'fire' }));
  expect(help.textContent).toContain(describeAction('fireAttack'));

  // play at 4x: the member cards show four allies and the field shows the enemies before the first action
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="ally"]')).toHaveLength(0);
  expect(el('#glFightSeats').querySelectorAll('.seat[data-id]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]').length).toBeGreaterThan(0);
  const layer = document.querySelector<HTMLCanvasElement>('.pixel-fx-canvas');
  expect(layer).not.toBeNull();
  await expect.poll(() => canvasHasColor(layer!, PIXEL_FX_VIEW.damage), { timeout: 15000, interval: 30 }).toBe(true);
  await expect
    .poll(() => document.querySelectorAll('#glParty .rule.flash').length, { timeout: 15000 })
    .toBeGreaterThan(0);
  await expect
    .poll(() => canvasHasColor(layer!, ELEMENT_VIEW.colors.fire), { timeout: 15000, interval: 30 })
    .toBe(true);

  // one battle with the result at once
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  expect(el('#glResult').hidden).toBe(false);
  expect(el('#glParty').querySelectorAll('.rule-hits')).toHaveLength(12);

  // the dive: turn back after floor 1, at level 5 with the focus preset
  el<HTMLButtonElement>('#glRebuild').click();
  change('#glDungeon', 'forest');
  expect(el('#glEncounterRow').hidden).toBe(true);
  expect(el('#glDungeonFloors').querySelectorAll('.floor-chip')).toHaveLength(5);
  expect(select('#glRetreat [data-role="when"]')).toBeTruthy();
  change('#glLevel', '5');
  select('#glPreset').value = 'focus';
  el<HTMLButtonElement>('#glLoadPreset').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glDiveResult').hidden).toBe(false);
  expect(el('#glRetreat .rule').classList.contains('hit')).toBe(true);
  const dive = el('#glDiveResult').textContent ?? '';
  expect(dive).toContain(t('dive.end.return'));
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  expect(el('#glDiveStatus').textContent).toContain(t('dive.held'));

  // a hundred dives give the three endings and the distribution
  el<HTMLButtonElement>('#glBatch').click();
  expect(el('#glBatchResult').hidden).toBe(false);
  expect(el('#glBatchResult').querySelectorAll('.dive-dist')).toHaveLength(6);
});

test('a condition with a number is picked in one step', () => {
  openTrial();
  change('#glEncounter', 'field');
  selectMember(0);

  const row = (): HTMLElement => el<HTMLElement>('#glParty .rule[data-member="0"][data-slot="0"]');
  const picker = (): HTMLSelectElement => select('#glParty [data-member="0"][data-slot="0"][data-role="when"]');

  // The list has no separate value picker beside the condition.
  expect(document.querySelector('#glParty [data-member="0"][data-slot="0"][data-role="value"]')).toBeNull();

  // One pick of "HP が 50% 以下の自分" sets the condition and its share together.
  const label = t('condition.selfHpBelowValue', { pct: 50 });
  change('#glParty [data-member="0"][data-slot="0"][data-role="when"]', 'selfHpBelow:50');
  expect(picker().selectedOptions[0]?.textContent).toBe(label);
  expect(el<HTMLButtonElement>('#glParty [data-member="0"][data-slot="0"][data-role="when-word"]').textContent).toBe(
    label,
  );
  expect(row().dataset.ruleSentence).toContain(label);
  expect(document.querySelector('#glParty [data-member="0"][data-slot="0"][data-role="value"]')).toBeNull();
});

test('an interrupting shot stops a cast and shows the mark', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'gale');
  change('#glLevel', '5');
  select('#glPreset').value = 'naive';
  el<HTMLButtonElement>('#glLoadPreset').click();
  selectMember(2);
  change('#glParty [data-member="2"][data-slot="0"][data-role="when"]', 'castingEnemy');
  change('#glParty [data-member="2"][data-slot="0"][data-role="then"]', 'interruptShot');

  // A fixed seed has the storm cast and the archer's shot stop it, so the instant log shows the interrupt.
  await setSeed(275);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glLog').querySelectorAll('.log-interrupt').length).toBeGreaterThan(0);

  // "Again" replays the same seed at 4x, where the stage draws the mark of the stopped cast.
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glAgain').click();
  await expect
    .poll(() => document.querySelectorAll('.effect-mark.interrupt').length, { timeout: 30000 })
    .toBeGreaterThan(0);
});
