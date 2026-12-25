import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import {
  allLeaguesConqueredGuild,
  freshGuild,
  hordeConqueredGuild,
  noviceConqueredBeforeBossGuild,
} from '../fixtures.ts';
import { FACILITY_TUNE } from '../../src/data/guild.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { rescueCost } from '../../src/logic/arena.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import {
  companionLevels,
  growLevels,
  homeCards,
  homeDungeon,
  homeEntries,
  type HomeCard,
} from '../../src/ui/screens/home.ts';

function cardText(card: HomeCard): string[] {
  return [card.tag, card.title, card.meta, card.go];
}

test('a new guild has the next match and the companions', () => {
  const arena = freshGuild();
  const cards = homeCards(arena, null);
  expect(cards.map(card => card.kind)).toEqual(['match', 'member']);
  expect(cards[0]!.title).toBe(t('arena.match.yard'));
  expect(cards[0]!.meta).toBe(t('guild.enemyLevelOne', { n: 3 }));
  expect(cards[0]!.target).toEqual({ kind: 'match', league: 'novice', match: 0 });
  expect(cards[1]!.tag).toBe(t('home.companions'));
  expect(cards[1]!.title).toBe(t('home.companionCount', { n: companionLevels(arena).length }));
  expect(cards[1]!.meta).toBe(t('home.companionLevelOne', { n: 5, cap: 5 }));
  expect(cards[1]!.target).toEqual({ kind: 'roster' });
  expect(homeEntries(arena)).toEqual([
    { tab: 'leagues', tag: t('home.arena'), name: t('league.novice'), meta: t('arena.match.yard') },
    {
      tab: 'dungeons',
      tag: t('home.dungeon'),
      name: t('dungeon.forest'),
      meta: t('guild.dungeonLocked', { league: t('league.novice') }),
    },
  ]);
});

test('the dungeon way in shows the floors and level once a dungeon is open', () => {
  const arena = hordeConqueredGuild();
  expect(homeEntries(arena)[1]).toEqual({
    tab: 'dungeons',
    tag: t('home.dungeon'),
    name: t('dungeon.cave'),
    meta: t('home.dungeonMeta', { floors: 6, n: 10 }),
  });
});

test('stranded, next match, companions and the debt come in that order', () => {
  const arena = hordeConqueredGuild();
  arena.stranded = {
    'archer-2': { dungeon: 'forest', floor: 3, left: 2 },
    'cleric-1': { dungeon: 'forest', floor: 3, left: 2 },
  };
  arena.money = -40;
  const cards = homeCards(arena, null);
  expect(cards.map(card => card.kind)).toEqual(['rescue', 'match', 'member', 'debt']);
  expect(cards[0]!.title).toBe(
    t('home.rescueTitle', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 3 }),
      n: 2,
    }),
  );
  expect(cards[0]!.meta).toBe(t('home.rescueMeta', { n: 2 }));
  expect(cards[0]!.target).toEqual({ kind: 'dungeon', dungeon: 'forest', rescueFloor: 3 });
  expect(cards[0]!.actions).toEqual([
    {
      id: 'self',
      go: t('guild.rescueSelfGo'),
      target: { kind: 'dungeon', dungeon: 'forest', rescueFloor: 3 },
      disabled: false,
      reason: null,
    },
    {
      id: 'order',
      go: t('guild.rescueOrderGo', { n: rescueCost('forest', 3, 2) }),
      target: { kind: 'reception' },
      disabled: false,
      reason: null,
    },
  ]);
  expect(cards[1]!.title).toBe(t('arena.match.crypt'));
  expect(cards[1]!.meta).toBe(t('guild.enemyLevelOne', { n: 14 }));
  expect(cards[1]!.target).toEqual({ kind: 'match', league: 'crypt', match: 7 });
  expect(cards[2]!.target).toEqual({ kind: 'roster' });
  expect(cards[3]!.tag).toBe(t('home.debt'));
  expect(cards[3]!.title).toBe('40');
  expect(cards[3]!.target).toEqual({ kind: 'reception' });
});

test('the stranded groups come soonest first and every group keeps a card', () => {
  const arena = hordeConqueredGuild();
  arena.stranded = {
    'archer-2': { dungeon: 'cave', floor: 2, left: 1 },
    'cleric-1': { dungeon: 'forest', floor: 4, left: 3 },
    'swordsman-2': { dungeon: 'forest', floor: 4, left: 3 },
  };
  const cards = homeCards(arena, null);
  expect(cards.map(card => card.kind)).toEqual(['rescue', 'rescue', 'match', 'member']);
  expect(cards[0]!.title).toBe(
    t('home.rescueTitle', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.cave'), floor: 2 }),
      n: 1,
    }),
  );
  expect(cards[1]!.title).toBe(
    t('home.rescueTitle', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 4 }),
      n: 2,
    }),
  );
  expect(cards[1]!.meta).toBe(t('home.rescueMeta', { n: 3 }));
});

test('a dive still out gets a card that opens the dungeons tab', () => {
  const arena = allLeaguesConqueredGuild();
  arena.dives = [
    {
      dungeon: 'forest',
      floorIndex: 2,
      seed: 0,
      members: [],
      rules: {},
      fallbacks: {},
      retreat: [{ when: { kind: 'never' } }],
      records: [],
      depth: 2,
      end: null,
      exp: 0,
      money: 0,
      materials: 0,
    },
  ];
  const card = homeCards(arena).find(item => item.kind === 'dive');
  expect(card).toBeDefined();
  expect(card?.title).toBe(
    t('home.diveTitle', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 3 }),
    }),
  );
  expect(card?.target).toEqual({ kind: 'dungeons' });
});

test('a stranded card cannot go by itself when nobody is left to send, and says why', () => {
  const arena = allLeaguesConqueredGuild();
  arena.roster = ['swordsman-1', 'archer-1'];
  arena.arenaParty.members = [...arena.roster];
  arena.stranded = {
    'swordsman-1': { dungeon: 'forest', floor: 3, left: 2 },
    'archer-1': { dungeon: 'forest', floor: 3, left: 2 },
  };
  const card = homeCards(arena, null).find(item => item.kind === 'rescue')!;
  expect(card.actions![0]).toMatchObject({ id: 'self', disabled: true, reason: t('reason.noRescueMembers') });
  expect(card.actions![1]).toMatchObject({ id: 'order', disabled: false, reason: null });
});

test('a guild past every league shows only the companions', () => {
  const arena = allLeaguesConqueredGuild();
  const cards = homeCards(arena);
  expect(cards.map(card => card.kind)).toEqual(['member']);
  expect(cards[0]!.target).toEqual({ kind: 'roster' });
  expect(homeDungeon(arena, 30)).toBe('catacomb');
  expect(homeEntries(arena)[0]).toMatchObject({ tab: 'leagues', meta: t('guild.clear.title') });
});

test('a seated member who cannot go out does not count as one to grow', () => {
  const arena = allLeaguesConqueredGuild();
  const before = growLevels(arena).length;
  expect(before).toBeGreaterThan(1);
  arena.downed.push(arena.arenaParty.members[0]!);
  arena.stranded[arena.arenaParty.members[1]!] = { dungeon: 'forest', floor: 3, left: 2 };
  expect(growLevels(arena).length).toBe(before - 2);
});

test('the board states facts without telling the player to grow', () => {
  const arena = hordeConqueredGuild();
  arena.stranded = { 'archer-2': { dungeon: 'forest', floor: 3, left: 2 } };
  arena.money = -40;
  for (const card of homeCards(arena)) {
    for (const text of cardText(card)) {
      expect(text).not.toContain('育てる');
      expect(text).not.toContain('上限まで');
    }
  }
});

test('the training hall notice shows once when the hall opens', () => {
  const arena = allLeaguesConqueredGuild();
  arena.trainingNoticeSeen = false;
  for (const id of arena.roster) arena.memberExp[id] = experienceForLevel(10);
  expect(homeCards(arena).some(card => card.kind === 'training')).toBe(false);

  arena.memberExp[arena.roster[0]!] = experienceForLevel(GROWTH_TUNE.maxLevel);
  const cards = homeCards(arena);
  const notice = cards.find(card => card.kind === 'training');
  const cost = FACILITY_TUNE.training.costs[0]!;
  expect(cards[0]).toBe(notice);
  expect(notice?.title).toBe(t('home.trainingTitle'));
  expect(notice?.meta).toBe(
    `${t('dive.money', { n: cost.money })}${t('builder.memberMetaSep')}${t('dive.materials', { n: cost.materials })}`,
  );
  expect(notice?.target).toEqual({ kind: 'facilities' });

  arena.trainingNoticeSeen = true;
  expect(homeCards(arena).some(card => card.kind === 'training')).toBe(false);
});

test('the companion card counts the whole guild but the retired, the teachers and the apprentices', () => {
  const arena = hordeConqueredGuild();
  const all = companionLevels(arena).length;
  const [away, teacher] = arena.roster;
  arena.stranded = { [away!]: { dungeon: 'forest', floor: 3, left: 2 } };
  expect(companionLevels(arena)).toHaveLength(all);
  arena.teachers = [teacher!];
  expect(companionLevels(arena)).toHaveLength(all - 1);
  const card = homeCards(arena).find(item => item.kind === 'member')!;
  expect(card.title).toBe(t('home.companionCount', { n: all - 1 }));
  for (const text of cardText(card)) expect(text).not.toContain('出場');
});

test('the next goal card names the forest lord and opens the forest while the horde league waits on its gate', () => {
  const arena = noviceConqueredBeforeBossGuild();
  const cards = homeCards(arena, null);
  const goal = cards.find(card => card.kind === 'match');
  expect(goal?.tag).toBe(t('home.nextGoal'));
  expect(goal?.title).toBe(t('enemy.forestLord'));
  expect(goal?.meta).toBe(t('home.bossGateOpen', { league: t('league.horde.short') }));
  expect(goal?.go).toBe(t('home.goDungeon', { dungeon: t('dungeon.forest') }));
  expect(goal?.target).toEqual({ kind: 'dungeon', dungeon: 'forest' });
});
