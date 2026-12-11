import { expect, test } from 'vitest';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { deployedMembers, deployedSlots, dungeonOpen, openDungeons } from '../../src/logic/arena.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  runGuildDive,
  startGuildDiveBattle,
} from '../../src/logic/guildDive.ts';
import { ARENA_SAVE_KEY, loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild, noviceConqueredGuild } from '../fixtures.ts';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

const NEVER = { when: { kind: 'never' } } as const;
const DIVE_MEMBERS = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;

test('the forest stays shut until the novice league is conquered', () => {
  const fresh = allLeaguesConqueredGuild();
  fresh.conquered = [];
  fresh.cleared = 0;
  fresh.dungeons = [];
  expect(dungeonOpen(fresh, 'forest')).toBe(false);
  expect(openDungeons(fresh)).toEqual([]);
  expect(createGuildDive(fresh, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] })).toBeNull();

  const novice = noviceConqueredGuild();
  expect(novice.dungeons).toContain('forest');
  expect(dungeonOpen(novice, 'forest')).toBe(true);
  expect(
    createGuildDive(novice, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] }),
  ).not.toBeNull();
});

test('a dive that comes home shares experience among its members and adds the money as materials', () => {
  const progress = allLeaguesConqueredGuild();
  const result = runGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: DIVE_MEMBERS,
    retreat: [NEVER, { when: { kind: 'reachedFloor', floor: 1 } }],
  });
  expect(result).not.toBeNull();
  expect(result!.end).toBe('return');
  expect(result!.depth).toBe(1);
  expect(result!.exp).toBe(DIVE_TUNE.expPerFloor);
  expect(result!.money).toBe(DIVE_TUNE.moneyPerFloor);
  // The second retreat row held, so the party turned back after the first floor.
  expect(result!.floors[0]?.retreat?.held).toBe(1);

  expect(progress.materials).toBe(DIVE_TUNE.moneyPerFloor);
  const gained = DIVE_MEMBERS.reduce((sum, id) => sum + (progress.memberExp[id] ?? 0), 0);
  expect(gained).toBe(result!.exp);
  for (const id of DIVE_MEMBERS) expect(progress.memberExp[id]).toBeGreaterThan(0);
  expect(progress.dives).toHaveLength(0);
});

test('a wipe carries nothing home and the members come back', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: DIVE_MEMBERS,
    retreat: [NEVER],
  });
  expect(dive).not.toBeNull();
  const run = startGuildDiveBattle(progress, dive!);
  for (const ally of run.allies) {
    ally.hp = 0;
    ally.alive = false;
  }
  run.done = true;
  const record = finishGuildDiveFloor(progress, dive!, run);
  expect(record.end).toBe('wipe');
  expect(progress.materials).toBe(0);
  expect(DIVE_MEMBERS.reduce((sum, id) => sum + (progress.memberExp[id] ?? 0), 0)).toBe(0);
  expect(progress.dives).toHaveLength(0);
});

test('a member out on a dive is left out of the arena party', () => {
  const progress = allLeaguesConqueredGuild();
  const member = deployedMembers(progress)[0]!;
  const before = deployedSlots(progress).length;
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 0, members: [member.id], retreat: [NEVER] });
  expect(dive).not.toBeNull();
  expect(progress.party).toContain(member.id);
  expect(deployedMembers(progress).map(item => item.id)).not.toContain(member.id);
  expect(deployedSlots(progress)).toHaveLength(before - 1);
  // The same member cannot be sent on a second dive while the first is out.
  expect(createGuildDive(progress, { dungeon: 'forest', seed: 1, members: [member.id], retreat: [NEVER] })).toBeNull();
});

test('the open dungeons, the dives, the experience and the materials are saved and read back', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  const member = deployedMembers(progress)[0]!;
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 7, members: [member.id], retreat: [NEVER] });
  expect(dive).not.toBeNull();
  progress.memberExp[member.id] = 12;
  progress.materials = 4;
  writeGuildProgress(progress);

  const loaded = loadGuildProgress();
  expect(loaded.dungeons).toContain('forest');
  expect(loaded.materials).toBe(4);
  expect(loaded.memberExp[member.id]).toBe(12);
  expect(loaded.dives).toHaveLength(1);
  expect(loaded.dives[0]?.dungeon).toBe('forest');
  expect(loaded.dives[0]?.members.map(item => item.id)).toEqual([member.id]);
  expect(deployedMembers(loaded).map(item => item.id)).not.toContain(member.id);
  expect(store.has(ARENA_SAVE_KEY)).toBe(true);
});
