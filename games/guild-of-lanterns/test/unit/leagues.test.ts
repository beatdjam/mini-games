import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { LEAGUES, leagueRewardParts } from '../../src/data/leagues.ts';
import {
  allLeaguesConqueredGuild,
  freshGuild,
  noviceConqueredBeforeBossGuild,
  noviceConqueredGuild,
  noviceLastMatchGuild,
} from '../fixtures.ts';
import {
  arenaPartName,
  arenaRewardModel,
  leagueCardsModel,
  leagueMatchesModel,
  leagueNextMatch,
} from '../../src/ui/screens/leagues.ts';

test('the league cards mark the open, conquered and locked leagues', () => {
  const fresh = leagueCardsModel(freshGuild(), 'novice');
  expect(fresh.map(card => card.id)).toEqual(LEAGUES.map(league => league.id));
  expect(fresh.map(card => card.state)).toEqual(['open', 'locked', 'locked', 'locked']);
  expect(fresh.filter(card => card.selected).map(card => card.id)).toEqual(['novice']);
  expect(fresh[0]!.mark).toBe(t('guild.open'));
  expect(fresh[2]!.mark).toBe(t('guild.locked'));

  const afterNovice = leagueCardsModel(noviceConqueredGuild(), 'horde');
  expect(afterNovice.map(card => card.state)).toEqual(['conquered', 'open', 'locked', 'locked']);
  expect(afterNovice.filter(card => card.selected).map(card => card.id)).toEqual(['horde']);
  expect(afterNovice[0]!.mark).toBe(t('guild.conquered'));
  expect(afterNovice[1]!.mark).toBe(t('guild.open'));

  expect(leagueCardsModel(allLeaguesConqueredGuild(), 'deep').map(card => card.state)).toEqual([
    'conquered',
    'conquered',
    'conquered',
    'conquered',
  ]);
});

test('a league card lists its enemy faces in the arena order and its conquest reward', () => {
  const cards = leagueCardsModel(freshGuild(), 'novice');
  const novice = cards[0]!;
  expect(novice.foes.map(foe => foe.kind)).toEqual(['grunt', 'golem', 'harpy', 'shaman']);
  expect(novice.foes.map(foe => foe.alt)).toEqual(
    ['grunt', 'golem', 'harpy', 'shaman'].map(kind => t(`enemy.${kind}`)),
  );
  expect(novice.reward.recruit).not.toBeNull();
  expect(novice.reward.names).toBe(leagueRewardParts(LEAGUES[0]!).map(arenaPartName).join(t('guild.metaSep')));
  // The card names the enemies' level and the cap its conquest raises.
  expect(novice.enemyLevel).toBe(t('guild.enemyLevel', { min: 3, max: 5 }));
  expect(novice.capLine).toBe(t('guild.conquestCap', { n: 10 }));
  expect(cards[1]!.enemyLevel).toBe(t('guild.enemyLevel', { min: 8, max: 10 }));
  expect(cards[1]!.capLine).toBe(t('guild.conquestCap', { n: 15 }));
  // A conquered league has no cap left to raise, even though its enemies' level stays named.
  const conquered = leagueCardsModel(noviceConqueredGuild(), 'horde')[0]!;
  expect(conquered.capLine).toBeNull();
  expect(conquered.enemyLevel).toBe(t('guild.enemyLevel', { min: 3, max: 5 }));
  // A locked league keeps its kinds but leaves the faces unnamed.
  expect(cards[1]!.foes.every(foe => foe.alt === '')).toBe(true);
});

test('the next match is the first open match still to win', () => {
  expect(leagueNextMatch(freshGuild(), LEAGUES[0]!)).toBe(0);
  expect(leagueNextMatch(noviceLastMatchGuild(), LEAGUES[0]!)).toBe(2);
  expect(leagueNextMatch(noviceConqueredGuild(), LEAGUES[0]!)).toBeNull();
  expect(leagueNextMatch(noviceConqueredGuild(), LEAGUES[1]!)).toBe(3);
  expect(leagueNextMatch(allLeaguesConqueredGuild(), LEAGUES[3]!)).toBeNull();
});

test('the match list marks the won, open and locked matches and names the next one', () => {
  const model = leagueMatchesModel(noviceLastMatchGuild(), 'novice', true);
  expect(model).not.toBeNull();
  expect(model!.heading).toBe(t('guild.leagueProgress', { league: t('league.novice'), won: 2, total: 3 }));
  expect(model!.rows.map(row => row.position)).toEqual([0, 1, 2]);
  expect(model!.rows.filter(row => row.current).map(row => row.index)).toEqual([2]);
  expect(model!.rows[0]!.won).toBe(true);
  expect(model!.rows[2]!.mark).toBe(t('arena.open'));
  expect(model!.rows[2]!.trait).toBe(t('arena.match.healers.trait'));
  expect(model!.main).toEqual({ index: 2, label: t('guild.matchGo', { match: t('arena.match.healers') }) });
  expect(model!.confirming).toBe(true);
  expect(model!.hint).toBe(t('guild.leagueHint'));
});

test('a fresh match list locks the later matches and keeps the first one open', () => {
  const model = leagueMatchesModel(freshGuild(), 'novice', false);
  expect(model).not.toBeNull();
  expect(model!.rows[0]).toMatchObject({
    won: false,
    open: true,
    current: true,
    disabled: false,
    mark: t('arena.open'),
    trait: t('arena.match.yard.trait'),
    reward: null,
    lockReason: null,
  });
  expect(model!.rows[1]).toMatchObject({
    won: false,
    open: false,
    current: false,
    disabled: true,
    mark: t('arena.locked'),
    trait: null,
    lockReason: t('guild.matchLockedReason'),
  });
  expect(model!.main).toEqual({ index: 0, label: t('guild.matchGo', { match: t('arena.match.yard') }) });
});

test('a match list is empty without an open league', () => {
  expect(leagueMatchesModel(freshGuild(), null, false)).toBeNull();
  expect(leagueMatchesModel(freshGuild(), 'unknown', false)).toBeNull();
});

test('the build reward stays out when the chosen match carries no part', () => {
  expect(arenaRewardModel(freshGuild(), 0)).toBeNull();
  expect(arenaRewardModel(freshGuild(), -1)).toBeNull();
});

test('the horde league waits for the forest lord, and a locked card names the missing gate', () => {
  const waiting = noviceConqueredBeforeBossGuild();
  const locked = leagueCardsModel(waiting, 'horde');
  expect(locked.map(card => card.state)).toEqual(['conquered', 'locked', 'locked', 'locked']);
  expect(locked[1]!.lockReason).toBe(t('reason.leagueBossGate', { boss: t('enemy.forestLord') }));

  const opened = noviceConqueredGuild();
  const open = leagueCardsModel(opened, 'horde');
  expect(open.map(card => card.state)).toEqual(['conquered', 'open', 'locked', 'locked']);
  expect(open[1]!.lockReason).toBeNull();
});
