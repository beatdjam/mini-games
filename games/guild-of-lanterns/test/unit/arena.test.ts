import { expect, test } from 'vitest';
import { LANG } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import '../../src/i18n/en.ts';
import { ARENA_MATCHES, ARENA_WIN_TUNE } from '../../src/data/arena.ts';
import { actionAllowed, pairAllowed, type GambitRule } from '../../src/data/gambits.ts';
import { LEAGUES, leagueAlwaysParts, leagueMatchIndexes } from '../../src/data/leagues.ts';
import {
  CLASS_CONDITIONS,
  COMMON_CONDITIONS,
  PARTY_TUNE,
  ROSTER,
  ROSTER_ORDER,
  formationFrontMax,
  memberConditionKinds,
} from '../../src/data/roster.ts';
import {
  arenaMatchOpen,
  arenaMatchWon,
  arenaParts,
  deployedSlots,
  finishArenaMatch,
  firstOpenMatch,
  guildParts,
  leagueConquered,
  leagueOpen,
  memberActions,
  memberConditions,
  memberRank,
  memberRuleAllowed,
  memberSeat,
  memberSlotsFor,
  normalizeFormation,
  normalizeMemberRules,
  partySeats,
  rowMembers,
  setMemberSeat,
  startArenaBattle,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { arenaEnemyLevel } from '../../src/logic/growth.ts';
import { ARENA_SAVE_KEY, loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';
import { ARENA_SAVE_VERSION } from '../../src/logic/save/guild.ts';
import { stepBattle } from '../../src/logic/battle.ts';
import { freshGuild } from '../fixtures.ts';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

// The battle's side of the test: every enemy is down and the run is over.
function win(progress: GuildProgress, index: number): ReturnType<typeof finishArenaMatch> {
  const run = startArenaBattle(progress, index, 1);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  return finishArenaMatch(progress, index, run);
}

test('a win opens the next match and adds no shared condition', () => {
  const progress = freshGuild();
  const before = guildParts(progress).conditions;
  expect(arenaMatchOpen(progress.cleared, 0)).toBe(true);
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(false);

  const settle = win(progress, 0);

  expect(settle.won).toBe(true);
  expect(settle.advanced).toBe(true);
  expect(progress.cleared).toBe(1);
  expect(arenaMatchWon(progress.cleared, 0)).toBe(true);
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(true);
  expect(settle.rewards).toEqual([]);
  expect(guildParts(progress).conditions).toEqual(before);
});

test('a first win pays money for the enemy level, and a replay pays nothing', () => {
  const progress = freshGuild();
  const start = progress.money;
  const first = win(progress, 0);
  const paid = arenaEnemyLevel(0) * ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel;
  expect(first.moneyGained).toBe(paid);
  expect(progress.money).toBe(start + paid);
  expect(first.materialsGained).toBe(0);

  const replay = win(progress, 0);
  expect(replay.advanced).toBe(false);
  expect(replay.moneyGained).toBe(0);
  expect(progress.money).toBe(start + paid);

  const next = win(progress, 1);
  expect(next.moneyGained).toBe(arenaEnemyLevel(1) * ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel);
  expect(progress.money).toBe(start + paid + next.moneyGained);
});

test('the leagues cover every match once and open in order', () => {
  const indexes = LEAGUES.flatMap(league => leagueMatchIndexes(league));
  expect(indexes.slice().sort((a, b) => a - b)).toEqual(ARENA_MATCHES.map((_, index) => index));
  expect(new Set(indexes).size).toBe(ARENA_MATCHES.length);
  const progress = freshGuild();
  expect(leagueOpen(progress.cleared, LEAGUES[0]!, progress.bosses)).toBe(true);
  expect(leagueOpen(progress.cleared, LEAGUES[1]!, progress.bosses)).toBe(false);
});

test('winning every match of a league conquers it, opens the next one and brings a companion', () => {
  const progress = freshGuild();
  const first = LEAGUES[0]!;
  const indexes = leagueMatchIndexes(first);
  let last = win(progress, indexes[0]!);
  for (const index of indexes.slice(1)) last = win(progress, index);

  expect(leagueConquered(progress.cleared, first)).toBe(true);
  expect(progress.conquered).toContain(first.id);
  expect(progress.roster).toContain(first.recruit);
  expect(last.conquered.map(league => league.id)).toEqual([first.id]);
  expect(last.recruited.map(member => member.id)).toEqual([first.recruit]);
  // The next league also waits for the forest lord, so the novice conquest alone does not open it.
  expect(leagueOpen(progress.cleared, LEAGUES[1]!, progress.bosses)).toBe(false);
  progress.bosses.push('forestLord');
  expect(leagueOpen(progress.cleared, LEAGUES[1]!, progress.bosses)).toBe(true);
  // The seat opens but the fourth member waits on the bench until the player sends them out.
  expect(partySeats(progress.cleared)).toBe(PARTY_TUNE.seats + 1);
  expect(progress.arenaParty.members).toHaveLength(PARTY_TUNE.seats);

  // A replay of a conquered match brings nothing back.
  const replay = win(progress, indexes[0]!);
  expect(replay.advanced).toBe(false);
  expect(replay.recruited).toHaveLength(0);
});

test('the guild sends three at first, one of each class, and keeps the fourth on the bench', () => {
  const progress = freshGuild();
  expect(partySeats(progress.cleared)).toBe(PARTY_TUNE.seats);
  expect(progress.arenaParty.members).toHaveLength(PARTY_TUNE.seats);
  expect(progress.arenaParty.members).not.toContain('swordsman-2');
  expect(new Set(progress.arenaParty.members.map(id => ROSTER[id]!.classKind))).toEqual(
    new Set(['swordsman', 'archer', 'mage']),
  );
});

test('a novice conquest opens a fourth seat for the member on the bench', () => {
  const progress = freshGuild();
  for (const index of leagueMatchIndexes(LEAGUES[0]!)) win(progress, index);
  expect(partySeats(progress.cleared)).toBe(PARTY_TUNE.seats + 1);

  progress.arenaParty.members.push('swordsman-2');
  normalizeFormation(progress);
  expect(progress.arenaParty.members).toHaveLength(PARTY_TUNE.seats + 1);
});

test('a match leaves the rank alone, and a conquest opens the next rank', () => {
  const progress = freshGuild();
  expect(memberRank(progress, 'swordsman-1')).toBe(1);
  win(progress, leagueMatchIndexes(LEAGUES[0]!)[0]!);
  // Only a conquest moves the rank; a win on its own does not.
  expect(memberRank(progress, 'swordsman-1')).toBe(1);

  for (const index of leagueMatchIndexes(LEAGUES[0]!).slice(1)) win(progress, index);
  expect(progress.conquered).toHaveLength(1);
  expect(memberRank(progress, 'swordsman-1')).toBe(2);
  // The bench rises with the conquest too.
  expect(memberRank(progress, 'swordsman-2')).toBe(2);

  // A replay win leaves the rank where the conquest left it.
  win(progress, leagueMatchIndexes(LEAGUES[0]!)[0]!);
  expect(memberRank(progress, 'swordsman-1')).toBe(2);
});

test('a conquest returns the skills, rule slots and stat gain it opens', () => {
  const progress = freshGuild();
  // The horde league's matches are won; only the novice conquest is recorded yet.
  progress.cleared = 7;
  progress.conquered = ['novice'];
  progress.roster.push('cleric-1');
  const settle = win(progress, 6);
  expect(progress.conquered).toEqual(['novice', 'horde']);

  const lisa = settle.masteryUnlocks.find(unlock => unlock.member.id === 'swordsman-1');
  expect(lisa).toBeDefined();
  expect(lisa!.rank).toBe(3);
  expect(lisa!.actions).toContain('assault');
  expect(lisa!.slots).toBe(1);
  expect(lisa!.statGain).toBeGreaterThan(0);
  // A member whose table ends before the new rank still gains the slot and the stats.
  const noah = settle.masteryUnlocks.find(unlock => unlock.member.id === 'cleric-1');
  expect(noah).toBeDefined();
  expect(noah!.actions).toEqual([]);
  expect(noah!.slots).toBe(1);
  expect(noah!.statGain).toBeGreaterThan(0);
});

test('a mastery rank opens the member skill and the rule slot it names', () => {
  const parts = arenaParts(12);
  const ran = ROSTER['swordsman-1']!;
  expect(memberActions(parts, ran, 1)).toContain('heavyBlow');
  expect(memberActions(parts, ran, 1)).not.toContain('trip');
  expect(memberActions(parts, ran, 2)).toContain('trip');
  expect(memberSlotsFor(parts, ran, 2)).toBe(parts.slots);
  expect(memberSlotsFor(parts, ran, 3)).toBe(parts.slots + 1);
  expect(memberSlotsFor(parts, ran, 5)).toBe(parts.slots + 2);
});

test('a member reaches the last rank even when its skill table ends earlier', () => {
  const progress = freshGuild();
  progress.conquered = ['novice', 'horde', 'crypt', 'deep'];
  expect(memberRank(progress, 'swordsman-1')).toBe(5);
  expect(memberRank(progress, 'cleric-1')).toBe(5);
});

test('the guild save is written under its key with the current version', () => {
  store.clear();
  writeGuildProgress(freshGuild());
  expect(ARENA_SAVE_KEY).toBe('guild-of-lanterns/arena');
  const saved = JSON.parse(store.get(ARENA_SAVE_KEY) ?? '{}') as { v?: number; cleared?: number };
  expect(saved.v).toBe(ARENA_SAVE_VERSION);
  expect(saved.cleared).toBe(0);
});

test('a save from an older version starts from the beginning', () => {
  store.clear();
  store.set(
    ARENA_SAVE_KEY,
    JSON.stringify({
      v: 4,
      cleared: 3,
      roster: ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1', 'cleric-1'],
      party: ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1'],
      mastery: { 'swordsman-1': 28 },
      chosen: ['condition:enemyWeakTo', 'condition:toughEnemy'],
    }),
  );
  const loaded = loadGuildProgress();
  expect(loaded.cleared).toBe(0);
  expect(loaded.conquered).toEqual([]);
  expect(loaded.arenaParty.members).toEqual(['swordsman-1', 'archer-1', 'mage-1']);
  expect(memberRank(loaded, 'swordsman-1')).toBe(1);
});

test('the archive keeps its basic parts across leagues and leaves the class skills to mastery', () => {
  const progress = freshGuild();
  const indexes = LEAGUES.flatMap(league => leagueMatchIndexes(league));
  win(progress, indexes[0]!);
  win(progress, indexes[1]!);
  win(progress, indexes[2]!);
  const afterFirst = guildParts(progress);
  expect(afterFirst.conditions).toContain('flyingEnemy');
  expect(afterFirst.actions).toEqual(expect.arrayContaining(['attack', 'guard', 'moveFront', 'moveBack']));
  expect(afterFirst.actions).not.toContain('aoe');

  // Into the second league: the parts from the first are still there.
  win(progress, indexes[3]!);
  const afterSecond = guildParts(progress);
  expect(afterSecond.conditions).toEqual(expect.arrayContaining([...afterFirst.conditions]));
  expect(afterSecond.actions).toEqual(expect.arrayContaining([...afterFirst.actions]));
});

test('the archive starts with each member conditions, and a conquest adds no condition', () => {
  const progress = freshGuild();
  const parts = guildParts(progress);
  expect(parts.conditions).toEqual(expect.arrayContaining([...COMMON_CONDITIONS]));
  expect(parts.conditions).toContain('flyingEnemy');
  expect(parts.conditions).toContain('enemyCountAtLeast');
  expect(parts.conditions).toContain('frontAlly');

  for (const index of leagueMatchIndexes(LEAGUES[0]!)) win(progress, index);
  const after = guildParts(progress);
  expect(after.conditions).toEqual(expect.arrayContaining([...parts.conditions]));
});

test('a reopened league picks the first match still to win', () => {
  const novice = LEAGUES[0]!;
  const horde = LEAGUES[1]!;
  expect(firstOpenMatch(0, novice.id)).toBe(0);
  expect(firstOpenMatch(1, novice.id)).toBe(1);
  expect(firstOpenMatch(2, novice.id)).toBe(2);
  // A conquered league opens at its first match.
  expect(firstOpenMatch(3, novice.id)).toBe(0);
  expect(firstOpenMatch(4, horde.id)).toBe(4);
  expect(firstOpenMatch(7, horde.id)).toBe(3);
});

test('a temperament keeps its denied parts out of that member rules', () => {
  const parts = arenaParts(12);
  const cautious = ROSTER['swordsman-2']!;
  const brave = ROSTER['swordsman-1']!;
  expect(memberSlotsFor(parts, cautious)).toBe(parts.slots + 1);
  expect(memberSlotsFor(parts, brave)).toBe(parts.slots);
  expect(memberSlotsFor(parts, cautious, 3)).toBe(parts.slots + 2);
  expect(memberSlotsFor(parts, cautious, 5)).toBe(parts.slots + 3);

  const heavy: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'heavyBlow' };
  expect(memberActions(parts, cautious, 2)).not.toContain('heavyBlow');
  expect(memberActions(parts, cautious, 2)).not.toContain('assault');
  expect(memberActions(parts, brave, 2)).toContain('heavyBlow');
  expect(memberRuleAllowed(parts, cautious, heavy, 2)).toBe(false);
  expect(memberRuleAllowed(parts, brave, heavy, 2)).toBe(true);

  const cover: GambitRule = { when: { kind: 'frontAlly' }, then: 'coverFront' };
  expect(memberRuleAllowed(parts, brave, cover, 2)).toBe(false);
  expect(memberRuleAllowed(parts, cautious, cover, 2)).toBe(true);

  // A denied row is dropped and a short list fills with the plain attack.
  expect(normalizeMemberRules([heavy], parts, cautious, 2)[0]).toEqual({
    when: { kind: 'nearestEnemy' },
    then: 'attack',
  });
  expect(normalizeMemberRules([heavy], parts, brave, 2)[0]).toEqual(heavy);
});

test('a mage casts only the attributes its member table names', () => {
  const parts = arenaParts(15);
  const mio = ROSTER['mage-1']!;
  const sera = ROSTER['mage-2']!;
  const archer = ROSTER['archer-1']!;
  expect(memberActions(parts, mio, 2)).toContain('fireAttack');
  expect(memberActions(parts, mio, 2)).not.toContain('lightAttack');
  expect(memberActions(parts, sera, 4)).toContain('lightAttack');
  expect(memberActions(parts, sera, 4)).not.toContain('fireAttack');

  const windForMio: GambitRule = { when: { kind: 'enemyWeakTo', element: 'wind' }, then: 'fireAttack' };
  const fireForMio: GambitRule = { when: { kind: 'enemyWeakTo', element: 'fire' }, then: 'fireAttack' };
  expect(memberRuleAllowed(parts, mio, windForMio, 2)).toBe(false);
  expect(memberRuleAllowed(parts, mio, fireForMio, 2)).toBe(true);

  // Only a mage carries the attribute selector, so another class cannot use it even with an element it could name.
  const lightForArcher: GambitRule = { when: { kind: 'enemyWeakTo', element: 'light' }, then: 'attack' };
  expect(memberRuleAllowed(parts, archer, lightForArcher)).toBe(false);

  // A row for a missing attribute is dropped and the list fills with the plain attack.
  expect(normalizeMemberRules([windForMio], parts, mio, 2)).not.toContainEqual(windForMio);
});

test('the cleared count, the leagues and each member rules are saved and read back', () => {
  const progress = freshGuild();
  progress.cleared = 4;
  progress.conquered = ['novice'];
  progress.roster = ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1', 'cleric-1', 'archer-2'];
  progress.arenaParty.members = ['swordsman-1', 'swordsman-2', 'archer-1', 'archer-2'];
  progress.rules = {
    'swordsman-1': normalizeMemberRules([], arenaParts(progress.cleared), ROSTER['swordsman-1']!),
    'swordsman-2': normalizeMemberRules([], arenaParts(progress.cleared), ROSTER['swordsman-2']!),
    'archer-1': normalizeMemberRules(
      [{ when: { kind: 'flyingEnemy' }, then: 'attack' }],
      arenaParts(progress.cleared),
      ROSTER['archer-1']!,
    ),
    'mage-1': normalizeMemberRules([], arenaParts(progress.cleared), ROSTER['mage-1']!),
    'archer-2': normalizeMemberRules([], arenaParts(progress.cleared), ROSTER['archer-2']!),
  };
  writeGuildProgress(progress);

  const loaded = loadGuildProgress();
  expect(loaded.cleared).toBe(4);
  expect(loaded.conquered).toEqual(['novice']);
  expect(loaded.roster).toEqual(progress.roster);
  expect(loaded.arenaParty.members).toEqual(progress.arenaParty.members);
  expect(loaded.rules['archer-1']).toEqual(progress.rules['archer-1']);
  expect(memberRank(loaded, 'swordsman-1')).toBe(2);
  expect(guildParts(loaded).slots).toBe(3);
});

test('the folded how-to and the clear record are saved and read back', () => {
  store.clear();
  const fresh = loadGuildProgress();
  expect(fresh.introClosed).toBe(false);
  expect(fresh.clearSeen).toBe(false);

  fresh.introClosed = true;
  fresh.clearSeen = true;
  writeGuildProgress(fresh);
  const loaded = loadGuildProgress();
  expect(loaded.introClosed).toBe(true);
  expect(loaded.clearSeen).toBe(true);
});

test('an old arena save starts from the beginning instead of rebuilding', () => {
  store.clear();
  store.set(
    ARENA_SAVE_KEY,
    JSON.stringify({
      v: 1,
      cleared: 3,
      rules: [
        [{ when: { kind: 'selfHpBelow', pct: 30 }, then: 'guard' }],
        [{ when: { kind: 'flyingEnemy' }, then: 'attack' }],
        [{ when: { kind: 'nearestEnemy' }, then: 'attack' }],
      ],
      fresh: ['condition:flyingExists', 'action:attackFlying'],
    }),
  );
  const loaded = loadGuildProgress();
  expect(loaded.cleared).toBe(0);
  expect(loaded.conquered).toEqual([]);
  expect(loaded.roster).toEqual(['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1']);
  expect(loaded.fresh).toEqual([]);
  expect(loaded.arenaParty.members).toHaveLength(PARTY_TUNE.seats);
});

// Each reward part comes with one way to use it, made only of the parts the player holds after that win. A class
// skill in an example now comes from the member's mastery rather than the archive.
test('every reward part has a usage example from the parts held at that point', () => {
  ARENA_MATCHES.forEach((match, index) => {
    const parts = arenaParts(index + 1);
    for (const part of match.reward) {
      const example = part.example;
      expect(['slots', 'seats', 'ally']).toContain(part.kind);
      if (part.kind === 'condition') expect(parts.conditions).toContain(example.condition);
      if (part.kind === 'action') expect(parts.actions).toContain(example.action);
      expect(actionAllowed(example.classKind, example.action)).toBe(true);
      expect(pairAllowed(example.condition, example.action)).toBe(true);
    }
  });
});

test('every arena match carries its line and trait in both languages', () => {
  expect(ARENA_MATCHES).toHaveLength(15);
  for (const match of ARENA_MATCHES) {
    for (const code of ['ja', 'en']) {
      for (const field of ['line', 'trait']) {
        const key = `arena.match.${match.id}.${field}`;
        expect(LANG[code]?.ui[key], key).toBeTruthy();
      }
    }
  }
});

test('a match win adds no condition, and a new member brings its own conditions into the archive', () => {
  const progress = freshGuild();
  const start = guildParts(progress).conditions.slice();
  expect(start).not.toContain('allyHpBelow');

  win(progress, leagueMatchIndexes(LEAGUES[0]!)[0]!);
  expect(guildParts(progress).conditions).toEqual(start);
  win(progress, leagueMatchIndexes(LEAGUES[0]!)[1]!);
  expect(guildParts(progress).conditions).toEqual(start);

  win(progress, leagueMatchIndexes(LEAGUES[0]!)[2]!);
  const afterConquest = guildParts(progress);
  expect(progress.roster).toContain('cleric-1');
  expect(afterConquest.conditions).toContain('allyHpBelow');
  expect(afterConquest.conditions).toEqual(expect.arrayContaining(start));
  for (const action of ['heavyBlow', 'trip', 'aoe', 'interruptShot', 'slowArrow']) {
    expect(afterConquest.actions).not.toContain(action);
  }

  // A win in the next league adds no condition or action, and the conquest's slots stay.
  win(progress, leagueMatchIndexes(LEAGUES[1]!)[0]!);
  const afterHordeMatch = guildParts(progress);
  expect(afterHordeMatch.conditions).toEqual(afterConquest.conditions);
  expect(afterHordeMatch.actions).toEqual(afterConquest.actions);
  expect(afterHordeMatch.slots).toBe(afterConquest.slots);
});

test('the arena rewards carry rule slots, seats and allies but no conditions', () => {
  for (const match of ARENA_MATCHES) {
    for (const part of match.reward) expect(['slots', 'seats', 'ally']).toContain(part.kind);
  }
  for (const league of LEAGUES) {
    for (const part of leagueAlwaysParts(league)) expect(['slots', 'seats', 'ally']).toContain(part.kind);
  }
});

test('each member carries the common, class and character conditions from the start', () => {
  const parts = arenaParts(15);
  for (const id of ROSTER_ORDER) {
    const member = ROSTER[id]!;
    const expected = [...COMMON_CONDITIONS, ...CLASS_CONDITIONS[member.classKind], member.condition];
    expect(memberConditionKinds(member)).toEqual([...new Set(expected)]);
    // At rank 4 every member has an action that pairs with the conditions it carries.
    expect(memberConditions(parts, member, 4)).toEqual([...new Set(expected)]);
  }
  // The action pairing still hides a condition the member cannot use yet.
  expect(memberConditions(parts, ROSTER['mage-1']!, 1)).not.toContain('frontAlly');
});

test('the front row stays between its fewest and its most', () => {
  const progress = freshGuild();
  // With three seats the front row starts with the swordsman and holds at most two.
  expect(rowMembers(progress, 'front')).toHaveLength(1);
  const frontMax = formationFrontMax(partySeats(progress.cleared));
  expect(frontMax).toBe(2);

  // The last front member cannot step back.
  expect(setMemberSeat(progress, 'swordsman-1', 6)).toBe(false);

  // A second member fits; a third is refused.
  expect(setMemberSeat(progress, 'archer-1', 2)).toBe(true);
  expect(rowMembers(progress, 'front')).toHaveLength(frontMax);
  expect(setMemberSeat(progress, 'mage-1', 3)).toBe(false);

  // A seat already taken swaps its two members.
  expect(setMemberSeat(progress, 'archer-1', 1)).toBe(true);
  expect(memberSeat(progress, 'archer-1')).toBe(1);
  expect(memberSeat(progress, 'swordsman-1')).toBe(2);
  expect(new Set(progress.arenaParty.members.map(id => memberSeat(progress, id))).size).toBe(
    progress.arenaParty.members.length,
  );
});

test('a formation outside the bounds is pulled back to the nearest seats that hold', () => {
  const progress = freshGuild();
  progress.arenaParty.seats['swordsman-1'] = 4;
  progress.arenaParty.seats['archer-1'] = 5;
  progress.arenaParty.seats['mage-1'] = 6;
  normalizeFormation(progress);
  expect(rowMembers(progress, 'front')).toHaveLength(1);

  progress.arenaParty.seats['swordsman-1'] = 1;
  progress.arenaParty.seats['archer-1'] = 2;
  progress.arenaParty.seats['mage-1'] = 3;
  normalizeFormation(progress);
  expect(rowMembers(progress, 'front')).toHaveLength(formationFrontMax(partySeats(progress.cleared)));
});

test('a member moves to an empty seat or swaps with the member already there', () => {
  const progress = freshGuild();
  expect(setMemberSeat(progress, 'mage-1', 2)).toBe(true);
  expect(rowMembers(progress, 'front')).toEqual(['swordsman-1', 'mage-1']);
  expect(setMemberSeat(progress, 'mage-1', 1)).toBe(true);
  expect(rowMembers(progress, 'front')).toEqual(['mage-1', 'swordsman-1']);
  expect(memberSeat(progress, 'swordsman-1')).toBe(2);
});

test('the formation seats are saved and read back', () => {
  const progress = freshGuild();
  expect(setMemberSeat(progress, 'archer-1', 2)).toBe(true);
  writeGuildProgress(progress);

  const loaded = loadGuildProgress();
  expect(loaded.arenaParty.members).toEqual(progress.arenaParty.members);
  expect(loaded.arenaParty.seats).toEqual(progress.arenaParty.seats);
  expect(deployedSlots(loaded)).toEqual(deployedSlots(progress));
  expect(memberSeat(loaded, 'archer-1')).toBe(2);
});

test('a swordsman in the back row does no damage, and the lowest seat takes the enemy aim', () => {
  const progress = freshGuild();
  // The archer takes the second front seat, then the swordsman swaps back, so the archer leads the front row.
  expect(setMemberSeat(progress, 'archer-1', 2)).toBe(true);
  expect(setMemberSeat(progress, 'swordsman-1', 4)).toBe(true);

  const run = startArenaBattle(progress, 0, 1);
  const leader = run.allies[0]!;
  expect(leader.id).toBe('archer-0');
  expect(leader.seat).toBe(2);
  const back = run.allies.find(ally => ally.classKind === 'swordsman' && ally.row === 'back');
  expect(back).toBeTruthy();

  let backBlocked = false;
  let enemyTarget: string | null = null;
  while (!run.done && (!backBlocked || !enemyTarget)) {
    for (const ally of run.allies) ally.gauge = run.tune.gaugeMax;
    for (const enemy of run.enemies) enemy.gauge = run.tune.gaugeMax;
    stepBattle(run);
    for (const event of run.events) {
      if (event.actorId === back!.id && event.action === 'attack') {
        // No enemy is in the back swordsman's reach, so the fixed last row has no one to hit.
        backBlocked = event.fallback === true && event.targets.length === 0;
      }
      if (!enemyTarget && (event.action === 'enemyAttack' || event.action === 'enemyArea')) {
        enemyTarget = event.targets[0]?.id ?? null;
      }
    }
  }
  expect(backBlocked).toBe(true);
  expect(enemyTarget).toBe(leader.id);
});
