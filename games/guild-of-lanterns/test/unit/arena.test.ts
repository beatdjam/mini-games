import { expect, test } from 'vitest';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { actionAllowed, pairAllowed, type GambitRule } from '../../src/data/gambits.ts';
import { LEAGUES, leagueMatchIndexes, matchGrantsReward } from '../../src/data/leagues.ts';
import { PARTY_TUNE, ROSTER, formationFrontMax } from '../../src/data/roster.ts';
import {
  arenaMatchOpen,
  arenaMatchWon,
  arenaParts,
  chooseLeagueReward,
  createGuildProgress,
  deployedSlots,
  finishArenaMatch,
  firstOpenMatch,
  guildParts,
  leagueConquered,
  leagueOpen,
  memberActions,
  memberMasteryPoints,
  memberRank,
  memberRow,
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
import { ARENA_SAVE_KEY, loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';
import { stepBattle } from '../../src/logic/battle.ts';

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

test('a win opens the next match and adds the reward parts', () => {
  const progress = createGuildProgress();
  expect(arenaMatchOpen(progress.cleared, 0)).toBe(true);
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(false);

  const settle = win(progress, 0);

  expect(settle.won).toBe(true);
  expect(settle.advanced).toBe(true);
  expect(progress.cleared).toBe(1);
  expect(arenaMatchWon(progress.cleared, 0)).toBe(true);
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(true);
  expect(guildParts(progress).conditions).toContain('flyingEnemy');
});

test('the leagues cover every match once and open in order', () => {
  const indexes = LEAGUES.flatMap(league => leagueMatchIndexes(league));
  expect(indexes.slice().sort((a, b) => a - b)).toEqual(ARENA_MATCHES.map((_, index) => index));
  expect(new Set(indexes).size).toBe(ARENA_MATCHES.length);
  const progress = createGuildProgress();
  expect(leagueOpen(progress.cleared, LEAGUES[0]!)).toBe(true);
  expect(leagueOpen(progress.cleared, LEAGUES[1]!)).toBe(false);
});

test('winning every match of a league conquers it, opens the next one and brings a companion', () => {
  const progress = createGuildProgress();
  const first = LEAGUES[0]!;
  const indexes = leagueMatchIndexes(first);
  let last = win(progress, indexes[0]!);
  for (const index of indexes.slice(1)) last = win(progress, index);

  expect(leagueConquered(progress.cleared, first)).toBe(true);
  expect(progress.conquered).toContain(first.id);
  expect(progress.roster).toContain(first.recruit);
  expect(last.conquered.map(league => league.id)).toEqual([first.id]);
  expect(last.recruited.map(member => member.id)).toEqual([first.recruit]);
  expect(leagueOpen(progress.cleared, LEAGUES[1]!)).toBe(true);
  // The seat opens but the fourth member waits on the bench until the player sends them out.
  expect(partySeats(progress.cleared)).toBe(PARTY_TUNE.seats + 1);
  expect(progress.party).toHaveLength(PARTY_TUNE.seats);

  // A replay of a conquered match brings nothing back.
  const replay = win(progress, indexes[0]!);
  expect(replay.advanced).toBe(false);
  expect(replay.recruited).toHaveLength(0);
});

test('the guild sends three at first, one of each class, and keeps the fourth on the bench', () => {
  const progress = createGuildProgress();
  expect(partySeats(progress.cleared)).toBe(PARTY_TUNE.seats);
  expect(progress.party).toHaveLength(PARTY_TUNE.seats);
  expect(progress.party).not.toContain('swordsman-2');
  expect(new Set(progress.party.map(id => ROSTER[id]!.classKind))).toEqual(new Set(['swordsman', 'archer', 'mage']));
});

test('a novice conquest opens a fourth seat for the member on the bench', () => {
  const progress = createGuildProgress();
  for (const index of leagueMatchIndexes(LEAGUES[0]!)) win(progress, index);
  expect(partySeats(progress.cleared)).toBe(PARTY_TUNE.seats + 1);

  progress.party.push('swordsman-2');
  normalizeFormation(progress);
  expect(progress.party).toHaveLength(PARTY_TUNE.seats + 1);
});

test('a match raises the mastery of the players, and a conquest moves the bench', () => {
  const progress = createGuildProgress();
  expect(memberMasteryPoints(progress, 'swordsman-1')).toBe(0);
  win(progress, leagueMatchIndexes(LEAGUES[0]!)[0]!);
  expect(memberMasteryPoints(progress, 'swordsman-1')).toBe(4);
  // The league cap holds the rank at 1 until the first conquest.
  expect(memberRank(progress, 'swordsman-1')).toBe(1);

  for (const index of leagueMatchIndexes(LEAGUES[0]!).slice(1)) win(progress, index);
  expect(memberMasteryPoints(progress, 'swordsman-1')).toBe(12);
  expect(memberRank(progress, 'swordsman-1')).toBe(2);
  // The bench did not play, but the conquest moved it a little without a rank yet.
  expect(memberMasteryPoints(progress, 'swordsman-2')).toBe(2);
  expect(memberRank(progress, 'swordsman-2')).toBe(1);

  // A replay win gives the smaller share and cannot pass the league's cap.
  win(progress, leagueMatchIndexes(LEAGUES[0]!)[0]!);
  expect(memberMasteryPoints(progress, 'swordsman-1')).toBe(13);
  expect(memberRank(progress, 'swordsman-1')).toBe(2);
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
  const progress = createGuildProgress();
  progress.conquered = ['novice', 'horde', 'crypt', 'deep'];
  progress.mastery['swordsman-1'] = 28;
  progress.mastery['cleric-1'] = 28;
  expect(memberRank(progress, 'swordsman-1')).toBe(5);
  expect(memberRank(progress, 'cleric-1')).toBe(5);
});

test('an older save with four out and no conquest leaves the last on the bench', () => {
  store.clear();
  store.set(
    ARENA_SAVE_KEY,
    JSON.stringify({
      v: 3,
      cleared: 0,
      roster: ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1'],
      party: ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1'],
    }),
  );
  const loaded = loadGuildProgress();
  expect(partySeats(loaded.cleared)).toBe(PARTY_TUNE.seats);
  expect(loaded.party).toEqual(['swordsman-1', 'swordsman-2', 'archer-1']);
});

test('an older save that conquered the novice keeps its four out', () => {
  store.clear();
  store.set(
    ARENA_SAVE_KEY,
    JSON.stringify({
      v: 3,
      cleared: 3,
      roster: ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1'],
      party: ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1'],
    }),
  );
  const loaded = loadGuildProgress();
  expect(partySeats(loaded.cleared)).toBe(PARTY_TUNE.seats + 1);
  expect(loaded.party).toHaveLength(PARTY_TUNE.seats + 1);
});

test('the archive keeps its basic parts across leagues and leaves the class skills to mastery', () => {
  const progress = createGuildProgress();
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

test('the archive starts with alwaysSelf and a conquest no longer offers it', () => {
  const progress = createGuildProgress();
  expect(guildParts(progress).conditions).toContain('alwaysSelf');

  for (const index of leagueMatchIndexes(LEAGUES[0]!)) win(progress, index);
  expect(progress.offer?.keys).not.toContain('condition:alwaysSelf');
  expect(progress.offer?.keys).toHaveLength(3);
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
  const parts = arenaParts(12, ['condition:allyHpBelow']);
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

  const cover: GambitRule = { when: { kind: 'allyHpBelow', pct: 30 }, then: 'coverFront' };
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
  const parts = arenaParts(15, ['condition:enemyWeakTo']);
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

  // Another class is not limited by the mage's table.
  const lightForArcher: GambitRule = { when: { kind: 'enemyWeakTo', element: 'light' }, then: 'attack' };
  expect(memberRuleAllowed(parts, archer, lightForArcher)).toBe(true);

  // A row for a missing attribute is dropped and the list fills with the plain attack.
  expect(normalizeMemberRules([windForMio], parts, mio, 2)).not.toContainEqual(windForMio);
});

test('the cleared count, the leagues and each member rules are saved and read back', () => {
  const progress = createGuildProgress();
  progress.cleared = 4;
  progress.conquered = ['novice'];
  progress.mastery['swordsman-1'] = 14;
  progress.roster = ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1', 'cleric-1', 'archer-2'];
  progress.party = ['swordsman-1', 'swordsman-2', 'archer-1', 'archer-2'];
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
  expect(loaded.party).toEqual(progress.party);
  expect(loaded.rules['archer-1']).toEqual(progress.rules['archer-1']);
  expect(loaded.mastery['swordsman-1']).toBe(14);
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

test('an old arena save rebuilds the leagues, the roster and the archive', () => {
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
      fresh: [
        'condition:flyingExists',
        'action:attackFlying',
        'condition:healerExists',
        'action:attackHealer',
        'condition:hordeExists',
        'action:attackLowestHp',
      ],
    }),
  );
  const loaded = loadGuildProgress();
  expect(loaded.cleared).toBe(3);
  expect(loaded.conquered).toEqual(['novice']);
  expect(loaded.roster).toContain('cleric-1');
  // A save from before mastery reads the three won matches as the same points for everyone.
  expect(loaded.mastery['swordsman-1']).toBe(12);
  expect(loaded.mastery['cleric-1']).toBe(12);
  // The old party lists go to the first member of the same class.
  expect(loaded.rules['swordsman-1']?.[0]).toEqual({ when: { kind: 'selfHpBelow', pct: 30 }, then: 'guard' });
  expect(loaded.rules['archer-1']?.[0]).toEqual({ when: { kind: 'flyingEnemy' }, then: 'attack' });
  // Parts that no longer exist are dropped, and the used ones are no longer new.
  expect(loaded.fresh).toEqual(['condition:healerEnemy', 'condition:lowestHpEnemy']);
  expect(loaded.party).toHaveLength(4);
});

// Each reward part comes with one way to use it, made only of the parts the player holds after that win. A class
// skill in an example now comes from the member's mastery rather than the archive.
test('every reward part has a usage example from the parts held at that point', () => {
  ARENA_MATCHES.forEach((match, index) => {
    if (!matchGrantsReward(index)) return;
    const parts = arenaParts(index + 1);
    for (const part of match.reward) {
      const example = part.example;
      if (part.kind === 'condition') expect(parts.conditions).toContain(example.condition);
      if (part.kind === 'action') expect(parts.actions).toContain(example.action);
      expect(actionAllowed(example.classKind, example.action)).toBe(true);
      expect(pairAllowed(example.condition, example.action)).toBe(true);
    }
  });
});

test('the first league adds its conditions, and the next league adds nothing per win', () => {
  const progress = createGuildProgress();
  const novice = LEAGUES[0]!;
  const indexes = leagueMatchIndexes(novice);
  win(progress, indexes[0]!);
  expect(guildParts(progress).conditions).toContain('flyingEnemy');
  win(progress, indexes[1]!);
  const afterSky = guildParts(progress);
  expect(afterSky.conditions).toEqual(expect.arrayContaining(['healerEnemy', 'castingEnemy']));
  win(progress, indexes[2]!);
  const afterConquest = guildParts(progress);
  for (const action of ['heavyBlow', 'trip', 'aoe', 'interruptShot', 'slowArrow']) {
    expect(afterConquest.actions).not.toContain(action);
  }

  // The first horde match adds no part of its own, and the conquest's slots stay.
  win(progress, leagueMatchIndexes(LEAGUES[1]!)[0]!);
  const afterHordeMatch = guildParts(progress);
  expect(afterHordeMatch.conditions).toEqual(afterConquest.conditions);
  expect(afterHordeMatch.actions).toEqual(afterConquest.actions);
  expect(afterHordeMatch.slots).toBe(afterConquest.slots);
});

test('a conquest offers three parts and keeps the one not picked for the next candidates', () => {
  const progress = createGuildProgress();
  for (const index of leagueMatchIndexes(LEAGUES[0]!)) win(progress, index);

  const offer = progress.offer;
  expect(offer).not.toBeNull();
  expect(offer?.keys).toHaveLength(3);
  const first = offer!.keys[0]!;
  const second = offer!.keys[1]!;
  const left = offer!.keys[2]!;
  expect(chooseLeagueReward(progress, [first, second])).toBe(true);
  expect(progress.offer).toBeNull();
  expect(progress.chosen).toEqual(expect.arrayContaining([first, second]));
  expect(progress.chosen).not.toContain(left);
  expect(progress.rewardPool).toContain(left);
  const archive = guildParts(progress);
  expect([...archive.conditions, ...archive.actions] as string[]).toEqual(
    expect.arrayContaining([first.split(':')[1], second.split(':')[1]]),
  );

  // The next conquest has fewer than three candidates, so it takes them without an offer and keeps the earlier
  // leftover with them.
  for (const index of leagueMatchIndexes(LEAGUES[1]!)) win(progress, index);
  expect(progress.offer).toBeNull();
  expect(progress.rewardPool).toEqual([]);
  expect(progress.chosen).toEqual(expect.arrayContaining([left, 'condition:allyHpBelow']));
});

test('an unclaimed conquest reward is saved and opens again', () => {
  const progress = createGuildProgress();
  for (const index of leagueMatchIndexes(LEAGUES[0]!)) win(progress, index);
  const offer = progress.offer;
  expect(offer).not.toBeNull();
  writeGuildProgress(progress);

  const loaded = loadGuildProgress();
  expect(loaded.offer).toEqual(offer);
  expect(loaded.rewardPool).toEqual(progress.rewardPool);

  const picked = offer!.keys.slice(0, 2);
  expect(chooseLeagueReward(loaded, picked)).toBe(true);
  writeGuildProgress(loaded);
  const again = loadGuildProgress();
  expect(again.offer).toBeNull();
  expect(again.chosen).toEqual(expect.arrayContaining(picked));
});

test('the front row stays between its fewest and its most', () => {
  const progress = createGuildProgress();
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
  expect(new Set(progress.party.map(id => memberSeat(progress, id))).size).toBe(progress.party.length);
});

test('a formation outside the bounds is pulled back to the nearest seats that hold', () => {
  const progress = createGuildProgress();
  progress.seats['swordsman-1'] = 4;
  progress.seats['archer-1'] = 5;
  progress.seats['mage-1'] = 6;
  normalizeFormation(progress);
  expect(rowMembers(progress, 'front')).toHaveLength(1);

  progress.seats['swordsman-1'] = 1;
  progress.seats['archer-1'] = 2;
  progress.seats['mage-1'] = 3;
  normalizeFormation(progress);
  expect(rowMembers(progress, 'front')).toHaveLength(formationFrontMax(partySeats(progress.cleared)));
});

test('a member moves to an empty seat or swaps with the member already there', () => {
  const progress = createGuildProgress();
  expect(setMemberSeat(progress, 'mage-1', 2)).toBe(true);
  expect(rowMembers(progress, 'front')).toEqual(['swordsman-1', 'mage-1']);
  expect(setMemberSeat(progress, 'mage-1', 1)).toBe(true);
  expect(rowMembers(progress, 'front')).toEqual(['mage-1', 'swordsman-1']);
  expect(memberSeat(progress, 'swordsman-1')).toBe(2);
});

test('the formation seats are saved and read back', () => {
  const progress = createGuildProgress();
  expect(setMemberSeat(progress, 'archer-1', 2)).toBe(true);
  writeGuildProgress(progress);

  const loaded = loadGuildProgress();
  expect(loaded.party).toEqual(progress.party);
  expect(loaded.seats).toEqual(progress.seats);
  expect(deployedSlots(loaded)).toEqual(deployedSlots(progress));
  expect(memberSeat(loaded, 'archer-1')).toBe(2);
});

test('an older save with rows and a line order is read as seats', () => {
  store.clear();
  store.set(
    ARENA_SAVE_KEY,
    JSON.stringify({
      v: 3,
      cleared: 0,
      roster: ['swordsman-1', 'archer-1', 'mage-1'],
      party: ['swordsman-1', 'archer-1', 'mage-1'],
      rows: { 'swordsman-1': 'back', 'archer-1': 'front', 'mage-1': 'back' },
    }),
  );
  const loaded = loadGuildProgress();
  // The front member takes seat 1, then the back members take seats 4 and 5 in their old order.
  expect(memberSeat(loaded, 'archer-1')).toBe(1);
  expect(memberSeat(loaded, 'swordsman-1')).toBe(4);
  expect(memberSeat(loaded, 'mage-1')).toBe(5);
  expect(memberRow(loaded, 'archer-1')).toBe('front');
});

test('a swordsman in the back row does no damage, and the lowest seat takes the enemy aim', () => {
  const progress = createGuildProgress();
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
        backBlocked = event.targets[0]?.effect === 'blocked';
      }
      if (!enemyTarget && (event.action === 'enemyAttack' || event.action === 'enemyArea')) {
        enemyTarget = event.targets[0]?.id ?? null;
      }
    }
  }
  expect(backBlocked).toBe(true);
  expect(enemyTarget).toBe(leader.id);
});
