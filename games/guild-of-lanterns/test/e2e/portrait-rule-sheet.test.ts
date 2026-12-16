// A phone held upright: pressing a rule chip opens a sheet of choices a finger can press, a choice changes the row,
// and every row of the plan sheet can be reached by scrolling inside the browser's visible height.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, openLeagueMatch, showGuildTab } from './helpers.ts';

const W = 390;
const H = 844;

beforeAll(async () => {
  await bootPage(noviceConqueredGuild(), {}, { width: W, height: H });
});

function sheet(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-role="rule-sheet"]');
}

function choices(): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>('[data-role="rule-sheet-choice"]')];
}

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

function openPlanSheet(): void {
  openLeagueMatch('novice', 1);
  el<HTMLButtonElement>('#glBuildFaces .build-face').click();
  expect(el<HTMLElement>('#glBuild').classList.contains('sheet-open')).toBe(true);
}

test('a rule chip opens a large-choice sheet and a choice changes its condition', () => {
  openPlanSheet();
  const row = '#glParty .rule[data-member="0"][data-slot="0"]';
  const before = el<HTMLSelectElement>(`${row} [data-role="when"]`).value;
  el<HTMLButtonElement>(`${row} [data-role="when-word"]`).click();
  expect(sheet(), 'condition sheet').not.toBeNull();

  const list = choices();
  expect(list.length).toBeGreaterThan(1);
  for (const choice of list) {
    const rect = choice.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(W + 0.5);
    expect(rect.height).toBeGreaterThanOrEqual(44);
  }

  const target = list.find(choice => choice.dataset.value && choice.dataset.value !== before);
  expect(target, 'another condition').toBeTruthy();
  target!.click();
  expect(sheet(), 'sheet closes on a choice').toBeNull();
  expect(el<HTMLSelectElement>(`${row} [data-role="when"]`).value).not.toBe(before);
});

test('an action and the fixed last row use the same sheet', () => {
  const row = '#glParty .rule[data-member="0"][data-slot="0"]';
  el<HTMLButtonElement>(`${row} [data-role="then-word"]`).click();
  expect(sheet(), 'action sheet').not.toBeNull();
  const guard = choices().find(choice => choice.dataset.value === 'guard');
  expect(guard, 'the common guard action').toBeTruthy();
  guard!.click();
  expect(sheet()).toBeNull();
  expect(el<HTMLSelectElement>(`${row} [data-role="then"]`).value).toBe('guard');

  const fallback = '#glParty .fallback-rule[data-member="0"]';
  el<HTMLElement>(fallback).scrollIntoView({ block: 'center' });
  el<HTMLButtonElement>(`${fallback} [data-role="fallback-word"]`).click();
  expect(sheet(), 'fallback sheet').not.toBeNull();
  const attack = choices().find(choice => choice.dataset.value === 'attack');
  expect(attack, 'the common attack action').toBeTruthy();
  attack!.click();
  expect(sheet()).toBeNull();
  expect(el<HTMLElement>(fallback).dataset.fallback).toBe('attack');
});

test('the plan sheet and its choices reach their last row inside the visible height', () => {
  // The sheet opens inside the visible height, with the main button above the browser's foot.
  const main = el<HTMLElement>('#glBuildFight').getBoundingClientRect();
  expect(main.top).toBeGreaterThanOrEqual(0);
  expect(main.bottom).toBeLessThanOrEqual(H + 0.5);
  const rules = el<HTMLElement>('#glBuild .build-rules');
  expect(rules.clientHeight, 'the sheet has room for its rows').toBeGreaterThan(120);

  const last = visible('#glParty .fallback-rule[data-member="0"]')[0];
  expect(last).toBeTruthy();
  last!.scrollIntoView({ block: 'center', inline: 'nearest' });
  const lastRect = last!.getBoundingClientRect();
  expect(lastRect.top).toBeGreaterThanOrEqual(-0.5);
  expect(lastRect.bottom).toBeLessThanOrEqual(H + 0.5);

  const row = '#glParty .rule[data-member="0"][data-slot="0"]';
  el<HTMLButtonElement>(`${row} [data-role="when-word"]`).click();
  const pickerList = el<HTMLElement>('.rule-sheet-choices');
  pickerList.scrollTop = pickerList.scrollHeight;
  const allChoices = choices();
  const lastChoice = allChoices[allChoices.length - 1];
  expect(lastChoice).toBeTruthy();
  const choiceRect = lastChoice!.getBoundingClientRect();
  expect(choiceRect.top).toBeGreaterThanOrEqual(-0.5);
  expect(choiceRect.bottom).toBeLessThanOrEqual(H + 0.5);
  el<HTMLButtonElement>('[data-role="rule-sheet-close"]').click();
  expect(sheet()).toBeNull();

  // A press on the ground behind the sheet closes it without changing the row.
  const before = el<HTMLSelectElement>(`${row} [data-role="when"]`).value;
  el<HTMLButtonElement>(`${row} [data-role="when-word"]`).click();
  expect(sheet()).not.toBeNull();
  sheet()!.click();
  expect(sheet()).toBeNull();
  expect(el<HTMLSelectElement>(`${row} [data-role="when"]`).value).toBe(before);
});

test('the dungeon retreat chip opens the same sheet', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  const word = el<HTMLButtonElement>('#glRetreat .retreat-word');
  const before = word.textContent;
  word.click();
  expect(sheet(), 'retreat sheet').not.toBeNull();
  expect(
    choices().some(choice => choice.dataset.value === 'anyAllyHpBelow'),
    'one ally HP condition',
  ).toBe(true);
  const hp = choices().find(choice => choice.dataset.value === 'allyHpBelow');
  expect(hp, 'the party HP condition').toBeTruthy();
  hp!.click();
  expect(sheet()).toBeNull();
  expect(el<HTMLButtonElement>('#glRetreat .retreat-word').textContent).not.toBe(before);
});
