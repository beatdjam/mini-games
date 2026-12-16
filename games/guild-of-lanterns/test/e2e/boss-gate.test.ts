// The horde league waits for the forest lord: its locked card names the gate, and the home's next-match card names it
// too while the guild is stopped at the gate.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredBeforeBossGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredBeforeBossGuild());
});

test('the locked horde card and the next match card name the forest lord gate', () => {
  const gate = t('reason.leagueBossGate', { boss: t('enemy.forestLord') });
  expect(el('#glHomeCards [data-home-card="match"] .home-card-meta')?.textContent).toBe(
    t('home.matchBossGate', { boss: t('enemy.forestLord') }),
  );
  showGuildTab('leagues');
  const horde = el<HTMLButtonElement>('#glLeagues [data-league="horde"]');
  expect(horde.disabled).toBe(true);
  expect(horde.classList.contains('locked')).toBe(true);
  expect(horde.querySelector('[data-disabled-reason]')?.textContent).toBe(gate);
});
