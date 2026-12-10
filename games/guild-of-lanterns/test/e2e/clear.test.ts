import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { ARENA_SAVE_KEY } from '../../src/ui/arenaSave.ts';

beforeAll(async () => {
  await page.viewport(1280, 800);
});

test('an all-conquered save opens the clear screen once, and the guild keeps a record of it', async () => {
  // A save with every league conquered: the page reads it when the game modules start.
  localStorage.setItem(ARENA_SAVE_KEY, JSON.stringify({ v: 4, cleared: ARENA_MATCHES.length }));
  await import('../../src/main.ts');

  const clear = el<HTMLElement>('#glClear');
  expect(clear.hidden).toBe(false);
  expect(el('#glClearTitle').textContent).toBe(t('guild.clear.title'));
  const leagueNames = [...el('#glClearLeagues').querySelectorAll('.clear-league')].map(node => node.textContent);
  expect(leagueNames).toHaveLength(4);
  for (const league of ['novice', 'horde', 'crypt', 'deep']) expect(leagueNames).toContain(t(`league.${league}`));
  expect(el('#glClearLine').textContent).toBe(t('guild.clear.line'));

  // The faces of every member the four leagues bring, at the 96x96 portrait size.
  const portraits = [...el('#glClearMembers').querySelectorAll<HTMLImageElement>('img.clear-portrait')];
  expect(portraits).toHaveLength(8);
  await expect
    .poll(() => portraits.every(image => image.complete && image.naturalWidth === 96), { timeout: 15000 })
    .toBe(true);

  // Showing the screen is saved, and closing it goes back to the guild.
  expect(JSON.parse(localStorage.getItem(ARENA_SAVE_KEY) ?? '{}').clearSeen).toBe(true);
  el<HTMLButtonElement>('#glClearClose').click();
  expect(clear.hidden).toBe(true);
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);

  // The guild keeps a small button that opens the record again; the screen does not come back by itself.
  const record = el<HTMLButtonElement>('#glClearRecord');
  expect(record.hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildTabs [data-guild-tab="roster"]').click();
  expect(clear.hidden).toBe(true);
  el<HTMLButtonElement>('#glGuildTabs [data-guild-tab="leagues"]').click();
  record.click();
  expect(clear.hidden).toBe(false);
  const card = el<HTMLElement>('#glClear .clear-card');
  expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight);
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});
