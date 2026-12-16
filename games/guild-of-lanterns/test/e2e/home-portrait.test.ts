// A phone held upright: the receptionist's bust and the notice bubble stand at the top, the cards follow, and the two
// larger ways in sit side by side right after the cards. At 390x844 the home screen stays inside the phone.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage } from './helpers.ts';

const WIDE = { width: 540, height: 1170 };
const PHONE = { width: 390, height: 844 };

const guild = hordeConqueredGuild();
guild.stranded = {
  'archer-2': { dungeon: 'forest', floor: 3, left: 2 },
  'cleric-1': { dungeon: 'forest', floor: 3, left: 2 },
};

beforeAll(async () => {
  await bootPage(guild, {}, WIDE);
});

function entryRects(): DOMRect[] {
  return [...document.querySelectorAll<HTMLButtonElement>('#glHomeEntries [data-home-entry]')].map(node =>
    node.getBoundingClientRect(),
  );
}

function expectEntriesSideBySide(): void {
  const rects = entryRects();
  expect(rects.length).toBe(2);
  expect(Math.abs(rects[0]!.top - rects[1]!.top), 'entry tops').toBeLessThanOrEqual(0.5);
  expect(Math.abs(rects[0]!.height - rects[1]!.height), 'entry heights').toBeLessThanOrEqual(0.5);
  expect(rects[0]!.right, 'left entry before right').toBeLessThanOrEqual(rects[1]!.left);
}

test('at 540x1170 the ways in sit right under the last card, side by side and level', () => {
  const cards = [...document.querySelectorAll<HTMLElement>('#glHomeCards [data-home-card]')];
  expect(cards.length).toBeGreaterThan(0);
  const lastBottom = Math.max(...cards.map(node => node.getBoundingClientRect().bottom));
  const top = Math.min(...entryRects().map(rect => rect.top));
  expect(top - lastBottom, 'gap from the last card to the ways in').toBeGreaterThanOrEqual(0);
  expect(top - lastBottom, 'gap from the last card to the ways in').toBeLessThanOrEqual(24);
  expectEntriesSideBySide();
  expect(el('#glHomeBubble').hidden).toBe(false);
  expect(el('#glHomeHeading').hidden).toBe(false);
  const goal = el<HTMLElement>('#glHomeGoal');
  expect(goal.textContent).toBe(t('home.goalLeague', { league: t('league.crypt'), n: 3 }));
  expect(el('#glHomeBubble').contains(goal)).toBe(true);
  expect(goal.scrollWidth).toBeLessThanOrEqual(goal.clientWidth);
  expect(el('#glHomeGreeting').textContent).toBe(t('home.noticeCount', { n: cards.length }));
});

test('at 390x844 the home screen stays inside the phone', async () => {
  await page.viewport(PHONE.width, PHONE.height);
  try {
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    expect(document.body.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(PHONE.height);
    expect(el('#glApp').getBoundingClientRect().right).toBeLessThanOrEqual(PHONE.width);
    const guildNode = el('#glGuild');
    expect(guildNode.scrollWidth).toBeLessThanOrEqual(guildNode.clientWidth + 1);
    const parts = document.querySelectorAll<HTMLElement>(
      '#glHomeReceptionist, #glHomeBubble, #glHomeGoal, #glHomeCards .home-card, #glHomeEntries .home-entry',
    );
    expect(parts.length).toBeGreaterThan(0);
    for (const part of parts) {
      const rect = part.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
    }
    const goal = el<HTMLElement>('#glHomeGoal');
    expect(goal.scrollWidth).toBeLessThanOrEqual(goal.clientWidth + 0.5);
    const bubble = el<HTMLElement>('#glHomeBubble').getBoundingClientRect();
    const goalRect = goal.getBoundingClientRect();
    expect(goalRect.left).toBeGreaterThanOrEqual(bubble.left);
    expect(goalRect.right).toBeLessThanOrEqual(bubble.right);
    expectEntriesSideBySide();
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});
