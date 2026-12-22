// After the novice league is conquered, the next goal is the forest lord's gate, on the result frame and on the home
// screen after the result frame closes and the page opens again.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, setLang, t } from '@engine/core/index.ts';
import { nextGoal } from '../../src/logic/guild/goal.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { noviceLastMatchGuild } from '../fixtures.ts';
import { bootPage, setSeed } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceLastMatchGuild());
  setLang('ja');
});

test('the conquest result and the home screen name the forest lord gate as the next goal', async () => {
  const card = el<HTMLElement>('#glHomeCards [data-home-card="match"]');
  card.querySelector<HTMLButtonElement>('[data-home-go]')!.click();
  await setSeed(28);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  const after = t('home.goalBossGate', {
    boss: t('enemy.forestLord'),
    league: t('league.horde.short'),
  });
  expect(after).toBe('森の主を討伐すると群れと強風が開く');
  expect(el('#glResult [data-result-progress="goal"]').textContent).toBe(
    t('result.goalMove', {
      before: t('home.goalLeague', { league: t('league.novice'), n: 1 }),
      after,
    }),
  );

  el<HTMLButtonElement>('#glResult .result-close').click();
  el<HTMLButtonElement>('#glBackToGuild').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
  expect(el('#glHomeGoal').textContent).toBe(after);
  expect(nextGoal(loadGuildProgress())).toBe(after);

  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [540, 1170],
  ] as const) {
    await page.viewport(width, height);
    try {
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
      const goal = el<HTMLElement>('#glHomeGoal');
      expect(goal.scrollWidth).toBeLessThanOrEqual(goal.clientWidth + 0.5);
    } finally {
      await page.viewport(1280, 800);
    }
  }
});
