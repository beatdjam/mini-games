// A guild that can pay less than the shop asks: the reason beside the buy button carries the way to the open dungeons,
// and the press opens the sortie's dungeons tab. The link stays inside the wide, upright and tester screens.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { equipmentItem } from '../../src/data/equipment.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const guild = hordeConqueredGuild();
guild.money = 0;
guild.materials = 0;

beforeAll(async () => {
  await bootPage(guild);
});

test('a shop item short of money offers the dungeons and its press opens the dungeons tab', () => {
  showGuildTab('shop');
  const price = equipmentItem('ironSword')!.price;
  const card = el<HTMLElement>('#glShopStock [data-shop-item="ironSword"]');
  expect(card.querySelector<HTMLButtonElement>('[data-shop-buy]')?.disabled).toBe(true);
  expect(card.querySelector('[data-disabled-reason]')?.textContent).toBe(t('reason.moneyShort', { n: price }));
  const go = card.querySelector<HTMLButtonElement>('[data-reason-go="dungeons"]')!;
  expect(go.textContent).toBe(t('reason.goDungeons'));
  go.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="dungeons"]').hidden).toBe(false);
  expect(el<HTMLElement>('#glGuild [data-guild-tab="dungeons"]').classList.contains('active')).toBe(true);
  expect(el<HTMLElement>('#glGuildTabs [data-guild-parent="sortie"]').classList.contains('active')).toBe(true);
  expect(el('#glDungeons')).not.toBeNull();
});

test('the dungeon link stays inside the wide, upright and tester screens', async () => {
  const sizes = [
    { width: 1280, height: 800, finger: false },
    { width: 390, height: 844, finger: true },
    { width: 540, height: 1170, finger: true },
  ];
  try {
    for (const size of sizes) {
      await page.viewport(size.width, size.height);
      showGuildTab('shop');
      const go = el<HTMLButtonElement>('#glShopStock [data-shop-item="ironSword"] [data-reason-go="dungeons"]');
      go.scrollIntoView({ block: 'center', inline: 'nearest' });
      const rect = go.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(size.width + 0.5);
      if (size.finger) {
        expect(rect.width).toBeGreaterThanOrEqual(44);
        expect(rect.height).toBeGreaterThanOrEqual(44);
      }
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(size.width);
      expect(document.body.scrollWidth).toBeLessThanOrEqual(size.width);
    }
  } finally {
    await page.viewport(1280, 800);
  }
});
