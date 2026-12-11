import { expect, test } from 'vitest';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import { LEAGUES } from '../../src/data/leagues.ts';
import { ROSTER } from '../../src/data/roster.ts';
import { battleResult, stepBattle } from '../../src/logic/battle.ts';
import {
  arenaMatchOpen,
  arenaMatchWon,
  deployedMembers,
  finishArenaMatch,
  guildParts,
  leagueConquered,
  memberActions,
  memberRank,
  partySeats,
  startArenaBattle,
} from '../../src/logic/arena.ts';
import {
  allLeaguesConqueredGuild,
  castingGuild,
  freshGuild,
  noviceConqueredGuild,
  noviceLastMatchGuild,
} from '../fixtures.ts';

// The fixed seeds keep these runs the same on every machine: 0 wins the first match, 58 wins the last novice match.
const FIRST_MATCH_SEED = 0;
const NOVICE_LAST_MATCH_SEED = 58;

test('a fixed-seed win opens the next league match', () => {
  const progress = freshGuild();
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(false);

  const run = startArenaBattle(progress, 0, FIRST_MATCH_SEED);
  while (!run.done) stepBattle(run);
  expect(battleResult(run).outcome).toBe('win');

  const settle = finishArenaMatch(progress, 0, run);
  expect(settle.won).toBe(true);
  expect(settle.advanced).toBe(true);
  expect(progress.cleared).toBe(1);
  expect(arenaMatchWon(progress.cleared, 0)).toBe(true);
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(true);
});

test('the fixed-seed win that finishes the novice league brings its member, slots and seats', () => {
  const progress = noviceLastMatchGuild();
  const run = startArenaBattle(progress, 2, NOVICE_LAST_MATCH_SEED);
  while (!run.done) stepBattle(run);
  expect(battleResult(run).outcome).toBe('win');

  const settle = finishArenaMatch(progress, 2, run);
  expect(settle.won).toBe(true);
  expect(settle.conquered.map(league => league.id)).toContain('novice');
  expect(leagueConquered(progress.cleared, LEAGUES[0]!)).toBe(true);
  // The conquest brings the member it names, the rule slots and the seat. No condition is offered.
  expect(settle.recruited.map(member => member.id)).toContain('cleric-1');
  expect(progress.roster).toContain('cleric-1');
  expect(settle.rewardOffer).toBeNull();
  expect(settle.alwaysRewards.map(part => part.kind)).toEqual(expect.arrayContaining(['slots', 'seats']));
  expect(partySeats(progress.cleared)).toBeGreaterThan(partySeats(2));
});

test('each other match shortens a stranded member wait, and a lost member leaves the guild', () => {
  const progress = allLeaguesConqueredGuild();
  progress.stranded = {
    'cleric-1': { dungeon: 'forest', floor: 2, left: WIPE_TUNE.lostAfter },
    'swordsman-1': { dungeon: 'forest', floor: 1, left: WIPE_TUNE.lostAfter },
  };
  const endMatch = () => {
    const run = startArenaBattle(progress, 0, 1);
    for (const enemy of run.enemies) {
      enemy.hp = 0;
      enemy.alive = false;
    }
    run.done = true;
    finishArenaMatch(progress, 0, run);
  };

  for (let i = 0; i < WIPE_TUNE.lostAfter - 1; i++) endMatch();
  expect(progress.stranded['cleric-1']?.left).toBe(1);
  expect(progress.roster).toContain('cleric-1');

  endMatch();
  expect(progress.stranded['cleric-1']).toBeUndefined();
  expect(progress.roster).not.toContain('cleric-1');
  expect(progress.rules['cleric-1']).toBeUndefined();

  // The first members never leave the guild, and the party still has members to send.
  expect(progress.stranded['swordsman-1']?.left).toBe(1);
  expect(progress.roster).toContain('swordsman-1');
  expect(progress.roster.length).toBeGreaterThanOrEqual(4);
  expect(deployedMembers(progress).length).toBeGreaterThan(0);
});

test('the fixture saves hold the states their names promise', () => {
  const fresh = freshGuild();
  expect(fresh.cleared).toBe(0);
  expect(fresh.conquered).toEqual([]);

  const novice = noviceConqueredGuild();
  expect(leagueConquered(novice.cleared, LEAGUES[0]!)).toBe(true);
  expect(novice.chosen).toEqual([]);

  const all = allLeaguesConqueredGuild();
  expect(all.cleared).toBe(ARENA_MATCHES.length);
  for (const league of LEAGUES) expect(leagueConquered(all.cleared, league)).toBe(true);

  const casting = castingGuild();
  const parts = guildParts(casting);
  expect(parts.conditions).toContain('castingEnemy');
  const rank = memberRank(casting, 'archer-1');
  expect(rank).toBeGreaterThanOrEqual(3);
  expect(memberActions(parts, ROSTER['archer-1']!, rank)).toContain('interruptShot');
  expect(casting.rules['archer-1']?.[0]).toEqual({ when: { kind: 'castingEnemy' }, then: 'interruptShot' });
});
