import { expect, test } from 'vitest';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import { INITIAL_RETREAT } from '../../src/data/gambits.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  runGuildDive,
  startGuildDiveBattle,
} from '../../src/logic/guildDive.ts';
import { deployedMembers, endStrandedWait, normalizeFormation, readyMemberIds } from '../../src/logic/arena.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

const NEVER = { when: { kind: 'never' } } as const;
const MEMBERS = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;

function snapshot(progress: ReturnType<typeof allLeaguesConqueredGuild>) {
  return { party: [...progress.arenaParty.members], seats: { ...progress.arenaParty.seats } };
}

function expectSameParty(progress: ReturnType<typeof allLeaguesConqueredGuild>, before: ReturnType<typeof snapshot>) {
  expect(progress.arenaParty.members).toEqual(before.party);
  expect(progress.arenaParty.seats).toEqual(before.seats);
}

// Win the dive's floor at once, with one ally fallen when asked, and settle the floor.
function winFloor(
  progress: ReturnType<typeof allLeaguesConqueredGuild>,
  dive: ReturnType<typeof createGuildDive>,
  fallen = -1,
) {
  const run = startGuildDiveBattle(progress, dive!);
  if (fallen >= 0) {
    run.allies[fallen]!.hp = 0;
    run.allies[fallen]!.alive = false;
  }
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  return finishGuildDiveFloor(progress, dive!, run);
}

test('a party that comes home with everyone safe leaves the arena party as it was', () => {
  const progress = allLeaguesConqueredGuild();
  const before = snapshot(progress);
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: MEMBERS,
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  });
  const record = winFloor(progress, dive);
  expect(record.end).toBe('return');
  expect(progress.stranded).toEqual({});
  expect(progress.downed).toEqual([]);
  expectSameParty(progress, before);
});

test('a party that comes home with an ally fallen leaves the arena party as it was', () => {
  const progress = allLeaguesConqueredGuild();
  const before = snapshot(progress);
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 0, members: MEMBERS, retreat: [INITIAL_RETREAT] });
  const record = winFloor(progress, dive, 1);
  expect(record.end).toBe('return');
  expect(progress.downed).toEqual([]);
  expectSameParty(progress, before);
});

test('a wipe leaves the stranded members in their seats, out of the fight', () => {
  const progress = allLeaguesConqueredGuild();
  const before = snapshot(progress);
  const result = runGuildDive(progress, { dungeon: 'forest', seed: 0, members: MEMBERS, retreat: [NEVER] });
  expect(result?.end).toBe('wipe');
  const fighting = new Set(deployedMembers(progress).map(member => member.id));
  for (const id of MEMBERS.filter(id => before.party.includes(id))) {
    expect(progress.stranded[id]).toBeDefined();
    expect(fighting).not.toContain(id);
  }
  expect(progress.stranded['cleric-1']).toBeDefined();
  expectSameParty(progress, before);
});

test('a rescued member waits downed in its seat, and the arena party stays as it was', () => {
  const progress = allLeaguesConqueredGuild();
  progress.rescueSeed = 3;
  progress.stranded['mage-1'] = { dungeon: 'forest', floor: 1, left: WIPE_TUNE.lostAfter };
  const before = snapshot(progress);
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 5,
    members: ['swordsman-1'],
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  });
  expect(winFloor(progress, dive).end).toBe('return');
  expect(progress.stranded['mage-1']).toBeUndefined();
  expect(progress.downed).toContain('mage-1');
  expectSameParty(progress, before);
});

test('the league rescue brings everyone home, safe or downed, and leaves the arena party as it was', () => {
  const progress = allLeaguesConqueredGuild();
  progress.roster = [...MEMBERS];
  progress.arenaParty.members = [...MEMBERS];
  normalizeFormation(progress);
  const before = snapshot(progress);
  const result = runGuildDive(progress, { dungeon: 'forest', seed: 0, members: MEMBERS, retreat: [NEVER] });
  expect(result?.end).toBe('wipe');
  const home = [...progress.downed, ...readyMemberIds(progress)];
  for (const id of MEMBERS) expect(home).toContain(id);
  expect(home.sort()).toEqual([...MEMBERS].sort());
  expectSameParty(progress, before);
});

test('a lost member is the exception: its wait running out takes it off the seat', () => {
  const progress = allLeaguesConqueredGuild();
  progress.stranded['swordsman-1'] = { dungeon: 'forest', floor: 2, left: 1 };
  progress.stranded['archer-1'] = { dungeon: 'forest', floor: 2, left: 1 };
  endStrandedWait(progress);
  expect(progress.arenaParty.members).not.toContain('swordsman-1');
  expect(progress.arenaParty.members).not.toContain('archer-1');
  expect(progress.arenaParty.seats['swordsman-1']).toBeUndefined();
  expect(progress.arenaParty.seats['archer-1']).toBeUndefined();
});
