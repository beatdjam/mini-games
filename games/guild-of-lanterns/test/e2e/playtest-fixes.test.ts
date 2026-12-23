// The playtest fixes on a new guild: the top band keeps the title clear of the purse on a phone held upright, the
// sound popup closes when a tab changes, and the home screen's dungeon way in says the dungeon is still locked.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild(), { settings: { sfx: 0.5, bgm: 0.3, muted: false } }, { width: 360, height: 780 });
});

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function expectTitleClearOfPurse(name: string): void {
  const brand = el<HTMLElement>('.topbar-brand').getBoundingClientRect();
  const title = el<HTMLElement>('.topbar .title').getBoundingClientRect();
  const purse = el<HTMLElement>('#glGuildPurse').getBoundingClientRect();
  expect(title.width, `${name} title width`).toBeGreaterThan(0);
  expect(purse.width, `${name} purse width`).toBeGreaterThan(0);
  expect(title.right, `${name} title inside its block`).toBeLessThanOrEqual(brand.right + 0.5);
  expect(overlaps(title, purse), `${name} title and purse`).toBe(false);
  expect(overlaps(brand, purse), `${name} brand and purse`).toBe(false);
}

test('the top band keeps the title and the purse apart at 360 and 540 wide', async () => {
  for (const [width, height] of [
    [360, 780],
    [540, 1170],
  ] as const) {
    await page.viewport(width, height);
    expectTitleClearOfPurse(`home ${width}`);
    el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="guild"]').click();
    expectTitleClearOfPurse(`guild ${width}`);
    el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  }
  await page.viewport(360, 780);
});

test('the new guild home dungeon way in shows the locked state and does not open the departure', () => {
  const entry = el<HTMLButtonElement>('#glHomeEntries [data-home-entry="dungeons"]');
  expect(entry.querySelector('.home-entry-meta')?.textContent).toBe(
    t('guild.dungeonLocked', { league: t('league.novice') }),
  );
  entry.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(true);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="dungeons"]').hidden).toBe(false);
  const card = el<HTMLElement>('#glDungeons [data-dungeon="forest"]');
  expect(card.classList.contains('locked')).toBe(true);
  expect(el('#glDungeons [data-dungeon-go="forest"]')).toBeNull();
});

test('the sound popup closes when a tab or switch changes', () => {
  const soundButton = el<HTMLButtonElement>('#glSoundButton');
  const soundMenu = el<HTMLElement>('#glSoundMenu');
  expect(soundMenu.hidden).toBe(true);
  soundButton.click();
  expect(soundMenu.hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  expect(soundMenu.hidden).toBe(true);
  expect(soundButton.getAttribute('aria-expanded')).toBe('false');

  soundButton.click();
  expect(soundMenu.hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="guild"]').click();
  expect(soundMenu.hidden).toBe(true);
  soundButton.click();
  expect(soundMenu.hidden).toBe(false);
  el<HTMLButtonElement>('#glGuild [data-guild-switch="guild"] [data-guild-tab="shop"]').click();
  expect(soundMenu.hidden).toBe(true);
  expect(soundButton.getAttribute('aria-expanded')).toBe('false');
});
