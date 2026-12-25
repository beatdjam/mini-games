// Saves with broken values in them: the guild still opens, every member is in one place, and it can be played on.
import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import {
  deployedMembers,
  divingMemberIds,
  equipItem,
  finishArenaMatch,
  homeGuide,
  startArenaBattle,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { stepBattle } from '../../src/logic/battle.ts';
import { createGuildDive, finishGuildDiveFloor, startGuildDiveBattle } from '../../src/logic/guildDive.ts';
import { guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import { receptionModel } from '../../src/ui/screens/reception.ts';
import { rosterModel } from '../../src/ui/screens/roster.ts';
import { fullRosterGuild } from '../fixtures.ts';
import saveV19Raw from '../fixtures/save-v19.json?raw';

const BROKEN_SAVES = 500;
type Tree = Record<string, unknown>;

// A guild with something in every part of the save: two dives out, a stranded and a downed member, a teacher and gear.
function fullSave(): Tree {
  const progress = fullRosterGuild();
  progress.bosses = ['forestLord'];
  progress.warehouse = ['leatherArmor', 'leatherArmor'];
  equipItem(progress, 'swordsman-1', 'leatherArmor');
  progress.inheritances = { 'mage-2': { kind: 'ability', stage: 1, rounds: 2 } };
  progress.inheritanceTaught = { 'mage-2': 1 };
  const retreat = [{ when: { kind: 'allyHpBelow' as const, pct: 50 } }];
  createGuildDive(progress, { dungeon: 'cave', seed: 3, members: ['swordsman-2', 'archer-2'], retreat });
  createGuildDive(progress, { dungeon: 'forest', seed: 3, members: ['swordsman-1', 'archer-1'], retreat });
  return JSON.parse(JSON.stringify(guildSaveShape(progress))) as Tree;
}

function read(raw: Tree): GuildProgress {
  return readGuildSave(raw as RawGuildSave, raw as RawGuildSave);
}

// The members in more than one place, or in a place without being in the guild.
function misplaced(progress: GuildProgress): string[] {
  const apprentices = Object.values(progress.apprentices);
  const diving = divingMemberIds(progress);
  const places = [
    ...diving,
    ...Object.keys(progress.stranded),
    ...progress.downed,
    ...progress.teachers,
    ...apprentices,
  ];
  return places.filter(
    (id, at) =>
      places.indexOf(id) !== at ||
      !progress.roster.includes(id) ||
      (progress.retired.includes(id) && (diving.includes(id) || apprentices.includes(id))),
  );
}

function playOn(progress: GuildProgress): void {
  rosterModel(progress);
  receptionModel(progress);
  homeGuide(progress);
  for (const dive of [...progress.dives]) {
    while (!dive.end) {
      const run = startGuildDiveBattle(progress, dive);
      while (!run.done) stepBattle(run);
      finishGuildDiveFloor(progress, dive, run);
    }
  }
  if (deployedMembers(progress).length === 0) return;
  const run = startArenaBattle(progress, 0, 1);
  while (!run.done) stepBattle(run);
  finishArenaMatch(progress, 0, run);
}

test.each(['constructor', '__proto__', 'toString'])(
  'a name every object answers to (%s) is not read as a table row',
  name => {
    const raw = fullSave();
    (raw.scouts as Tree[])[0]!.classKind = name;
    (raw.scouts as Tree[])[1]!.temperament = name;
    (raw.diveParties as Tree[])[0]!.destination = name;
    (raw.dives as Tree[])[0]!.dungeon = name;
    (raw.members as Record<string, Tree>)['archer-1']!.growthKind = name;
    (raw.roster as string[]).push(name);
    const progress = read(raw);
    expect(progress.scouts).toHaveLength(1);
    expect(progress.diveParties).toHaveLength(1);
    expect(progress.dives).toHaveLength(1);
    expect(progress.members['archer-1']?.growthKind).toMatch(/early|normal|late/);
    expect(progress.roster).not.toContain(name);
    playOn(progress);
  },
);

test('a member saved in several places stays in the first of dive, revive, stranded and training hall', () => {
  const raw = fullSave();
  const out = ['swordsman-1', 'archer-1', 'swordsman-2', 'archer-2'];
  raw.downed = ['swordsman-1', 'cleric-1'];
  raw.stranded = {
    'archer-1': { dungeon: 'forest', floor: 1, left: 2 },
    'mage-1': { dungeon: 'forest', floor: 1, left: 2 },
  };
  raw.trainingStage = 3;
  raw.teachers = ['swordsman-2', 'mage-1', 'mage-2'];
  raw.apprentices = { 'mage-2': 'cleric-1' };
  raw.retired = ['archer-2', 'mage-2'];
  const progress = read(raw);
  expect(divingMemberIds(progress).sort()).toEqual([...out].sort());
  expect(progress.downed).toEqual(['cleric-1']);
  expect(Object.keys(progress.stranded)).toEqual(['mage-1']);
  expect(progress.teachers).toEqual(['mage-2']);
  expect(progress.apprentices).toEqual({});
  expect(progress.retired).toEqual(['mage-2']);
});

test('a dive keeps only members of the guild, each in one dive and one seat', () => {
  const raw = fullSave();
  const [cave, forest] = raw.dives as { members: Tree[] }[];
  forest!.members.push({ ...cave!.members[0]! });
  forest!.members[1]!.seat = forest!.members[0]!.seat;
  raw.departed = ['archer-2'];
  const progress = read(raw);
  expect(progress.dives.map(dive => dive.members.map(member => member.id))).toEqual([
    ['swordsman-2'],
    ['swordsman-1', 'archer-1'],
  ]);
  const seats = progress.dives[1]!.members.map(member => member.seat);
  expect(new Set(seats).size).toBe(seats.length);
});

test('a save with a few values swapped for junk opens and plays on', () => {
  let state = 7;
  const below = (most: number): number => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return (state >>> 8) % most;
  };
  const junk = [
    null,
    -5,
    1e9,
    1.5,
    0,
    'x',
    '',
    [],
    {},
    true,
    'swordsman-1',
    ['swordsman-1', 'swordsman-1'],
    'constructor',
  ];
  const saves = [fullSave(), JSON.parse(saveV19Raw) as Tree];
  for (let at = 0; at < BROKEN_SAVES; at++) {
    const raw = structuredClone(saves[below(saves.length)]!);
    const changes: string[] = [];
    for (let change = 0; change <= below(3); change++) {
      let node = raw;
      const path: string[] = [];
      for (;;) {
        const keys = Object.keys(node).filter(key => path.length > 0 || key !== 'v');
        if (keys.length === 0) break;
        const key = keys[below(keys.length)]!;
        const value = node[key];
        path.push(key);
        if (value && typeof value === 'object' && below(5) > 0) {
          node = value as Tree;
          continue;
        }
        node[key] = junk[below(junk.length)];
        changes.push(`${path.join('.')}=${JSON.stringify(node[key])}`);
        break;
      }
    }
    try {
      const progress = read(raw);
      expect(misplaced(progress)).toEqual([]);
      playOn(progress);
    } catch (error) {
      if (error instanceof Error) error.message = `save ${at} (${changes.join(', ')}): ${error.message}`;
      throw error;
    }
  }
}, 30_000);
