// The foe cards on the build screen show the HP the enemies really fight with, at the level of the match.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { LEAGUES } from '../../src/data/leagues.ts';
import type { EnemyKind } from '../../src/data/types.ts';
import { arenaEnemyLevel, enemyStats } from '../../src/logic/growth.ts';
import { leagueMatchIndexes } from '../../src/data/leagues.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, openLeagueMatch } from './helpers.ts';

beforeAll(async () => {
  await bootPage(hordeConqueredGuild());
});

test('a foe card shows the HP at the level of the match, not the table value', () => {
  const index = leagueMatchIndexes(LEAGUES.find(league => league.id === 'crypt')!)[0]!;
  openLeagueMatch('crypt', index);
  const cards = [...el('#glArenaEnemies').querySelectorAll<HTMLElement>('.foe-card')];
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    const def = ENEMIES[card.dataset.enemyKind as EnemyKind];
    const hp = Number(card.querySelector('.foe-hp')!.textContent!.replace(/\D/g, ''));
    expect(hp).toBe(enemyStats(def, arenaEnemyLevel(index)).hp);
    expect(hp).toBeGreaterThan(def.hp);
  }
});
