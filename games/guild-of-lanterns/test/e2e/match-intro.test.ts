// The match's line and trait: on the build screen above the foes of a league match, and on the league's match list
// for the matches that can be fought, while the locked matches keep them out.
import { beforeAll, expect, test } from 'vitest';
import { el, setLang, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, openTrial, showLeagueMatches } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
  setLang('ja');
});

test('a league match shows its line and trait above the foes and on its match row', () => {
  showLeagueMatches('novice');
  const openRow = leagueMatch(0);
  expect(openRow.querySelector('.league-match-trait')?.textContent).toBe(t('arena.match.yard.trait'));
  expect(leagueMatch(1).querySelector('.league-match-trait')).toBeNull();
  expect(leagueMatch(2).querySelector('.league-match-trait')).toBeNull();

  openRow.click();
  const intro = el<HTMLElement>('#glMatchIntro');
  expect(intro.hidden).toBe(false);
  expect(el('#glMatchLine').textContent).toBe(t('arena.match.yard.line'));
  expect(el('#glMatchTrait').textContent).toBe(t('arena.match.yard.trait'));
  expect(intro.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    el<HTMLElement>('#glArenaEnemies').getBoundingClientRect().top + 0.5,
  );

  openTrial();
  expect(el<HTMLElement>('#glMatchIntro').hidden).toBe(true);
  expect(el('#glMatchLine').textContent).toBe('');
  expect(el('#glMatchTrait').textContent).toBe('');
});
