// The sound popup closes on a press outside it, while a press inside it (a slider, for one) keeps it open. The press
// that closes it still does its own work, and the upright screen actions menu closes the same way.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, openTrial, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

beforeAll(async () => {
  await bootPage(freshGuild(), { settings: { sfx: 0.5, bgm: 0.3, muted: false } }, WIDE);
});

const soundButton = (): HTMLButtonElement => el<HTMLButtonElement>('#glSoundButton');
const soundMenu = (): HTMLElement => el<HTMLElement>('#glSoundMenu');

test('the sound popup closes on a press outside, and the press still works', () => {
  showGuildTab('leagues');
  expect(soundMenu().hidden).toBe(true);
  soundButton().click();
  expect(soundMenu().hidden).toBe(false);

  // A league card opens its match list, and the press that closes the popup still opens it.
  el<HTMLButtonElement>('#glLeagues [data-league="novice"]').click();
  expect(soundMenu().hidden).toBe(true);
  expect(soundButton().getAttribute('aria-expanded')).toBe('false');
  expect(el<HTMLElement>('#glLeagueMatches').hidden).toBe(false);

  // A press on the page outside any control closes it too.
  soundButton().click();
  expect(soundMenu().hidden).toBe(false);
  el<HTMLElement>('.topbar .title').click();
  expect(soundMenu().hidden).toBe(true);
  expect(soundButton().getAttribute('aria-expanded')).toBe('false');
});

test('moving a slider inside the sound popup keeps it open', () => {
  if (soundMenu().hidden) soundButton().click();
  expect(soundMenu().hidden).toBe(false);
  const slider = el<HTMLInputElement>('#glSfxVolume');
  slider.value = '0.8';
  slider.dispatchEvent(new Event('input', { bubbles: true }));
  slider.dispatchEvent(new Event('change', { bubbles: true }));
  slider.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(soundMenu().hidden).toBe(false);
  expect(el('#glSfxValue').textContent).toBe('0.80');
  soundButton().click();
  expect(soundMenu().hidden).toBe(true);
});

test('the upright screen actions menu also closes on a press outside', async () => {
  await page.viewport(PHONE.width, PHONE.height);
  try {
    openTrial();
    const menuButton = el<HTMLButtonElement>('#glTopMenuButton');
    const menu = el<HTMLElement>('#glTopMenu');
    expect(menu.getClientRects()).toHaveLength(0);
    menuButton.click();
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getClientRects().length).toBeGreaterThan(0);
    el<HTMLElement>('.topbar .title').click();
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(menu.getClientRects()).toHaveLength(0);
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});
