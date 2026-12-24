// The guild save's contract with the saves players already hold: the key, what each version's step does to a stored
// save, and that every field the current save writes comes back. Every step here starts from a save the step changes,
// so a step that stops working fails its own row.
import { expect, test } from 'vitest';
import { START_TUNE } from '../../src/data/guild.ts';
import { createGuildProgress, shopStock } from '../../src/logic/arena.ts';
import {
  ARENA_SAVE_BASE_VERSION,
  ARENA_SAVE_KEY,
  ARENA_SAVE_VERSION,
  SAVE_MIGRATIONS,
  defaultGuildSave,
  guildSaveShape,
  readGuildSave,
  type RawGuildSave,
} from '../../src/logic/save/guild.ts';
import saveV19Raw from '../fixtures/save-v19.json?raw';

interface StepCase {
  from: number;
  name: string;
  before: RawGuildSave;
  after: RawGuildSave;
}

const ZERO_APTITUDE = { hp: 0, atk: 0, def: 0, speed: 0 };
const ZERO_RECORDS = {
  forest: { deepest: 0, clears: 0 },
  cave: { deepest: 0, clears: 0 },
  catacomb: { deepest: 0, clears: 0 },
};

const STEPS: readonly StepCase[] = [
  {
    from: 19,
    name: 'every member and candidate takes the original face colour, on its base face',
    before: {
      members: { 'archer-1': { name: 'a', face: 'archer-1' }, broken: 3 },
      scouts: [{ id: 'scout-1-0', face: 'scout-archer-2-blond' }, null],
    },
    after: {
      members: { 'archer-1': { name: 'a', face: 'archer-1', faceColor: 'original' }, broken: 3 },
      scouts: [{ id: 'scout-1-0', face: 'scout-archer-2', faceColor: 'original' }, null],
    },
  },
  {
    from: 20,
    name: 'every dungeon starts quiet',
    before: { dungeonWear: { forest: 9 } },
    after: { dungeonWear: { forest: 0, cave: 0, catacomb: 0 } },
  },
  {
    from: 21,
    name: 'a guild past the gated match counts its boss as defeated',
    before: { cleared: 4, bosses: [] },
    after: { cleared: 4, bosses: ['forestLord'] },
  },
  {
    from: 22,
    name: 'the training hall stage becomes the war room stage',
    before: { trainingStage: 2 },
    after: { trainingStage: 2, warRoomStage: 2 },
  },
  {
    from: 23,
    name: 'every dungeon record starts at floor 0',
    before: { dungeonRecords: { forest: { deepest: 3, clears: 2 } } },
    after: { dungeonRecords: ZERO_RECORDS },
  },
  {
    from: 24,
    name: 'a dive carries the gain of its cleared floors, held to the capacity',
    before: { dives: [{ dungeon: 'cave', depth: 2 }, { dungeon: 'catacomb', depth: 4 }, 'x'] },
    after: {
      dives: [
        { dungeon: 'cave', depth: 2, money: 20, materials: 4 },
        { dungeon: 'catacomb', depth: 4, money: 30, materials: 6, carryOverflow: { money: 10, materials: 2 } },
        'x',
      ],
    },
  },
  {
    from: 25,
    name: 'the deepest dive and a defeated boss count as cleared floors',
    before: {
      bosses: ['forestLord'],
      dives: [{ dungeon: 'cave', depth: 2 }],
      settledDives: [
        { dungeon: 'cave', depth: 3 },
        { dungeon: 'catacomb', depth: 99 },
      ],
    },
    after: {
      bosses: ['forestLord'],
      dives: [{ dungeon: 'cave', depth: 2 }],
      settledDives: [
        { dungeon: 'cave', depth: 3 },
        { dungeon: 'catacomb', depth: 99 },
      ],
      dungeonCleared: { forest: 5, cave: 3, catacomb: 7 },
    },
  },
  {
    from: 26,
    name: 'the home starts without a loss line',
    before: { homeLossFact: 'old' },
    after: { homeLossFact: null },
  },
  {
    from: 27,
    name: 'the deeper floor becomes the record and the cleared floors are dropped',
    before: {
      dungeonRecords: { forest: { deepest: 2, clears: 3 }, cave: { deepest: 5, clears: 1 } },
      dungeonCleared: { forest: 4, cave: 3, catacomb: 2 },
    },
    after: {
      dungeonRecords: {
        forest: { deepest: 4, clears: 3 },
        cave: { deepest: 5, clears: 1 },
        catacomb: { deepest: 2, clears: 0 },
      },
    },
  },
  {
    from: 28,
    name: 'the warehouse and every member start without equipment',
    before: { warehouse: ['ironSword'], equipment: { 'swordsman-1': { weapon: 'ironSword' } } },
    after: { warehouse: [], equipment: {} },
  },
  {
    from: 29,
    name: 'every member and candidate starts with no aptitude',
    before: { members: { 'archer-1': { growthCap: 30 } }, scouts: [{ growthCap: 27, aptitude: { hp: 9 } }] },
    after: {
      members: { 'archer-1': { growthCap: 30, aptitude: ZERO_APTITUDE } },
      scouts: [{ growthCap: 27, aptitude: ZERO_APTITUDE }],
    },
  },
  {
    from: 30,
    name: 'every inheritance starts empty and the teachers stay',
    before: {
      teachers: ['swordsman-1'],
      inheritances: { 'swordsman-1': { kind: 'ability', stage: 1, rounds: 1 } },
      inheritanceTaught: { 'swordsman-1': 1 },
      members: { 'archer-1': { inheritance: { skill: 'aimedShot' } } },
    },
    after: {
      teachers: ['swordsman-1'],
      inheritances: {},
      inheritanceTaught: {},
      members: { 'archer-1': { inheritance: {} } },
    },
  },
  {
    from: 31,
    name: 'the home starts without an inheritance line',
    before: { homeInheritanceFact: 'old' },
    after: { homeInheritanceFact: null },
  },
  {
    from: 32,
    name: 'the stock and the candidates at the desk count as seen',
    before: { cleared: 0, scouts: [{ id: 'scout-1-0' }, { id: 'scout-1-0' }, { id: 'scout-1-1' }, 3] },
    after: {
      cleared: 0,
      scouts: [{ id: 'scout-1-0' }, { id: 'scout-1-0' }, { id: 'scout-1-1' }, 3],
      seenShop: shopStock(createGuildProgress()).map(item => item.id),
      seenScouts: ['scout-1-0', 'scout-1-1'],
    },
  },
  {
    from: 33,
    name: 'a dive takes the last-row actions its members have at the guild',
    before: {
      fallbacks: { 'archer-1': 'guard', 'mage-1': 'moveBack' },
      dives: [{ dungeon: 'cave', members: [{ id: 'archer-1' }, { id: 'swordsman-1' }, null] }, 'x'],
    },
    after: {
      fallbacks: { 'archer-1': 'guard', 'mage-1': 'moveBack' },
      dives: [
        {
          dungeon: 'cave',
          members: [{ id: 'archer-1' }, { id: 'swordsman-1' }, null],
          fallbacks: { 'archer-1': 'guard' },
        },
        'x',
      ],
    },
  },
];

test('the guild save keeps its key, its versions and one step for each version', () => {
  expect(ARENA_SAVE_KEY).toBe('guild-of-lanterns/arena');
  expect(ARENA_SAVE_VERSION).toBe(34);
  expect(ARENA_SAVE_BASE_VERSION).toBe(19);
  const steps = Object.keys(SAVE_MIGRATIONS).map(Number);
  expect(steps).toEqual(STEPS.map(step => step.from));
  expect(steps).toEqual([19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33]);
});

test.each(STEPS)('version $from: $name', ({ from, before, after }) => {
  // `money` is a field no step touches, so it shows that a step carries the rest of the save.
  expect(SAVE_MIGRATIONS[from]!({ ...before, money: -25 })).toEqual({ ...after, money: -25 });
});

// A guild with a value of its own in every field, on top of the stored version 19 guild that has won every league.
function filledSave(): Record<string, unknown> {
  const stored = JSON.parse(saveV19Raw) as RawGuildSave;
  const progress = readGuildSave(stored, stored);
  const rules = { 'swordsman-3': progress.rules['swordsman-3']! };
  progress.fallbacks['cleric-1'] = 'guard';
  progress.fresh = ['action:taunt'];
  progress.dungeonWear = { forest: 3, cave: 20, catacomb: 1 };
  progress.dungeonRecords.cave = { deepest: 6, clears: 2 };
  progress.dives = [
    {
      dungeon: 'cave',
      floorIndex: 3,
      seed: 77,
      partyId: 'dive-party-2',
      members: [{ id: 'swordsman-3', seat: 1, hp: 40, mp: 0, spirit: 5, alive: true }],
      rules,
      fallbacks: { 'swordsman-3': 'moveFront' },
      retreat: [{ when: { kind: 'nextFloorOmen', omen: 'flying' } }, { when: { kind: 'carryAtLeast', pct: 80 } }],
      records: [],
      depth: 3,
      depthRecordBefore: 2,
      end: null,
      exp: 0,
      money: 30,
      materials: 6,
      carryOverflow: { money: 10, materials: 2 },
      rescued: { rescued: ['archer-2'], safe: [], downed: ['archer-2'] },
    },
  ];
  progress.settledDives = [
    {
      dungeon: 'forest',
      end: 'wipe',
      depth: 2,
      exp: 12,
      money: 20,
      materials: 4,
      stranded: 3,
      rescue: { members: 2, cost: 40, debt: 15, rescued: ['mage-2'], safe: ['mage-2'], downed: ['archer-2'] },
      wearCut: { money: 1, materials: 2 },
      carryOverflow: { money: 3, materials: 4 },
    },
  ];
  progress.stranded = { 'archer-1': { dungeon: 'forest', floor: 3, left: 4 } };
  progress.downed = ['archer-2'];
  progress.downedRest = { 'archer-2': 2 };
  progress.rescueSeed = 9;
  progress.warehouse = ['ironSword', 'ironSword'];
  progress.equipment = { 'swordsman-3': { weapon: 'steelSword', armor: 'chainMail' } };
  progress.seenShop = ['ironSword'];
  progress.seenScouts = ['scout-1-1'];
  progress.scoutSeed = 8;
  progress.departed = ['scout-5-1'];
  progress.retired = ['cleric-1'];
  progress.barracksStage = 1;
  progress.warRoomStage = 2;
  progress.trainingStage = 3;
  progress.teachers = ['cleric-1'];
  progress.apprentices = { 'cleric-1': 'mage-2' };
  progress.inheritances = { 'cleric-1': { kind: 'skill', stage: 1, rounds: 2, pick: 'heal' } };
  progress.inheritanceTaught = { 'cleric-1': 1 };
  progress.members['mage-2'] = {
    ...progress.members['mage-2']!,
    faceColor: 'silver',
    aptitude: { hp: 5, atk: -5, def: 0, speed: 0 },
    inheritance: {
      ability: { hp: 3, atk: 3, def: 3, speed: 3 },
      skill: 'mend',
      condition: 'toughEnemy',
      from: { skill: 'member.name.noa' },
    },
  };
  progress.homeLossFact = 'loss';
  progress.homeInheritanceFact = 'inheritance';
  progress.trainingOpen = true;
  return JSON.parse(JSON.stringify(guildSaveShape(progress))) as Record<string, unknown>;
}

test('every field the current save writes comes back as it was written', () => {
  const written = filledSave();
  const started = JSON.parse(JSON.stringify(guildSaveShape(createGuildProgress({ seed: 4021 })))) as RawGuildSave;
  const unfilled = Object.keys(written).filter(
    key => JSON.stringify(written[key]) === JSON.stringify(started[key as keyof RawGuildSave]),
  );
  expect(unfilled).toEqual(['v']);
  const loaded = readGuildSave(written, written);
  expect(JSON.parse(JSON.stringify(guildSaveShape(loaded)))).toEqual(written);
});

test('a save with only its version reads as a guild that has not started', () => {
  const empty: RawGuildSave = { v: ARENA_SAVE_VERSION };
  // A save without these fields differs from a new guild: it holds nothing seen and no experience, and its party is the
  // first members in the roster's order.
  const expected = {
    ...guildSaveShape(createGuildProgress({ seed: 0 })),
    seenShop: [],
    seenScouts: [],
    memberExp: {},
    arenaParty: {
      id: 'arena-party',
      destination: 'arena',
      members: ['swordsman-1', 'swordsman-2', 'archer-1'],
      seats: { 'swordsman-1': 1, 'swordsman-2': 2, 'archer-1': 4 },
      retreat: [],
    },
  };
  expect(guildSaveShape(readGuildSave(empty, empty))).toEqual(expected);
  expect(guildSaveShape(defaultGuildSave())).toMatchObject({
    v: ARENA_SAVE_VERSION,
    cleared: 0,
    money: START_TUNE.money,
  });
});
