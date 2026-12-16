import { expect, test } from 'vitest';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import type { GuildDive } from '../../src/logic/dive.ts';
import { normalizeDiveParties, partyGroupCap, readyMemberIds, setDiveParty } from '../../src/logic/arena.ts';
import { stepBattle } from '../../src/logic/battle.ts';
import {
  clearSettledDives,
  finishGuildDiveFloor,
  guildBatchResult,
  launchGuildDives,
  runGuildDive,
  startGuildDiveBattle,
} from '../../src/logic/guildDive.ts';
import { loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';
import type { GuildProgress } from '../../src/logic/arena.ts';
import type { RetreatRule } from '../../src/data/gambits.ts';
import type { Seat } from '../../src/data/types.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

const NEVER: RetreatRule = { when: { kind: 'never' } };
const FIRST_FLOOR: RetreatRule = { when: { kind: 'reachedFloor', floor: 1 } };

// Keep a remembered party with each member in its guild seat.
function remember(
  progress: GuildProgress,
  dungeon: 'forest' | 'cave' | 'catacomb',
  members: readonly string[],
  retreat: readonly RetreatRule[] = [NEVER],
) {
  const seats: Record<string, Seat> = {};
  for (const id of members) {
    const seat = progress.arenaParty.seats[id];
    if (seat !== undefined) seats[id] = seat;
  }
  const party = setDiveParty(progress, { destination: dungeon, members, seats, retreat });
  expect(party).not.toBeNull();
  return party!;
}

// Fight one floor of a guild dive and settle it.
function runFloor(progress: GuildProgress, dive: GuildDive): void {
  const run = startGuildDiveBattle(progress, dive);
  while (!run.done) stepBattle(run);
  finishGuildDiveFloor(progress, dive, run);
}

// Clear one floor outright, for a test that cares about what the floor brings and not about its fight.
function winFloor(progress: GuildProgress, dive: GuildDive): void {
  const run = startGuildDiveBattle(progress, dive);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  finishGuildDiveFloor(progress, dive, run);
}

// Fight the parties a floor at a time, in turns, so they are out at the same time.
function runTogether(progress: GuildProgress, dives: readonly GuildDive[]): void {
  let active = dives.filter(dive => !dive.end);
  while (active.length > 0) {
    const next: GuildDive[] = [];
    for (const dive of active) {
      if (dive.end) continue;
      runFloor(progress, dive);
      if (!dive.end) next.push(dive);
    }
    active = next;
  }
}

function diveShape(dive: GuildDive) {
  return {
    end: dive.end,
    depth: dive.depth,
    exp: dive.exp,
    money: dive.money,
    materials: dive.materials,
    floors: dive.records,
  };
}

test('two parties go out at once and each runs the same as it does alone', () => {
  const progress = allLeaguesConqueredGuild();
  remember(progress, 'forest', ['mage-1'], [FIRST_FLOOR]);
  remember(progress, 'cave', ['swordsman-1', 'archer-1', 'cleric-1']);
  const dives = launchGuildDives(progress, { seeds: [0, 5] });
  expect(dives).toHaveLength(2);
  expect(progress.dives).toHaveLength(2);
  expect(dives.map(dive => dive.partyId)).toEqual(progress.diveParties.map(party => party.id));

  const forestAlone = allLeaguesConqueredGuild();
  const forest = runGuildDive(forestAlone, {
    dungeon: 'forest',
    seed: 0,
    members: ['mage-1'],
    retreat: [FIRST_FLOOR],
  });
  const caveAlone = allLeaguesConqueredGuild();
  const cave = runGuildDive(caveAlone, {
    dungeon: 'cave',
    seed: 5,
    members: ['swordsman-1', 'archer-1', 'cleric-1'],
    retreat: [NEVER],
  });
  expect(forest).not.toBeNull();
  expect(cave).not.toBeNull();

  runTogether(progress, dives);

  expect(diveShape(dives[0]!)).toEqual({
    end: forest!.end,
    depth: forest!.depth,
    exp: forest!.exp,
    money: forest!.money,
    materials: forest!.materials,
    floors: forest!.floors,
  });
  expect(diveShape(dives[1]!)).toEqual({
    end: cave!.end,
    depth: cave!.depth,
    exp: cave!.exp,
    money: cave!.money,
    materials: cave!.materials,
    floors: cave!.floors,
  });
  expect(progress.dives).toHaveLength(0);
});

test('a party that clears the floor where another fell brings that party home, safe or downed', () => {
  const progress = allLeaguesConqueredGuild();
  remember(progress, 'forest', ['mage-1']);
  remember(progress, 'forest', ['swordsman-1']);
  const dives = launchGuildDives(progress, { seeds: [0, 5] });
  expect(dives).toHaveLength(2);

  // The lone mage falls on the first floor.
  runFloor(progress, dives[0]!);
  expect(dives[0]!.end).toBe('wipe');
  expect(progress.stranded['mage-1']).toEqual({ dungeon: 'forest', floor: 1, left: WIPE_TUNE.lostAfter });
  // The other party is still below, so the league waits instead of bringing the mage home at a price.
  expect(progress.dives).toHaveLength(1);
  expect(progress.downed).not.toContain('mage-1');
  expect(progress.money).toBe(0);
  expect(guildBatchResult(progress)).toBeNull();

  // The second party clears the floor the mage fell on, so the mage comes home, safe or downed by the rescue's draw.
  winFloor(progress, dives[1]!);
  expect(dives[1]!.records[0]?.outcome).toBe('win');
  expect(progress.stranded['mage-1']).toBeUndefined();
  const outcome = dives[1]!.rescued!;
  expect(outcome.rescued).toEqual(['mage-1']);
  const downed = outcome.downed.includes('mage-1');
  expect(outcome.safe.includes('mage-1')).toBe(!downed);
  expect(progress.downed.includes('mage-1')).toBe(downed);
  expect(readyMemberIds(progress).includes('mage-1')).toBe(!downed);
});

test('the batch keeps each party result and sums them after the last party is home', () => {
  const progress = allLeaguesConqueredGuild();
  remember(progress, 'forest', ['mage-1']);
  remember(progress, 'cave', ['swordsman-1', 'archer-1', 'cleric-1'], [FIRST_FLOOR]);
  const dives = launchGuildDives(progress, { seeds: [0, 5] });
  expect(dives).toHaveLength(2);

  // One party is home while the other is still below: the batch has no result yet.
  runFloor(progress, dives[0]!);
  expect(dives[0]!.end).toBe('wipe');
  expect(progress.settledDives).toHaveLength(1);
  expect(guildBatchResult(progress)).toBeNull();

  // The cave party clears its first floor and turns back, so the batch is home.
  winFloor(progress, dives[1]!);
  expect(dives[1]!.end).toBe('return');
  const batch = guildBatchResult(progress);
  expect(batch).not.toBeNull();
  expect(batch!.parties).toHaveLength(2);
  expect(batch!.parties[0]).toEqual({
    dungeon: 'forest',
    end: 'wipe',
    depth: dives[0]!.depth,
    exp: 0,
    money: 0,
    materials: 0,
    stranded: 1,
    rescue: null,
  });
  expect(batch!.parties[1]?.dungeon).toBe('cave');
  expect(batch!.parties[1]?.stranded).toBeNull();
  expect(batch!.totals.exp).toBe(batch!.parties.reduce((sum, party) => sum + party.exp, 0));
  expect(batch!.totals.money).toBe(batch!.parties.reduce((sum, party) => sum + party.money, 0));
  expect(batch!.totals.materials).toBe(batch!.parties.reduce((sum, party) => sum + party.materials, 0));
  expect(batch!.totals.stranded).toBe(1);

  // The kept results and the parties go through the save, and clearing them ends the batch's result.
  store.clear();
  writeGuildProgress(progress);
  const loaded = loadGuildProgress();
  expect(loaded.diveParties).toEqual(progress.diveParties);
  expect(loaded.settledDives).toEqual(progress.settledDives);
  expect(guildBatchResult(loaded)?.totals).toEqual(batch!.totals);

  clearSettledDives(progress);
  expect(guildBatchResult(progress)).toBeNull();
});

test('the guild keeps as many parties as the war room allows, with each member in one party', () => {
  const progress = allLeaguesConqueredGuild();
  expect(partyGroupCap(progress)).toBe(2);

  remember(progress, 'forest', ['swordsman-1', 'archer-1']);
  remember(progress, 'cave', ['swordsman-1', 'mage-1']);
  const extra = setDiveParty(progress, { destination: 'catacomb', members: ['cleric-1'] });
  expect(extra).toBeNull();
  expect(progress.diveParties).toHaveLength(2);
  // The first party keeps the member both named; the second loses it.
  expect(progress.diveParties[0]?.members).toEqual(['swordsman-1', 'archer-1']);
  expect(progress.diveParties[1]?.members).toEqual(['mage-1']);

  // A training hall stage does not open another party; one stage of the war room does.
  progress.trainingStage = 1;
  expect(partyGroupCap(progress)).toBe(2);
  progress.warRoomStage = 1;
  expect(partyGroupCap(progress)).toBe(3);
  const third = setDiveParty(progress, { destination: 'catacomb', members: ['cleric-1'] });
  expect(third).not.toBeNull();
  normalizeDiveParties(progress);
  expect(progress.diveParties.map(party => party.members)).toEqual([
    ['swordsman-1', 'archer-1'],
    ['mage-1'],
    ['cleric-1'],
  ]);
});
