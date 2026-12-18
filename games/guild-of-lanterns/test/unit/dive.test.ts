import { expect, test } from 'vitest';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { GAMBITS } from '../../src/data/gambits.ts';
import { createBattle, stepBattle } from '../../src/logic/battle.ts';
import { createDive, finishFloor, runDive, startDiveBattle, type DiveState } from '../../src/logic/dive.ts';
import { retreatHolds, retreatRowHolds, type RetreatView } from '../../src/logic/retreat.ts';

const NEVER = [{ when: { kind: 'never' } }] as const;

// Clear every floor without fighting, so only the retreat rows decide where the dive ends.
function clearEveryFloor(dive: DiveState): void {
  while (!dive.end) {
    const run = startDiveBattle(dive);
    for (const enemy of run.enemies) enemy.alive = false;
    run.done = true;
    finishFloor(dive, run);
  }
}

test('the same seed and settings give the same dive', () => {
  const options = { dungeon: 'forest', seed: 123, level: 5, gambits: GAMBITS.jack, retreat: NEVER } as const;
  expect(runDive(options)).toEqual(runDive(options));
});

test('the party starts a floor with the HP and life it carried', () => {
  const run = createBattle({
    encounter: 'field',
    seed: 1,
    level: 1,
    gambits: GAMBITS.naive,
    start: [
      { hp: 10, mp: 0, spirit: 4, alive: true },
      { hp: 0, mp: 0, spirit: 0, alive: false },
      { hp: 20, mp: 0, spirit: 6, alive: true },
      { hp: 15, mp: 9, spirit: 0, alive: true },
    ],
  });
  expect(run.allies[0].hp).toBe(10);
  expect(run.allies[0].spirit).toBe(4);
  expect(run.allies[1].alive).toBe(false);
  expect(run.allies[1].hp).toBe(0);
  expect(run.allies[2].spirit).toBe(6);
  expect(run.allies[3].mp).toBe(9);
});

test('a won floor carries its wounds and rest into the next battle', () => {
  const dive = createDive({ dungeon: 'forest', seed: 1, level: 5, gambits: GAMBITS.focus, retreat: NEVER });
  const first = startDiveBattle(dive);
  while (!first.done) stepBattle(first);
  finishFloor(dive, first);
  expect(dive.end).toBe(null);
  const carried = dive.members.map(member => member.hp);
  const second = startDiveBattle(dive);
  expect(second.allies.map(ally => ally.hp)).toEqual(carried);
});

test('the retreat row reads the cleared floor, a fallen ally and the shares', () => {
  const view: RetreatView = {
    nextFloor: 3,
    allyHp: 40,
    allyMaxHp: 100,
    allyFell: true,
    mageMp: 8,
    mageMaxMp: 20,
    members: [
      { hp: 0, maxHp: 50, alive: false },
      { hp: 40, maxHp: 100, alive: true },
    ],
    carry: 48,
    carryCapacity: 60,
    nextOmen: 'flying',
  };
  expect(retreatHolds({ kind: 'never' }, view)).toBe(false);
  expect(retreatHolds({ kind: 'reachedFloor', floor: 2 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'reachedFloor', floor: 3 }, view)).toBe(false);
  expect(retreatHolds({ kind: 'allyFell' }, view)).toBe(true);
  expect(retreatHolds({ kind: 'allyHpBelow', pct: 40 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'allyHpBelow', pct: 30 }, view)).toBe(false);
  expect(retreatHolds({ kind: 'anyAllyHpBelow', pct: 70 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'anyAllyHpBelow', pct: 30 }, view)).toBe(false);
  expect(retreatHolds({ kind: 'mageMpBelow', pct: 40 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'mageMpBelow', pct: 30 }, view)).toBe(false);
  expect(retreatHolds({ kind: 'carryAtLeast', pct: 80 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'carryAtLeast', pct: 50 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'carryAtLeast', pct: 100 }, view)).toBe(false);
  expect(retreatHolds({ kind: 'carryAtLeast', pct: 81 }, { ...view, carry: 48 })).toBe(false);
  expect(retreatHolds({ kind: 'carryAtLeast', pct: 100 }, { ...view, carry: 60 })).toBe(true);
  expect(retreatHolds({ kind: 'nextFloorOmen', omen: 'flying' }, view)).toBe(true);
  expect(retreatHolds({ kind: 'nextFloorOmen', omen: 'tough' }, view)).toBe(false);
});

test('the one-ally HP retreat holds when one living ally is at or below the share, never for a downed ally', () => {
  const view: RetreatView = {
    nextFloor: 3,
    allyHp: 240,
    allyMaxHp: 400,
    allyFell: true,
    mageMp: 0,
    mageMaxMp: 0,
    members: [
      { hp: 0, maxHp: 100, alive: false },
      { hp: 40, maxHp: 100, alive: true },
      { hp: 100, maxHp: 100, alive: true },
      { hp: 100, maxHp: 100, alive: true },
    ],
    carry: 0,
    carryCapacity: 60,
    nextOmen: null,
  };
  // The party total is 60%, but the one ally at 40% is enough to turn back.
  expect(retreatHolds({ kind: 'allyHpBelow', pct: 50 }, view)).toBe(false);
  expect(retreatHolds({ kind: 'anyAllyHpBelow', pct: 50 }, view)).toBe(true);
  expect(retreatHolds({ kind: 'anyAllyHpBelow', pct: 30 }, view)).toBe(false);

  const downedOnly: RetreatView = {
    ...view,
    allyHp: 300,
    members: [
      { hp: 0, maxHp: 100, alive: false },
      { hp: 100, maxHp: 100, alive: true },
      { hp: 100, maxHp: 100, alive: true },
      { hp: 100, maxHp: 100, alive: true },
    ],
  };
  expect(retreatHolds({ kind: 'anyAllyHpBelow', pct: 70 }, downedOnly)).toBe(false);
});

test('a dive turns back after a floor when one living ally is below the share, not for a downed ally', () => {
  const low = createDive({
    dungeon: 'forest',
    seed: 1,
    level: 5,
    gambits: GAMBITS.focus,
    retreat: [{ when: { kind: 'anyAllyHpBelow', pct: 30 } }],
  });
  const lowRun = startDiveBattle(low);
  for (const enemy of lowRun.enemies) enemy.alive = false;
  lowRun.done = true;
  lowRun.allies[0]!.hp = Math.floor(lowRun.allies[0]!.maxHp * 0.1);
  finishFloor(low, lowRun);
  expect(low.end).toBe('return');
  expect(low.depth).toBe(1);
  expect(low.records[0]?.retreat?.held).toBe(0);

  const downed = createDive({
    dungeon: 'forest',
    seed: 1,
    level: 5,
    gambits: GAMBITS.focus,
    retreat: [{ when: { kind: 'anyAllyHpBelow', pct: 70 } }],
  });
  const downedRun = startDiveBattle(downed);
  for (const enemy of downedRun.enemies) enemy.alive = false;
  downedRun.done = true;
  downedRun.allies[1]!.hp = 0;
  downedRun.allies[1]!.alive = false;
  finishFloor(downed, downedRun);
  expect(downed.end).toBe(null);
});

test('a dive that turns back after the first floor carries that depth home', () => {
  const result = runDive({
    dungeon: 'forest',
    seed: 1,
    level: 5,
    gambits: GAMBITS.focus,
    retreat: [{ when: { kind: 'never' } }, { when: { kind: 'reachedFloor', floor: 1 } }],
  });
  expect(result.end).toBe('return');
  expect(result.depth).toBe(1);
  expect(result.exp).toBe(DIVE_TUNE.expPerFloor);
  expect(result.money).toBe(DIVE_TUNE.moneyPerFloor);
  expect(result.floors).toHaveLength(1);
  expect(result.floors[0].retreat?.held).toBe(1);
});

test('a retreat on the first floor turns the party back right after that floor is cleared', () => {
  const dive = createDive({
    dungeon: 'forest',
    seed: 1,
    level: 5,
    gambits: GAMBITS.focus,
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  });
  clearEveryFloor(dive);
  expect(dive.end).toBe('return');
  expect(dive.depth).toBe(1);
  expect(dive.records).toHaveLength(1);
  expect(dive.records[0]?.retreat?.held).toBe(0);
});

test('a retreat on the last floor reads the same as clearing the dungeon', () => {
  const lastFloor = DUNGEONS.forest.floors.length;
  const never = createDive({ dungeon: 'forest', seed: 1, level: 5, gambits: GAMBITS.focus, retreat: NEVER });
  clearEveryFloor(never);
  const last = createDive({
    dungeon: 'forest',
    seed: 1,
    level: 5,
    gambits: GAMBITS.focus,
    retreat: [{ when: { kind: 'reachedFloor', floor: lastFloor } }],
  });
  clearEveryFloor(last);
  expect(never.end).toBe('clear');
  expect(last.end).toBe(never.end);
  expect(last.depth).toBe(never.depth);
});

test('the retreat rows read from the top, and the first row that holds turns the party back', () => {
  const view: RetreatView = {
    nextFloor: 3,
    allyHp: 40,
    allyMaxHp: 100,
    allyFell: false,
    mageMp: 8,
    mageMaxMp: 20,
    members: [{ hp: 40, maxHp: 100, alive: true }],
    carry: 48,
    carryCapacity: 60,
    nextOmen: 'flying',
  };
  expect(retreatRowHolds([{ when: { kind: 'never' } }, { when: { kind: 'reachedFloor', floor: 2 } }], view)).toBe(1);
  expect(retreatRowHolds([{ when: { kind: 'reachedFloor', floor: 2 } }, { when: { kind: 'never' } }], view)).toBe(0);
  expect(retreatRowHolds([{ when: { kind: 'never' } }, { when: { kind: 'allyFell' } }], view)).toBe(null);
});

test('finishing a floor past a wipe ends the dive with no reward', () => {
  const dive = createDive({ dungeon: 'forest', seed: 1, level: 5, gambits: GAMBITS.focus, retreat: NEVER });
  const run = startDiveBattle(dive);
  for (const ally of run.allies) ally.alive = false;
  run.done = true;
  const record = finishFloor(dive, run);
  expect(record.end).toBe('wipe');
  expect(dive.end).toBe('wipe');
  expect(dive.exp).toBe(0);
  expect(dive.money).toBe(0);
});
