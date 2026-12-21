// The holder faces on the archive cards open the member's detail over the archive, and closing it brings the list back.
// The faces stay inside the wide and the upright screens, and the upright press around a small face keeps 44px.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

beforeAll(async () => {
  await bootPage(freshGuild());
});

test('a holder face opens the member detail over the archive and closes back to the list', () => {
  showGuildTab('archive');
  // The part everyone holds keeps its one word and has no face to press.
  const nearest = el<HTMLElement>('#glArchive [data-archive-key="condition:nearestEnemy"]');
  expect(nearest.querySelectorAll('button')).toHaveLength(0);
  expect(nearest.querySelector('.archive-all')?.textContent).toBe(t('guild.archive.all'));

  const targeting = el<HTMLElement>('#glArchive [data-archive-key="condition:enemyTargetingSelf"]');
  const holder = targeting.querySelector<HTMLButtonElement>('[data-facility-open-member="swordsman-1"]')!;
  expect(holder).not.toBeNull();
  expect(holder.querySelector<HTMLImageElement>('.archive-face')?.title).toBe(t('member.swordsman-1'));
  expect(holder.getAttribute('aria-label')).toBe(t('member.swordsman-1'));

  holder.click();
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.closest('.guild-panel[data-guild-panel="archive"]')).not.toBeNull();
  expect(detail.querySelector('.roster-detail-name')?.textContent).toBe(t('member.swordsman-1'));

  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
  expect(el('#glRosterDetail')).toBeNull();
  expect(el<HTMLElement>('#glArchive').getClientRects().length).toBeGreaterThan(0);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="archive"]'), 'archive');
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(WIDE.width);
  expect(document.body.scrollWidth).toBeLessThanOrEqual(WIDE.width);
});

test('the holder faces stay inside the upright screen and keep a 44px press around the small face', async () => {
  await page.viewport(PHONE.width, PHONE.height);
  try {
    showGuildTab('archive');
    const holders = [...document.querySelectorAll<HTMLButtonElement>('#glArchive .archive-holder')];
    expect(holders.length).toBeGreaterThan(0);
    for (const holder of holders) {
      holder.scrollIntoView({ block: 'center', inline: 'nearest' });
      const rect = holder.getBoundingClientRect();
      const face = holder.querySelector<HTMLImageElement>('.archive-face')!.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
      expect(rect.width).toBeGreaterThanOrEqual(44);
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(face.width).toBeLessThanOrEqual(24);
    }
    const name = holders[0]!.getAttribute('aria-label') ?? '';
    holders[0]!.click();
    expect(el('#glRosterDetail .roster-detail-name')?.textContent).toBe(name);
    el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
    expect(el('#glRosterDetail')).toBeNull();
    expect(el<HTMLElement>('#glArchive').getClientRects().length).toBeGreaterThan(0);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    expect(document.body.scrollWidth).toBeLessThanOrEqual(PHONE.width);
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});
