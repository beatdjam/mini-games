import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { GAMBITS } from '../../src/data/gambits.ts';
import { OMEN_KINDS } from '../../src/data/omen.ts';
import { createDive, finishFloor, startDiveBattle } from '../../src/logic/dive.ts';
import { createGuildDive, finishGuildDiveFloor, startGuildDiveBattle } from '../../src/logic/guildDive.ts';
import {
  deepestClearedFloor,
  floorOmen,
  floorRevealed,
  partyHasArcher,
  recordClearedFloor,
  visibleFloorCount,
} from '../../src/logic/guild/floorOmen.ts';
import { makeRetreatCondition } from '../../src/logic/save/page.ts';
import { guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import { retreatHolds, type RetreatView } from '../../src/logic/retreat.ts';
import { allLeaguesConqueredGuild, noviceConqueredBeforeBossGuild, noviceConqueredGuild } from '../fixtures.ts';

// Clear the floor without fighting, so only the retreat rows decide where the dive ends.
function clearGuildFloor(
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

test('each floor reads one omen word from its enemies, the lord first and then flight, a tough body or the horde', () => {
  expect(OMEN_KINDS).toEqual(['flying', 'tough', 'horde', 'lord']);
  expect(floorOmen('sky')).toBe('flying');
  expect(floorOmen('gale')).toBe('flying');
  expect(floorOmen('mixed')).toBe('flying');
  expect(floorOmen('guard')).toBe('tough');
  expect(floorOmen('brute')).toBe('flying');
  expect(floorOmen('pack')).toBe('horde');
  expect(floorOmen('ambush')).toBe('horde');
  expect(floorOmen('crypt')).toBe('horde');
  expect(floorOmen('lord')).toBe('lord');
  expect(OMEN_KINDS.map(omen => t(`omen.${omen}`))).toEqual(['飛ぶ気配', '硬い気配', '群れの気配', '主の気配']);
});

test('the departure shows the entrance and two floors ahead, and one more with an archer in the party', () => {
  const progress = noviceConqueredBeforeBossGuild();
  expect(deepestClearedFloor(progress, 'forest')).toBe(0);
  expect(visibleFloorCount(false)).toBe(1 + DIVE_TUNE.omenFloorsAhead);
  expect(visibleFloorCount(true)).toBe(1 + DIVE_TUNE.omenFloorsAhead + DIVE_TUNE.omenArcherBonus);
  expect(floorRevealed(progress, 'forest', 0, false)).toBe(true);
  expect(floorRevealed(progress, 'forest', 1, false)).toBe(true);
  expect(floorRevealed(progress, 'forest', 2, false)).toBe(true);
  expect(floorRevealed(progress, 'forest', 3, false)).toBe(false);
  expect(floorRevealed(progress, 'forest', 4, false)).toBe(false);
  expect(floorRevealed(progress, 'forest', 3, true)).toBe(true);
  expect(floorRevealed(progress, 'forest', 4, true)).toBe(false);
  expect(partyHasArcher(progress, ['swordsman-1', 'archer-1'])).toBe(true);
  expect(partyHasArcher(progress, ['swordsman-1', 'mage-1'])).toBe(false);
});

test('floors the guild has cleared before stay visible, and a defeated boss counts every floor as cleared', () => {
  const progress = noviceConqueredBeforeBossGuild();
  recordClearedFloor(progress, 'forest', 4);
  expect(progress.dungeonRecords.forest.deepest).toBe(4);
  expect(deepestClearedFloor(progress, 'forest')).toBe(4);
  expect(floorRevealed(progress, 'forest', 2, false)).toBe(true);
  expect(floorRevealed(progress, 'forest', 3, false)).toBe(true);
  expect(floorRevealed(progress, 'forest', 4, false)).toBe(false);

  const defeated = noviceConqueredGuild();
  expect(deepestClearedFloor(defeated, 'forest')).toBe(5);
  expect(floorRevealed(defeated, 'forest', 4, false)).toBe(true);
});

test('the next-floor omen retreat holds on the matching omen and lets the party go on otherwise', () => {
  const view: RetreatView = {
    nextFloor: 2,
    allyHp: 100,
    allyMaxHp: 100,
    allyFell: false,
    mageMp: 10,
    mageMaxMp: 10,
    members: [{ hp: 100, maxHp: 100, alive: true }],
    nextOmen: 'tough',
    carry: 0,
    carryCapacity: 60,
  };
  expect(retreatHolds({ kind: 'nextFloorOmen', omen: 'tough' }, view)).toBe(true);
  expect(retreatHolds({ kind: 'nextFloorOmen', omen: 'flying' }, view)).toBe(false);
  expect(makeRetreatCondition('nextFloorOmen', { kind: 'never' }, 5)).toEqual({
    kind: 'nextFloorOmen',
    omen: DIVE_TUNE.defaultRetreatOmen,
  });
  expect(makeRetreatCondition('nextFloorOmen', { kind: 'nextFloorOmen', omen: 'lord' }, 5)).toEqual({
    kind: 'nextFloorOmen',
    omen: 'lord',
  });
});

test('a guild dive turns back after the floor before a matching omen, and records the floors it cleared', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'],
    retreat: [{ when: { kind: 'nextFloorOmen', omen: 'tough' } }],
  })!;
  expect(dive).not.toBeNull();

  // Forest floors 1-3 are flying omens; floor 4 is the tough guard, so the party clears three and turns back.
  const first = clearGuildFloor(progress, dive);
  expect(first.end).toBe(null);
  expect(first.retreat?.held).toBe(null);
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 1, clears: 0 });
  const second = clearGuildFloor(progress, dive);
  expect(second.end).toBe(null);
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 2, clears: 0 });
  const third = clearGuildFloor(progress, dive);
  expect(third.end).toBe('return');
  expect(third.retreat?.held).toBe(0);
  expect(dive.depth).toBe(3);
  expect(progress.dungeonRecords.forest).toEqual({ deepest: 3, clears: 0 });
  expect(dive.depthRecord).toEqual({ before: 0, after: 3, cleared: false });
  expect(floorRevealed(progress, 'forest', 2, false)).toBe(true);
  expect(floorRevealed(progress, 'forest', 3, false)).toBe(false);
});

test('the trial dive also turns back when the next floor has the chosen omen', () => {
  const dive = createDive({
    dungeon: 'forest',
    seed: 1,
    level: 5,
    gambits: GAMBITS.focus,
    retreat: [{ when: { kind: 'nextFloorOmen', omen: 'flying' } }],
  });
  const run = startDiveBattle(dive);
  for (const enemy of run.enemies) enemy.alive = false;
  run.done = true;
  const record = finishFloor(dive, run);
  expect(record.end).toBe('return');
  expect(record.retreat?.held).toBe(0);
  expect(dive.depth).toBe(1);
});

test('the cleared floors and a next-floor omen retreat stay through the save, and version 23 fills them from old dives', () => {
  const progress = allLeaguesConqueredGuild();
  recordClearedFloor(progress, 'cave', 3);
  const dive = createGuildDive(progress, {
    dungeon: 'cave',
    seed: 0,
    members: ['swordsman-1', 'archer-1'],
    retreat: [{ when: { kind: 'nextFloorOmen', omen: 'lord' } }],
  })!;
  expect(dive).not.toBeNull();
  dive.end = 'return';
  const saved = JSON.parse(JSON.stringify(guildSaveShape(progress))) as RawGuildSave;
  const loaded = readGuildSave(saved, saved);
  expect(loaded.dungeonRecords.cave).toEqual({ deepest: 3, clears: 0 });
  expect(loaded.diveParties.find(party => party.destination === 'cave')?.retreat).toEqual([
    { when: { kind: 'nextFloorOmen', omen: 'lord' } },
  ]);

  const older = JSON.parse(JSON.stringify(saved)) as RawGuildSave;
  older.v = 23;
  older.dungeonCleared = undefined;
  older.dives = [{ dungeon: 'cave', depth: 2 }];
  older.settledDives = [{ dungeon: 'forest', depth: 4 }];
  const migrated = readGuildSave(older, older);
  expect(migrated.dungeonRecords).toEqual({
    forest: { deepest: 4, clears: 0 },
    cave: { deepest: 2, clears: 0 },
    catacomb: { deepest: 0, clears: 0 },
  });
});
