import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceLastMatchGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, setSeed, showLeagueMatches } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceLastMatchGuild());
});

test('the conquest that raises the cap sends the second button to the dungeon the new cap suits', async () => {
  showLeagueMatches('novice');
  leagueMatch(2).click();
  await setSeed(28);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  expect(el('#glResult').textContent).toContain(t('guild.conqueredLine', { league: t('league.novice') }));
  // The main button still returns to the guild; the second one leads to the training ground.
  expect(el<HTMLElement>('#glGuildReturn').classList.contains('primary')).toBe(true);
  const next = el<HTMLButtonElement>('#glResult [data-result-next]');
  expect(next.textContent).toBe(t('home.grow'));
  expect(next.dataset.homeGo).toBe('dungeon');
  expect(next.dataset.homeDungeon).toBe('forest');

  next.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toBe(t('dive.departHeading', { dungeon: t('dungeon.forest') }));
});
