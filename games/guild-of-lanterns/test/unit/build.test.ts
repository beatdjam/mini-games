import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { PARTY } from '../../src/data/classes.ts';
import { ENCOUNTERS } from '../../src/data/encounters.ts';
import { LEAGUES } from '../../src/data/leagues.ts';
import { ROSTER } from '../../src/data/roster.ts';
import type { ClassKind, Element, PartySlot, Row, Seat } from '../../src/data/types.ts';
import { memberSeat } from '../../src/logic/arena.ts';
import {
  allySeat,
  arenaMatchIntro,
  boardModel,
  buildHeading,
  buildPurpose,
  buildScreenParts,
  enemyPlacements,
  enemySeat,
  groupSlots,
  memberFirstRule,
  type BoardAllyInput,
  type BoardInput,
} from '../../src/ui/build/model.ts';
import { noviceConqueredGuild } from '../fixtures.ts';

function ally(
  index: number,
  classKind: ClassKind,
  row: Row,
  seat: Seat,
  elements: readonly Element[] = [],
): BoardAllyInput {
  const slot: PartySlot = { classKind, row, seat };
  return {
    slot,
    member: null,
    seat,
    reachRow: row,
    name: `member ${index + 1}`,
    elements,
    battleIndex: index,
    unavailable: null,
  };
}

function boardInput(overrides: Partial<BoardInput> = {}): BoardInput {
  return {
    allies: PARTY.map((slot, index) => ally(index, slot.classKind, slot.row, (slot.seat ?? index + 1) as Seat)),
    opponents: ENCOUNTERS.sky.enemies,
    reachMemberIndex: 0,
    reachAction: 'attack',
    reachWhen: { kind: 'nearestEnemy' },
    selectedEnemySeat: null,
    ...overrides,
  };
}

test('a member takes its arena seat, its dive seat or its place in the fixed party', () => {
  const arena = noviceConqueredGuild();
  const member = ROSTER['swordsman-1']!;
  const slot: PartySlot = { classKind: 'archer', row: 'back' };

  // The arena's own seat comes first; a dive's seat overrides it while the guild builds one.
  expect(allySeat(member, 0, { arena, dungeon: false, diveSeats: {} })).toBe(memberSeat(arena, member.id));
  expect(allySeat(member, 0, { arena, dungeon: true, diveSeats: { [member.id]: 6 } })).toBe(6);
  expect(allySeat(member, 0, { arena, dungeon: true, diveSeats: {} })).toBe(memberSeat(arena, member.id));

  // A trial slot carries no guild id: its own seat, or its place in the party.
  expect(allySeat(slot, 2, { arena, dungeon: false, diveSeats: {} })).toBe(3);
  expect(allySeat({ ...slot, seat: 5 }, 2, { arena, dungeon: false, diveSeats: {} })).toBe(5);

  // The board keeps the seats it is given.
  const model = boardModel(
    boardInput({
      allies: [ally(0, 'swordsman', 'front', 2), ally(1, 'archer', 'back', 4)],
    }),
  );
  expect(model.allies.map(token => token.seat)).toEqual([2, 4]);
});

test('a seated member who cannot go out keeps its seat with a mark and no battle place', () => {
  const unavailable = {
    ...ally(1, 'archer', 'back', 4),
    battleIndex: null,
    unavailable: t('guild.downed'),
  };
  const model = boardModel(boardInput({ allies: [ally(0, 'swordsman', 'front', 2), unavailable] }));
  expect(model.allies.map(token => [token.index, token.seat, token.unavailable])).toEqual([
    [0, 2, null],
    [-1, 4, t('guild.downed')],
  ]);
});

test('an enemy row places one token per enemy, keeps the numbered names and adds the count past the seats', () => {
  const sky = enemyPlacements(ENCOUNTERS.sky.enemies);
  expect(sky.map(placement => [placement.kind, enemySeat(placement.row, placement.slot)])).toEqual([
    ['golem', 2],
    ['harpy', 4],
    ['harpy', 6],
  ]);
  expect(sky.map(placement => placement.name)).toEqual([
    t('enemy.golem'),
    t('board.enemyNumbered', { name: t('enemy.harpy'), n: 1 }),
    t('board.enemyNumbered', { name: t('enemy.harpy'), n: 2 }),
  ]);
  expect(sky.map(placement => placement.count)).toEqual([1, 1, 1]);

  // Six in the front row sit as two groups, each with its count.
  const field = enemyPlacements(ENCOUNTERS.field.enemies);
  expect(field.map(placement => [placement.kind, placement.count, placement.slot])).toEqual([
    ['grunt', 4, 1],
    ['wolf', 2, 3],
  ]);

  expect(groupSlots(0)).toEqual([]);
  expect(groupSlots(1)).toEqual([2]);
  expect(groupSlots(2)).toEqual([1, 3]);
  expect(groupSlots(3)).toEqual([1, 2, 3]);
});

test('the board marks what the picked member reaches and points at the enemy its first rule picks', () => {
  const first = memberFirstRule(
    [[{ when: { kind: 'nearestEnemy' }, then: 'attack' }], [{ when: { kind: 'flyingEnemy' }, then: 'attack' }]],
    1,
  );
  expect(first).toEqual({ action: 'attack', when: { kind: 'flyingEnemy' } });
  expect(memberFirstRule([], 0)).toEqual({ action: 'attack', when: { kind: 'nearestEnemy' } });

  const nearest = boardModel(boardInput());
  expect(nearest.enemies.map(token => [token.kind, token.reach, token.arrow])).toEqual([
    ['golem', 'reach', true],
    ['harpy', 'air', false],
    ['harpy', 'air', false],
  ]);

  // A rule that picks a flying enemy points at the first harpy; the arrow follows the rule, not the nearest enemy.
  const flying = boardModel(boardInput({ reachMemberIndex: 2, reachWhen: { kind: 'flyingEnemy' } }));
  expect(flying.reachFromIndex).toBe(2);
  expect(flying.enemies.every(token => token.reach === 'reach')).toBe(true);
  expect(flying.enemies.filter(token => token.arrow).map(token => token.kind)).toEqual(['harpy']);

  // An ally rule finds no enemy token to point at, and the picked enemy stays marked for its explanation.
  const self = boardModel(
    boardInput({ reachWhen: { kind: 'alwaysSelf' }, reachAction: 'guard', selectedEnemySeat: 5 }),
  );
  expect(self.enemies.some(token => token.arrow)).toBe(false);
  expect(self.selectedEnemySeat).toBe(5);
});

test('the build heading names the league match, the trial, the dive or the guild dive', () => {
  expect(
    buildHeading({
      mode: 'league',
      league: LEAGUES[0]!,
      matchIndex: 0,
      dungeonId: 'forest',
      encounter: 'field',
    }),
  ).toBe(t('arena.matchHeading', { league: t('league.novice'), n: 1, name: t('arena.match.yard') }));
  expect(buildHeading({ mode: 'trial', league: null, matchIndex: 0, dungeonId: 'forest', encounter: 'brute' })).toBe(
    t('battle.trialHeading', { encounter: t('encounter.brute') }),
  );
  expect(buildHeading({ mode: 'dive', league: null, matchIndex: 0, dungeonId: 'forest', encounter: 'field' })).toBe(
    t('battle.diveHeading', { dungeon: t('dungeon.forest') }),
  );
  expect(buildHeading({ mode: 'dungeon', league: null, matchIndex: 0, dungeonId: 'forest', encounter: 'field' })).toBe(
    t('dive.departHeading', { dungeon: t('dungeon.forest') }),
  );
});

test('a league match has its line and trait, and the trial or the dungeon has none', () => {
  expect(arenaMatchIntro(0)).toEqual({
    line: t('arena.match.yard.line'),
    trait: t('arena.match.yard.trait'),
  });
  expect(arenaMatchIntro(-1)).toBeNull();
  expect(arenaMatchIntro(ARENA_MATCHES.length)).toBeNull();
});

test('the build screen keeps only the top row and the main button apart', () => {
  const league = LEAGUES[0]!;
  const arena = buildScreenParts({
    mode: 'league',
    league,
    matchIndex: 0,
    dungeonId: 'forest',
    encounter: 'field',
  });
  expect(arena.heading).toBe(t('arena.matchPurpose', { league: t('league.novice'), n: 1 }));
  expect(arena.primary).toBe(t('arena.fight'));
  expect(arena.back).toBe(t('guild.backToLeague'));
  expect(arena).toMatchObject({ floors: false, picks: false, selects: 'none', retreat: false, arena: true });

  const dungeon = buildScreenParts({
    mode: 'dungeon',
    league: null,
    matchIndex: 0,
    dungeonId: 'forest',
    encounter: 'field',
  });
  expect(dungeon.heading).toBe(t('dive.departHeading', { dungeon: t('dungeon.forest') }));
  expect(dungeon.primary).toBe(t('battle.dive'));
  expect(dungeon.back).toBe(t('guild.back'));
  expect(dungeon).toMatchObject({ floors: true, picks: true, selects: 'none', retreat: true, arena: false });

  // The trial keeps every picker, and its dive keeps the dungeon, the level and the preset but not the encounter.
  expect(
    buildScreenParts({ mode: 'trial', league: null, matchIndex: 0, dungeonId: 'forest', encounter: 'field' }).selects,
  ).toBe('all');
  expect(
    buildScreenParts({ mode: 'dive', league: null, matchIndex: 0, dungeonId: 'forest', encounter: 'field' }),
  ).toMatchObject({ selects: 'dive', floors: true, picks: false, retreat: true, primary: t('battle.dive') });

  // The purpose is the match's league and place; the longer heading keeps the match's own name.
  expect(buildPurpose({ mode: 'league', league, matchIndex: 0, dungeonId: 'forest', encounter: 'field' })).toBe(
    t('arena.matchPurpose', { league: t('league.novice'), n: 1 }),
  );
});
