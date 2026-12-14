import { expect, test } from 'vitest';
import { APPRENTICE_TUNE, FACILITY_TUNE, GUILD_TUNE } from '../../src/data/guild.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import {
  apprenticeExperience,
  appointApprentice,
  appointTeacher,
  buildFacility,
  deployedMembers,
  dismissMember,
  facilityCost,
  facilityStage,
  finishArenaMatch,
  memberAtPersonalCap,
  memberLevel,
  openTrainingHall,
  readyMemberIds,
  retireMember,
  rosterCap,
  startArenaBattle,
  teacherCap,
  teacherEligible,
  trainingHallOpen,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { createGuildDive, runGuildDive } from '../../src/logic/guildDive.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { allLeaguesConqueredGuild, freshGuild } from '../fixtures.ts';
import { loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';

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

// The guild can pay for everything the facility tests build, and every member has grown to its cap.
function richGuild(): GuildProgress {
  const progress = allLeaguesConqueredGuild();
  progress.money = 10000;
  progress.materials = 10000;
  for (const id of progress.roster) progress.memberExp[id] = experienceForLevel(GROWTH_TUNE.maxLevel);
  return progress;
}

// A battle whose enemies are already down, for the match end that teaches an apprentice.
function win(progress: GuildProgress, index: number): void {
  const run = startArenaBattle(progress, index, 1);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  finishArenaMatch(progress, index, run);
}

test('the training hall opens when a member first reaches its own cap and stays open after it leaves', () => {
  const progress = allLeaguesConqueredGuild();
  progress.money = 10000;
  progress.materials = 10000;
  for (const id of progress.roster) progress.memberExp[id] = experienceForLevel(10);
  expect(trainingHallOpen(progress)).toBe(false);
  expect(buildFacility(progress, 'training')).toBe(false);

  progress.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
  expect(memberAtPersonalCap(progress, 'swordsman-1')).toBe(true);
  expect(trainingHallOpen(progress)).toBe(true);
  expect(buildFacility(progress, 'training')).toBe(true);

  // The guild remembers the unlock, so a member who leaves does not close the hall again.
  const leaving = allLeaguesConqueredGuild();
  leaving.money = 10000;
  leaving.materials = 10000;
  for (const id of leaving.roster) leaving.memberExp[id] = experienceForLevel(10);
  leaving.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
  expect(openTrainingHall(leaving)).toBe(true);
  expect(dismissMember(leaving, 'swordsman-1')).toBe(true);
  expect(trainingHallOpen(leaving)).toBe(true);
  expect(buildFacility(leaving, 'training')).toBe(true);
});

test('a barracks stage pays its cost and opens more places in the roster', () => {
  const progress = freshGuild();
  const cost = facilityCost(progress, 'barracks')!;
  expect(facilityStage(progress, 'barracks')).toBe(0);
  expect(rosterCap(progress)).toBe(GUILD_TUNE.rosterCap);

  progress.money = cost.money - 1;
  progress.materials = cost.materials;
  expect(buildFacility(progress, 'barracks')).toBe(false);
  expect(facilityStage(progress, 'barracks')).toBe(0);
  expect(progress.money).toBe(cost.money - 1);
  expect(progress.materials).toBe(cost.materials);

  progress.money = cost.money;
  expect(buildFacility(progress, 'barracks')).toBe(true);
  expect(progress.money).toBe(0);
  expect(progress.materials).toBe(0);
  expect(facilityStage(progress, 'barracks')).toBe(1);
  expect(rosterCap(progress)).toBe(GUILD_TUNE.rosterCap + FACILITY_TUNE.barracks.placesPerStage);
});

test('a facility asks money and materials at each stage and stops at its last stage', () => {
  const progress = richGuild();
  progress.money = 10000;
  progress.materials = 10000;
  let spentMoney = 0;
  let spentMaterials = 0;
  for (let stage = 0; stage < FACILITY_TUNE.training.costs.length; stage++) {
    const cost = facilityCost(progress, 'training')!;
    spentMoney += cost.money;
    spentMaterials += cost.materials;
    expect(buildFacility(progress, 'training')).toBe(true);
    expect(facilityStage(progress, 'training')).toBe(stage + 1);
  }
  expect(progress.money).toBe(10000 - spentMoney);
  expect(progress.materials).toBe(10000 - spentMaterials);
  expect(facilityCost(progress, 'training')).toBeNull();
  expect(buildFacility(progress, 'training')).toBe(false);
});

test('only a member at its own cap or a retiree may teach, up to the training hall places', () => {
  const progress = richGuild();
  expect(teacherEligible(progress, 'swordsman-1')).toBe(true);
  expect(teacherCap(progress)).toBe(0);
  expect(appointTeacher(progress, 'swordsman-1')).toBe(false);

  expect(buildFacility(progress, 'training')).toBe(true);
  expect(teacherCap(progress)).toBe(FACILITY_TUNE.training.placesPerStage);
  expect(appointTeacher(progress, 'swordsman-1')).toBe(true);
  expect(progress.teachers).toContain('swordsman-1');
  expect(progress.arenaParty.members).not.toContain('swordsman-1');
  expect(appointTeacher(progress, 'archer-1')).toBe(false);

  const retiredGuild = richGuild();
  expect(buildFacility(retiredGuild, 'training')).toBe(true);
  expect(retireMember(retiredGuild, 'archer-1')).toBe(true);
  expect(teacherEligible(retiredGuild, 'archer-1')).toBe(true);
  expect(appointTeacher(retiredGuild, 'archer-1')).toBe(true);

  const young = freshGuild();
  young.money = 10000;
  young.materials = 10000;
  expect(buildFacility(young, 'training')).toBe(false);
  expect(memberAtPersonalCap(young, 'swordsman-1')).toBe(false);
  expect(teacherEligible(young, 'swordsman-1')).toBe(false);
  expect(appointTeacher(young, 'swordsman-1')).toBe(false);
});

test('an apprentice gains experience when a dive or a match ends and stops at its cap', () => {
  const progress = richGuild();
  expect(buildFacility(progress, 'training')).toBe(true);
  expect(appointTeacher(progress, 'swordsman-1')).toBe(true);
  expect(appointApprentice(progress, 'swordsman-1', 'archer-1')).toBe(true);
  expect(progress.apprentices['swordsman-1']).toBe('archer-1');

  const teacherLevel = memberLevel(progress, 'swordsman-1');
  expect(teacherLevel).toBe(GROWTH_TUNE.maxLevel);
  const gain = apprenticeExperience(teacherLevel);
  expect(gain).toBe(APPRENTICE_TUNE.expBase + APPRENTICE_TUNE.expPerTeacherLevel * teacherLevel);
  expect(apprenticeExperience(1)).toBeLessThan(gain);

  const start = experienceForLevel(10);
  progress.memberExp['archer-1'] = start;
  win(progress, 0);
  expect(progress.memberExp['archer-1']).toBe(start + gain);

  const result = runGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: ['mage-1'],
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  });
  expect(result).not.toBeNull();
  expect(progress.memberExp['archer-1']).toBe(start + gain * 2);

  // A member at its cap takes no more in: the rest of the lesson is dropped.
  progress.memberExp['archer-1'] = experienceForLevel(GROWTH_TUNE.maxLevel) - 1;
  win(progress, 0);
  expect(progress.memberExp['archer-1']).toBe(experienceForLevel(GROWTH_TUNE.maxLevel));
});

test('a teacher and an apprentice neither deploy nor dive', () => {
  const progress = richGuild();
  expect(buildFacility(progress, 'training')).toBe(true);
  expect(appointTeacher(progress, 'swordsman-1')).toBe(true);
  expect(appointApprentice(progress, 'swordsman-1', 'archer-1')).toBe(true);

  for (const id of ['swordsman-1', 'archer-1']) {
    expect(readyMemberIds(progress)).not.toContain(id);
    expect(deployedMembers(progress).map(member => member.id)).not.toContain(id);
    expect(createGuildDive(progress, { dungeon: 'forest', seed: 0, members: [id], retreat: [NEVER] })).toBeNull();
  }
});

test('the save keeps the facilities, the teachers and their apprentices', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  progress.money = 10000;
  progress.materials = 10000;
  progress.barracksStage = 0;
  progress.trainingStage = 0;
  progress.retired = [];
  progress.teachers = [];
  progress.apprentices = {};
  progress.memberExp['swordsman-2'] = experienceForLevel(GROWTH_TUNE.maxLevel);
  expect(buildFacility(progress, 'barracks')).toBe(true);
  expect(buildFacility(progress, 'training')).toBe(true);
  progress.retired.push('swordsman-2');
  expect(appointTeacher(progress, 'swordsman-2')).toBe(true);
  expect(appointApprentice(progress, 'swordsman-2', 'archer-1')).toBe(true);

  writeGuildProgress(progress);
  const loaded = loadGuildProgress();
  expect(loaded.barracksStage).toBe(1);
  expect(loaded.trainingStage).toBe(1);
  expect(loaded.teachers).toEqual(['swordsman-2']);
  expect(loaded.apprentices).toEqual({ 'swordsman-2': 'archer-1' });
  expect(loaded.trainingOpen).toBe(true);
  expect(rosterCap(loaded)).toBe(rosterCap(progress));
});
