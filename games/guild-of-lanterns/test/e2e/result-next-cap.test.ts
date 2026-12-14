import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { experienceForLevel, guildLevelCap } from '../../src/logic/growth.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  const guild = noviceConqueredGuild();
  // Every member who goes out stands at the guild's cap, so a dive has nothing left to train.
  const cap = guildLevelCap(guild.conquered.length);
  for (const id of guild.arenaParty.members) guild.memberExp[id] = experienceForLevel(cap);
  await bootPage(guild);
});

test('a dive with everyone at the cap sends the second button to the next match', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  const next = el<HTMLButtonElement>('#glDiveResult [data-result-next]');
  expect(next.textContent).toBe(t('battle.next'));
  expect(next.dataset.homeGo).toBe('match');
  expect(next.dataset.homeLeague).toBe('horde');
  expect(next.dataset.homeMatch).toBe('3');

  next.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toContain(t('arena.match.swarm'));
});
