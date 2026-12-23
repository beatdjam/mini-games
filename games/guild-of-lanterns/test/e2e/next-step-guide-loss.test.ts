// After losing a match the home's receptionist names the match, adds one reason for the loss and its main button opens
// that match's build screen, with the arena parent tab marked as the next stop.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, setSeed } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

test('after a loss the guide states the fact and opens the lost match to fix the plan', async () => {
  el<HTMLButtonElement>('#glHomeGuideGo').click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  el<HTMLButtonElement>('#glNext').click();
  await setSeed(1);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.lose'));
  el<HTMLButtonElement>('#glResult [data-result-next="home"]').click();

  const fact = t('lossFact.flying', { n: 2 });
  expect(el('#glHomeLoss').textContent).toBe(fact);
  expect(el('#glHomeGuideText').textContent).toBe(t('home.guideLoss', { match: t('arena.match.sky'), fact }));
  const go = el<HTMLButtonElement>('#glHomeGuideGo');
  expect(go.textContent).toBe(t('home.guideLossGo'));
  expect(go.dataset.homeGo).toBe('match');
  expect(go.dataset.homeLeague).toBe('novice');
  expect(go.dataset.homeMatch).toBe('1');
  expect(document.querySelector('#glHomeCards [data-home-card="match"]')).toBeNull();
  expect(el('#glGuildTabs [data-guild-parent="leagues"] [data-guild-next]')).not.toBeNull();

  go.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toContain(t('arena.match.sky'));
});
