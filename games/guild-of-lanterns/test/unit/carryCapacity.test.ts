import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { DUNGEON_IDS, DUNGEONS } from '../../src/data/dungeons.ts';
import { createGuildDive, finishGuildDiveFloor, startGuildDiveBattle } from '../../src/logic/guildDive.ts';
import { addDiveCarry, diveCarryAmount, diveCarryWeight } from '../../src/logic/guild/carry.ts';
import { retreatHolds, type RetreatView } from '../../src/logic/retreat.ts';
import { ARENA_SAVE_VERSION, guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import { guildDiveResultModel } from '../../src/ui/result/diveModel.ts';
import { formatRetreat } from '../../src/ui/screens/departure.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

const NEVER = { when: { kind: 'never' } } as const;
const MEMBERS = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;
const PER_FLOOR = DIVE_TUNE.moneyPerFloor + DIVE_TUNE.materialsPerFloor * DIVE_TUNE.carryMaterialWeight;
const FULL_FLOORS = Math.floor(DIVE_TUNE.carryCapacity / PER_FLOOR);

function clearFloor(
  progress: ReturnType<typeof allLeaguesConqueredGuild>,
  dive: NonNullable<ReturnType<typeof createGuildDive>>,
) {
  const run = startGuildDiveBattle(progress, dive);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  return finishGuildDiveFloor(progress, dive, run);
}

test('a dive keeps each cleared floor’s gain up to its capacity and leaves the rest behind', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'catacomb',
    seed: 0,
    members: MEMBERS,
    retreat: [NEVER],
  });
  expect(dive).not.toBeNull();
  const perFloor = PER_FLOOR;
  const fullFloors = FULL_FLOORS;
  const floors = DUNGEONS.catacomb.floors.length;
  expect(perFloor).toBe(16);
  expect(fullFloors).toBe(3);
  expect(diveCarryWeight(DIVE_TUNE.moneyPerFloor, DIVE_TUNE.materialsPerFloor)).toBe(perFloor);

  for (let floor = 1; floor <= fullFloors; floor++) {
    clearFloor(progress, dive!);
    expect(dive!.money).toBe(floor * DIVE_TUNE.moneyPerFloor);
    expect(dive!.materials).toBe(floor * DIVE_TUNE.materialsPerFloor);
    expect(dive!.carryOverflow).toBeUndefined();
  }
  expect(diveCarryAmount(dive!)).toBe(fullFloors * perFloor);

  // The next floor is past full: its gain is left behind instead of added.
  const next = clearFloor(progress, dive!);
  expect(next.end).toBeNull();
  expect(dive!.depth).toBe(fullFloors + 1);
  expect(dive!.money).toBe(fullFloors * DIVE_TUNE.moneyPerFloor);
  expect(dive!.materials).toBe(fullFloors * DIVE_TUNE.materialsPerFloor);
  expect(dive!.carryOverflow).toEqual({
    money: DIVE_TUNE.moneyPerFloor,
    materials: DIVE_TUNE.materialsPerFloor,
  });

  // The rest of the floors clear the dungeon; their gain is left behind too and the result names the total.
  let last = next;
  for (let floor = fullFloors + 2; floor <= floors; floor++) {
    last = clearFloor(progress, dive!);
    expect(last.end).toBe(floor === floors ? 'clear' : null);
  }
  const overflowFloors = floors - fullFloors;
  expect(last.end).toBe('clear');
  expect(dive!.money).toBe(fullFloors * DIVE_TUNE.moneyPerFloor);
  expect(dive!.materials).toBe(fullFloors * DIVE_TUNE.materialsPerFloor);
  expect(dive!.carryOverflow).toEqual({
    money: overflowFloors * DIVE_TUNE.moneyPerFloor,
    materials: overflowFloors * DIVE_TUNE.materialsPerFloor,
  });
  expect(progress.money).toBe(fullFloors * DIVE_TUNE.moneyPerFloor);
  expect(progress.materials).toBe(fullFloors * DIVE_TUNE.materialsPerFloor);
  expect(guildDiveResultModel(progress, dive!).leftBehind).toBe(
    t('dive.carryOverflow', {
      money: overflowFloors * DIVE_TUNE.moneyPerFloor,
      materials: overflowFloors * DIVE_TUNE.materialsPerFloor,
    }),
  );
});

test('a full load turns the dive back when the carry retreat holds', () => {
  const progress = allLeaguesConqueredGuild();
  const fullCarryPct = Math.floor((FULL_FLOORS * PER_FLOOR * 100) / DIVE_TUNE.carryCapacity);
  const dive = createGuildDive(progress, {
    dungeon: 'catacomb',
    seed: 0,
    members: MEMBERS,
    retreat: [{ when: { kind: 'carryAtLeast', pct: fullCarryPct } }],
  });
  expect(dive).not.toBeNull();
  let record = clearFloor(progress, dive!);
  for (let floor = 2; floor <= FULL_FLOORS; floor++) {
    expect(record.end).toBeNull();
    record = clearFloor(progress, dive!);
  }
  expect(record.end).toBe('return');
  expect(dive!.depth).toBe(FULL_FLOORS);
  expect(record.retreat?.held).toBe(0);
  expect(dive!.money).toBe(FULL_FLOORS * DIVE_TUNE.moneyPerFloor);
  expect(dive!.materials).toBe(FULL_FLOORS * DIVE_TUNE.materialsPerFloor);
  expect(dive!.carryOverflow).toBeUndefined();
  expect(progress.money).toBe(dive!.money);
  expect(progress.materials).toBe(dive!.materials);
  expect(guildDiveResultModel(progress, dive!).leftBehind).toBeNull();
});

test.each(DUNGEON_IDS)('the full-load retreat turns the dive back in %s once a floor’s gain stays behind', dungeon => {
  const progress = allLeaguesConqueredGuild();
  const rule = { when: { kind: 'carryAtLeast', pct: 100 } } as const;
  const dive = createGuildDive(progress, { dungeon, seed: 0, members: MEMBERS, retreat: [rule] })!;
  let record = clearFloor(progress, dive);
  for (let floor = 2; floor <= FULL_FLOORS; floor++) record = clearFloor(progress, dive);
  // The load is as heavy as it can get, but nothing has stayed behind yet.
  expect(record.end).toBeNull();
  expect(clearFloor(progress, dive).end).toBe('return');
  expect(dive.depth).toBe(FULL_FLOORS + 1);
  expect(diveCarryAmount(dive)).toBe(DIVE_TUNE.carryCapacity);
  expect(formatRetreat(rule.when)).toBe(t('dive.retreatCarryFull'));
});

test('the carry retreat reads its shares against the capacity and the material weight', () => {
  const view: RetreatView = {
    nextFloor: 2,
    allyHp: 100,
    allyMaxHp: 100,
    allyFell: false,
    mageMp: 0,
    mageMaxMp: 0,
    members: [],
    carry: 48,
    carryCapacity: 60,
    nextOmen: null,
  };
  expect(retreatHolds({ kind: 'carryAtLeast', pct: 80 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'carryAtLeast', pct: 100 }, view)).toBe(false);
  expect(diveCarryWeight(0, 20)).toBe(60);
  const carried: { money: number; materials: number; carryOverflow?: { money: number; materials: number } } = {
    money: 54,
    materials: 0,
  };
  addDiveCarry(carried, DIVE_TUNE.moneyPerFloor, DIVE_TUNE.materialsPerFloor);
  expect(carried.money).toBe(54);
  expect(carried.materials).toBe(0);
  expect(carried.carryOverflow).toEqual({
    money: DIVE_TUNE.moneyPerFloor,
    materials: DIVE_TUNE.materialsPerFloor,
  });
  expect(diveCarryAmount(carried)).toBe(DIVE_TUNE.carryCapacity);
});

test('a version 24 save’s dive in progress is read with the load of its cleared floors', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'catacomb',
    seed: 3,
    members: MEMBERS,
    retreat: [NEVER],
  });
  expect(dive).not.toBeNull();
  for (let floor = 0; floor < 6; floor++) clearFloor(progress, dive!);
  expect(dive!.depth).toBe(6);
  const overflowFloors = 6 - FULL_FLOORS;
  expect(dive!.carryOverflow).toEqual({
    money: overflowFloors * DIVE_TUNE.moneyPerFloor,
    materials: overflowFloors * DIVE_TUNE.materialsPerFloor,
  });

  const current = JSON.parse(JSON.stringify(guildSaveShape(progress))) as RawGuildSave & {
    dives: Record<string, unknown>[];
  };
  expect(ARENA_SAVE_VERSION).toBe(34);
  expect(current.v).toBe(34);
  const { money, materials, carryOverflow, ...oldDive } = current.dives[0]!;
  void money;
  void materials;
  void carryOverflow;
  const previous = { ...current, v: 24, dives: [oldDive] };
  const loaded = readGuildSave(previous, previous);
  expect(loaded.dives).toHaveLength(1);
  expect(loaded.dives[0]?.money).toBe(FULL_FLOORS * DIVE_TUNE.moneyPerFloor);
  expect(loaded.dives[0]?.materials).toBe(FULL_FLOORS * DIVE_TUNE.materialsPerFloor);
  expect(loaded.dives[0]?.carryOverflow).toEqual({
    money: overflowFloors * DIVE_TUNE.moneyPerFloor,
    materials: overflowFloors * DIVE_TUNE.materialsPerFloor,
  });
  expect(loaded.dives[0]?.depth).toBe(6);
});
