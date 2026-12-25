import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { DUNGEON_WEAR_TUNE, DIVE_TUNE } from '../../src/data/dive.ts';
import {
  dungeonWearOf,
  dungeonWearRewardMul,
  dungeonWearRewardPct,
  dungeonWearStage,
  finishArenaMatch,
  startArenaBattle,
} from '../../src/logic/arena.ts';
import { createGuildDive, finishGuildDiveFloor, startGuildDiveBattle } from '../../src/logic/guildDive.ts';
import { ARENA_SAVE_VERSION, guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import { dungeonCardsModel } from '../../src/ui/screens/dungeons.ts';
import { guildDiveResultModel } from '../../src/ui/result/diveModel.ts';
import { allLeaguesConqueredGuild, noviceConqueredGuild } from '../fixtures.ts';
import saveV19Raw from '../fixtures/save-v19.json?raw';

const MEMBERS = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;

// Clear the dive's next floor outright, so the test reads the wear and reward without depending on a fight.
function clearFloor(
  progress: ReturnType<typeof allLeaguesConqueredGuild>,
  dive: NonNullable<ReturnType<typeof createGuildDive>>,
): void {
  const run = startGuildDiveBattle(progress, dive);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  finishGuildDiveFloor(progress, dive, run);
}

function diveTo(
  progress: ReturnType<typeof allLeaguesConqueredGuild>,
  dungeon: 'forest' | 'cave' | 'catacomb',
  floors: number,
): NonNullable<ReturnType<typeof createGuildDive>> {
  const dive = createGuildDive(progress, {
    dungeon,
    seed: 0,
    members: MEMBERS,
    retreat: [{ when: { kind: 'reachedFloor', floor: floors } }],
  });
  expect(dive).not.toBeNull();
  while (!dive!.end) clearFloor(progress, dive!);
  return dive!;
}

test('wear falls from full reward at none to the smallest share at the cap, in three named stages', () => {
  expect(dungeonWearRewardMul(0)).toBe(1);
  expect(dungeonWearRewardMul(DUNGEON_WEAR_TUNE.max)).toBeCloseTo(DUNGEON_WEAR_TUNE.minRewardPct / 100);
  expect(dungeonWearRewardPct(0)).toBe(100);
  expect(DUNGEON_WEAR_TUNE.minRewardPct).toBe(50);
  expect(dungeonWearRewardPct(DUNGEON_WEAR_TUNE.max)).toBe(50);
  expect(dungeonWearStage(0)).toBe('quiet');
  expect(dungeonWearStage(DUNGEON_WEAR_TUNE.quietBelow - 1)).toBe('quiet');
  expect(dungeonWearStage(DUNGEON_WEAR_TUNE.quietBelow)).toBe('rough');
  expect(dungeonWearStage(DUNGEON_WEAR_TUNE.roughBelow - 1)).toBe('rough');
  expect(dungeonWearStage(DUNGEON_WEAR_TUNE.roughBelow)).toBe('worn');
  expect(dungeonWearStage(DUNGEON_WEAR_TUNE.max)).toBe('worn');
  expect(dungeonWearRewardMul(DUNGEON_WEAR_TUNE.max + 5)).toBeCloseTo(DUNGEON_WEAR_TUNE.minRewardPct / 100);
});

test('a dungeon trodden by repeated dives pays less each time, and the result names what the wear cut', () => {
  const progress = allLeaguesConqueredGuild();
  const firstDive = diveTo(progress, 'forest', 1);
  expect(firstDive.end).toBe('return');
  expect(firstDive.depth).toBe(1);
  expect(firstDive.money).toBe(DIVE_TUNE.moneyPerFloor);
  expect(firstDive.materials).toBe(DIVE_TUNE.materialsPerFloor);
  expect(firstDive.wearCut).toBeUndefined();
  expect(progress.dungeonWear.forest).toBe(1);
  expect(guildDiveResultModel(progress, firstDive).wear).toBeNull();

  const secondDive = diveTo(progress, 'forest', 1);
  expect(secondDive.money).toBeLessThan(firstDive.money);
  expect(secondDive.materials).toBeLessThan(firstDive.materials);
  expect(secondDive.wearCut).toEqual({
    money: DIVE_TUNE.moneyPerFloor - secondDive.money,
    materials: DIVE_TUNE.materialsPerFloor - secondDive.materials,
  });
  expect(progress.dungeonWear.forest).toBe(2);
  expect(guildDiveResultModel(progress, secondDive).wear).toBe(
    t('dive.wearCut', {
      money: secondDive.wearCut!.money,
      materials: secondDive.wearCut!.materials,
    }),
  );
});

test('a guild with only one dungeon open still wears it, and the reward stays at or above the floor', () => {
  const progress = noviceConqueredGuild();
  let lowest = Number.POSITIVE_INFINITY;
  for (let dive = 0; dive < 30; dive++) {
    const run = diveTo(progress, 'forest', 1);
    lowest = Math.min(lowest, run.money);
  }
  expect(progress.dungeonWear.forest).toBe(DUNGEON_WEAR_TUNE.max);
  expect(lowest).toBeGreaterThanOrEqual(Math.floor((DIVE_TUNE.moneyPerFloor * DUNGEON_WEAR_TUNE.minRewardPct) / 100));
  expect(dungeonCardsModel(progress).some(card => card.wearShown)).toBe(true);
});

test('a dive in another dungeon and an arena match let a dungeon settle and its reward recover', () => {
  const progress = allLeaguesConqueredGuild();
  diveTo(progress, 'forest', 5);
  expect(progress.dungeonWear.forest).toBe(5);
  diveTo(progress, 'forest', 2);
  expect(progress.dungeonWear.forest).toBe(7);
  // A deeper dive lets the wear pass the point where its cut shows below the recovered reward.
  diveTo(progress, 'forest', 3);
  expect(progress.dungeonWear.forest).toBe(10);
  const cut = diveTo(progress, 'forest', 1);
  expect(progress.dungeonWear.forest).toBe(11);
  expect(cut.wearCut).toBeDefined();
  const cutMoney = cut.money;

  // A dive in the cave lets the forest settle by one.
  const cave = diveTo(progress, 'cave', 1);
  expect(cave.money).toBe(DIVE_TUNE.moneyPerFloor);
  expect(progress.dungeonWear.cave).toBe(1);
  expect(progress.dungeonWear.forest).toBe(10);

  // An arena match lets every dungeon settle by two, whether won or lost.
  for (const won of [true, false]) {
    progress.dungeonWear.forest = 7;
    progress.dungeonWear.cave = 7;
    const run = startArenaBattle(progress, 0, 1);
    const fallen = won ? run.enemies : run.allies;
    for (const unit of fallen) {
      unit.hp = 0;
      unit.alive = false;
    }
    run.done = true;
    finishArenaMatch(progress, 0, run);
    expect(progress.dungeonWear.forest).toBe(5);
    expect(progress.dungeonWear.cave).toBe(5);
  }

  expect(progress.dungeonWear.forest).toBe(5);
  const recovered = diveTo(progress, 'forest', 1);
  expect(recovered.money).toBeGreaterThan(cutMoney);
  expect(recovered.money).toBe(Math.floor(DIVE_TUNE.moneyPerFloor * dungeonWearRewardMul(5)));
});

test('the dungeon cards and the saved guild show each dungeon’s wear and reward share', () => {
  const progress = allLeaguesConqueredGuild();
  progress.dungeonWear.forest = DUNGEON_WEAR_TUNE.quietBelow;
  progress.dungeonWear.cave = DUNGEON_WEAR_TUNE.max;
  progress.dungeonWear.catacomb = DUNGEON_WEAR_TUNE.roughBelow;
  const cards = dungeonCardsModel(progress);
  const forest = cards.find(card => card.id === 'forest')!;
  const cave = cards.find(card => card.id === 'cave')!;
  expect(forest.wearStage).toBe('rough');
  expect(forest.wearLabel).toBe(t('dungeon.wear.rough'));
  expect(cave.wearStage).toBe('worn');
  expect(cave.rewardLabel).toBe(t('dungeon.rewardPct', { pct: 50 }));
  expect(cards.find(card => card.id === 'catacomb')!.wearStage).toBe('worn');

  const saved = JSON.parse(JSON.stringify(guildSaveShape(progress))) as RawGuildSave;
  expect(saved.v).toBe(ARENA_SAVE_VERSION);
  const loaded = readGuildSave(saved, saved);
  expect(dungeonWearOf(loaded.dungeonWear, 'forest')).toBe(DUNGEON_WEAR_TUNE.quietBelow);
  expect(dungeonWearOf(loaded.dungeonWear, 'catacomb')).toBe(DUNGEON_WEAR_TUNE.roughBelow);
  expect(dungeonWearOf(loaded.dungeonWear, 'cave')).toBe(DUNGEON_WEAR_TUNE.max);
});

test('a save from the version before wear reads every dungeon as quiet', () => {
  const raw = JSON.parse(saveV19Raw) as RawGuildSave;
  const loaded = readGuildSave(raw, raw);
  expect(loaded.dungeonWear).toEqual({ forest: 0, cave: 0, catacomb: 0 });
  expect(loaded.cleared).toBe(15);
});
