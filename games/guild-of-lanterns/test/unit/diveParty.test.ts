import { expect, test } from 'vitest';
import { INITIAL_RETREAT } from '../../src/data/gambits.ts';
import { createGuildDive, settleGuildDive } from '../../src/logic/guildDive.ts';
import { deployedMembers, diveDeparture, partySeats, setDiveParty } from '../../src/logic/arena.ts';
import { loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';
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

// A guild with a forest party it remembers: the swordsman in the first seat and the archer in the sixth.
function rememberedGuild() {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 1,
    members: ['archer-1', 'swordsman-1'],
    seats: [6, 1],
    retreat: [{ when: { kind: 'reachedFloor', floor: 2 } }],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'return';
  dive!.depth = 1;
  dive!.money = 0;
  settleGuildDive(progress, dive!);
  return progress;
}

test('a dungeon the guild has not sent a party to starts from the arena party and the first retreat row', () => {
  const progress = allLeaguesConqueredGuild();
  const choice = diveDeparture(progress, 'forest');
  const picks = deployedMembers(progress)
    .map(member => member.id)
    .slice(0, 4);
  expect(choice.remembered).toBe(false);
  expect(choice.picks).toEqual(picks);
  expect(choice.seats).toEqual(Object.fromEntries(picks.map(id => [id, progress.arenaParty.seats[id]!])));
  expect(choice.retreat).toEqual([INITIAL_RETREAT]);
});

test('the party that set out comes back with its seats and retreat rows', () => {
  const progress = rememberedGuild();
  const choice = diveDeparture(progress, 'forest');
  expect(choice.remembered).toBe(true);
  expect(choice.picks).toEqual(['swordsman-1', 'archer-1']);
  expect(choice.seats).toEqual({ 'swordsman-1': 1, 'archer-1': 6 });
  expect(choice.retreat).toEqual([{ when: { kind: 'reachedFloor', floor: 2 } }]);
});

test('each dungeon keeps its own party, and a new dungeon still starts from the arena', () => {
  const progress = rememberedGuild();
  const cave = diveDeparture(progress, 'cave');
  expect(cave.remembered).toBe(false);
  expect(cave.picks).toEqual(
    deployedMembers(progress)
      .map(member => member.id)
      .slice(0, 4),
  );
  expect(cave.retreat).toEqual([INITIAL_RETREAT]);
  expect(diveDeparture(progress, 'forest').remembered).toBe(true);
});

test('a remembered member who cannot go out is left out and its seat stays empty', () => {
  const progress = rememberedGuild();
  progress.stranded['archer-1'] = { dungeon: 'forest', floor: 2, left: 3 };
  const choice = diveDeparture(progress, 'forest');
  expect(choice.remembered).toBe(true);
  expect(choice.picks).toEqual(['swordsman-1']);
  expect(choice.seats).toEqual({ 'swordsman-1': 1 });
});

test('a party that sets out keeps its members and stays in the list while they are out', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 1,
    members: ['swordsman-1', 'archer-1'],
    seats: [1, 6],
    retreat: [{ when: { kind: 'reachedFloor', floor: 2 } }],
  });
  expect(dive).not.toBeNull();
  expect(dive!.partyId).toBeDefined();
  const party = progress.diveParties.find(item => item.id === dive!.partyId);
  expect(party?.members).toEqual(['swordsman-1', 'archer-1']);
  // The party stays in the list even though its members are out and cannot go out again now.
  const choice = diveDeparture(progress, 'forest');
  expect(choice.remembered).toBe(true);
  expect(choice.picks).toEqual([]);
});

test('a remembered member who cannot go out is kept in the party when others set out', () => {
  const progress = rememberedGuild();
  const before = progress.diveParties[0]!;
  progress.stranded['archer-1'] = { dungeon: 'forest', floor: 2, left: 3 };
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 2,
    members: ['swordsman-1'],
    seats: [1],
    retreat: [{ when: { kind: 'reachedFloor', floor: 2 } }],
    partyId: before.id,
  });
  expect(dive).not.toBeNull();
  expect(progress.diveParties[0]?.members).toEqual(['swordsman-1', 'archer-1']);
  expect(progress.diveParties[0]?.seats).toEqual({ 'swordsman-1': 1, 'archer-1': 6 });
});

test('a remembered party keeps the one-ally HP retreat row through the save without a version step', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 1,
    members: ['swordsman-1', 'archer-1'],
    seats: [1, 6],
    retreat: [{ when: { kind: 'anyAllyHpBelow', pct: 70 } }],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'return';
  dive!.depth = 1;
  dive!.money = 0;
  settleGuildDive(progress, dive!);
  writeGuildProgress(progress);
  const loaded = loadGuildProgress();
  expect(loaded.diveParties[0]?.retreat).toEqual([{ when: { kind: 'anyAllyHpBelow', pct: 70 } }]);
});

test('an empty remembered party opens with the arena party and keeps its retreat rows', () => {
  const progress = rememberedGuild();
  const empty = setDiveParty(progress, {
    destination: 'cave',
    members: [],
    retreat: [{ when: { kind: 'reachedFloor', floor: 2 } }],
  });
  expect(empty).not.toBeNull();
  const choice = diveDeparture(progress, 'cave');
  expect(choice.remembered).toBe(true);
  expect(choice.picks).toEqual(
    deployedMembers(progress)
      .map(member => member.id)
      .slice(0, 4),
  );
  expect(choice.retreat).toEqual([{ when: { kind: 'reachedFloor', floor: 2 } }]);
});

test('an empty party with nobody in the arena picks ready members up to its seats', () => {
  const progress = rememberedGuild();
  progress.arenaParty.members = [];
  progress.arenaParty.seats = {};
  const empty = setDiveParty(progress, {
    destination: 'cave',
    members: [],
    retreat: [{ when: { kind: 'never' } }],
  });
  expect(empty).not.toBeNull();
  const choice = diveDeparture(progress, 'cave');
  expect(choice.picks.length).toBeGreaterThan(0);
  expect(choice.picks.length).toBeLessThanOrEqual(partySeats(progress.cleared));
  for (const id of choice.picks) expect(choice.seats[id]).toBeDefined();
});

test('a dive into another dungeon moves its members out of the party that held them', () => {
  const progress = rememberedGuild();
  const forest = progress.diveParties[0]!;
  expect(forest.members).toEqual(['swordsman-1', 'archer-1']);
  const dive = createGuildDive(progress, {
    dungeon: 'cave',
    seed: 1,
    members: ['swordsman-1', 'archer-1'],
    seats: [1, 6],
    retreat: [{ when: { kind: 'never' } }],
  });
  expect(dive).not.toBeNull();
  expect(forest.members).toEqual([]);
  const cave = progress.diveParties.find(party => party.id === dive!.partyId);
  expect(cave?.destination).toBe('cave');
  expect(cave?.members).toEqual(['swordsman-1', 'archer-1']);
});

test('the remembered parties are saved and read back', () => {
  store.clear();
  const progress = rememberedGuild();
  writeGuildProgress(progress);
  const loaded = loadGuildProgress();
  expect(loaded.diveParties).toEqual(progress.diveParties);
  const choice = diveDeparture(loaded, 'forest');
  expect(choice.remembered).toBe(true);
  expect(choice.picks).toEqual(['swordsman-1', 'archer-1']);
  expect(choice.retreat).toEqual([{ when: { kind: 'reachedFloor', floor: 2 } }]);
});
