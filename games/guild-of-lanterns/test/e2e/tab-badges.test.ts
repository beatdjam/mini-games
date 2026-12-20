// The guild's small tabs carry the number of things to do there, and the guild parent tab carries one dot when any of
// them has a badge. Opening the shop or the reception clears the unseen count and marks new cards NEW.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { refreshScoutCandidates, shopStock } from '../../src/logic/arena.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const guild = freshGuild();
guild.cleared = 7;
guild.conquered = ['novice', 'horde'];
refreshScoutCandidates(guild);
guild.warehouse = ['leatherArmor'];
guild.money = 1000;
guild.materials = 100;

beforeAll(async () => {
  await bootPage(guild);
});

function badge(tab: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`#glGuild [data-guild-tab="${tab}"] [data-guild-badge]`);
}

function noSideScroll(width: number, name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(width);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(width);
  const panel = el<HTMLElement>('#glGuild');
  expect(panel.scrollWidth, `${name} guild`).toBeLessThanOrEqual(panel.clientWidth + 1);
}

test('the small tabs show the counts and the guild parent tab shows one dot', () => {
  showGuildTab('roster');
  const saved = loadGuildProgress();
  const unseenShop = shopStock(saved).filter(item => !saved.seenShop.includes(item.id));
  expect(badge('roster')?.textContent).toBe(String(saved.roster.length));
  expect(badge('reception')?.textContent).toBe(String(saved.scouts.length));
  expect(badge('facilities')?.textContent).toBe('2');
  expect(badge('shop')?.textContent).toBe(String(unseenShop.length));
  expect(el('#glGuildTabs [data-guild-parent="guild"] [data-guild-dot]')).not.toBeNull();
});

test('the badges fit the tab rows on a wide screen and a phone held upright', async () => {
  noSideScroll(1280, 'wide');
  showGuildTab('roster');
  noSideScroll(1280, 'wide guild');
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '#glGuild [data-guild-subtabs="guild"] [data-guild-tab]',
  )) {
    expect(button.scrollWidth, `${button.dataset.guildTab} wide`).toBeLessThanOrEqual(button.clientWidth + 1);
    expect(button.scrollHeight, `${button.dataset.guildTab} wide height`).toBeLessThanOrEqual(button.clientHeight + 1);
  }

  await page.viewport(390, 844);
  try {
    noSideScroll(390, 'portrait');
    el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="guild"]').click();
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      '#glGuild [data-guild-subtabs="guild"] [data-guild-tab]',
    )) {
      button.scrollIntoView({ block: 'center', inline: 'nearest' });
      const rect = button.getBoundingClientRect();
      expect(rect.left, `${button.dataset.guildTab} left`).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right, `${button.dataset.guildTab} right`).toBeLessThanOrEqual(390.5);
      expect(rect.width, `${button.dataset.guildTab} width`).toBeGreaterThanOrEqual(44);
      expect(rect.height, `${button.dataset.guildTab} height`).toBeGreaterThanOrEqual(44);
      expect(button.scrollWidth, `${button.dataset.guildTab} portrait`).toBeLessThanOrEqual(button.clientWidth + 1);
    }
    for (const button of document.querySelectorAll<HTMLButtonElement>('#glGuildTabs [data-guild-parent]')) {
      const rect = button.getBoundingClientRect();
      expect(rect.left, `${button.dataset.guildParent} left`).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right, `${button.dataset.guildParent} right`).toBeLessThanOrEqual(390.5);
      expect(rect.height, `${button.dataset.guildParent} height`).toBeGreaterThanOrEqual(44);
      expect(button.scrollWidth, `${button.dataset.guildParent} portrait`).toBeLessThanOrEqual(button.clientWidth + 1);
    }
    noSideScroll(390, 'portrait guild');
  } finally {
    await page.viewport(1280, 800);
  }
});

test('opening the shop clears its unseen badge and marks the new stock NEW', () => {
  showGuildTab('shop');
  expect(badge('shop')).toBeNull();
  const freshCard = el<HTMLElement>('#glShopStock [data-shop-item="steelSword"]');
  expect(freshCard.querySelector('.shop-new')?.textContent).toBe(t('builder.new'));
  expect(el('#glShopStock [data-shop-item="ironSword"]').querySelector('.shop-new')).toBeNull();
  expect(loadGuildProgress().seenShop).toContain('steelSword');

  showGuildTab('roster');
  showGuildTab('shop');
  expect(el('#glShopStock [data-shop-item="steelSword"]').querySelector('.shop-new')).toBeNull();
});

test('opening the reception clears its unseen badge and marks the new candidates NEW', () => {
  showGuildTab('reception');
  expect(badge('reception')).toBeNull();
  const cards = [...document.querySelectorAll<HTMLElement>('#glReceptionScouts .reception-scout')];
  expect(cards).toHaveLength(guild.scouts.length);
  for (const card of cards) {
    expect(card.querySelector('.reception-scout-new')?.textContent).toBe(t('builder.new'));
  }
  expect(loadGuildProgress().seenScouts).toEqual(guild.scouts.map(candidate => candidate.id));
});
