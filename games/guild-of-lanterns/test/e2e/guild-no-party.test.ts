import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, openLeague } from './helpers.ts';

// Every member in the arena's seats is downed, so the match cannot start.
const GUILD = allLeaguesConqueredGuild();
GUILD.downed = [...GUILD.arenaParty.members];

beforeAll(async () => {
  await bootPage(GUILD);
});

test('a match with nobody able to go out keeps the seats and disables the fight', () => {
  openLeague('novice');
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el<HTMLButtonElement>('#glFight').disabled).toBe(true);
  expect(el<HTMLButtonElement>('#glTestRun').disabled).toBe(true);
  const tokens = el('#glBoard').querySelectorAll<HTMLElement>('.board-token.ally.unavailable');
  expect(tokens).toHaveLength(GUILD.arenaParty.members.length);
  for (const token of tokens) expect(token.hasAttribute('data-member-index')).toBe(false);
});
