// The one build screen: a league match and a dungeon departure show the same board and rules column, and only the top
// row and the main button tell them apart.
import { beforeAll, expect, test } from 'vitest';
import { el, setLang, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, openLeagueMatch, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(hordeConqueredGuild());
  setLang('ja');
});

test('a league match and a dungeon departure share the build screen', () => {
  openLeagueMatch('crypt', 7);

  // The top row says what the party is being built for, and lists the match's opponents in board order.
  expect(el<HTMLElement>('#glBuildTop').hidden).toBe(false);
  expect(el('#glBuildPurpose').textContent).toBe(t('arena.matchPurpose', { league: t('league.crypt'), n: 1 }));
  expect(el('#glBuildTitle').textContent).toBe(
    t('arena.matchHeading', { league: t('league.crypt'), n: 1, name: t('arena.match.crypt') }),
  );
  const enemies = el('#glArenaEnemies');
  expect(enemies.hidden).toBe(false);
  expect(enemies.querySelectorAll('.arena-enemy')).toHaveLength(ARENA_MATCHES[7]!.enemies.length);
  expect(el<HTMLElement>('#glDungeonFloors').hidden).toBe(true);
  expect(el<HTMLElement>('#glDivePicks').hidden).toBe(false);
  expect(el('#glDivePicks .dive-picks-label').textContent).toBe(t('guild.arenaParty'));
  expect(el('#glDivePicks').querySelectorAll('[data-dive-pick]').length).toBeGreaterThan(0);
  expect(el<HTMLElement>('#glRetreat').hidden).toBe(true);
  expect(el('#glFight').textContent).toBe(t('arena.fight'));

  // The board and the rules column are the screen's own, the same ones the departure will use.
  expect(el<HTMLElement>('#glBoard').hidden).toBe(false);
  expect(el<HTMLElement>('#glParty').hidden).toBe(false);
  noScroll(el<HTMLElement>('#glBuild'), 'arena build');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // The dungeon's way in keeps the same frame: only the top row loses the opponents and gains the floors, the diving
  // members and the retreat, and the main button turns into the dive.
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="cave"]').click();

  expect(el<HTMLElement>('#glBuildTop').hidden).toBe(false);
  expect(el('#glBuildPurpose').textContent).toBe(t('dive.departHeading', { dungeon: t('dungeon.cave') }));
  expect(el('#glBuildTitle').textContent).toBe(t('dive.departHeading', { dungeon: t('dungeon.cave') }));
  expect(el<HTMLElement>('#glArenaEnemies').hidden).toBe(true);
  expect(el('#glArenaEnemies').querySelectorAll('.arena-enemy')).toHaveLength(0);
  expect(el<HTMLElement>('#glDungeonFloors').hidden).toBe(false);
  expect(el('#glDungeonFloors').querySelectorAll('.floor-chip')).toHaveLength(DUNGEONS.cave.floors.length);
  expect(el<HTMLElement>('#glDivePicks').hidden).toBe(false);
  expect(el('#glDivePicks').querySelectorAll('[data-dive-pick]').length).toBeGreaterThan(0);
  expect(el<HTMLElement>('#glRetreat').hidden).toBe(false);
  expect(el('#glFight').textContent).toBe(t('battle.dive'));

  expect(el<HTMLElement>('#glBoard').hidden).toBe(false);
  expect(el<HTMLElement>('#glParty').hidden).toBe(false);
  noScroll(el<HTMLElement>('#glBuild'), 'dungeon departure');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});
