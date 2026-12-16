import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { FACILITY_TUNE } from '../../src/data/guild.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import {
  appointApprentice,
  appointTeacher,
  buildFacility,
  partyGroupCap,
  removeApprentice,
  removeTeacher,
  rosterCap,
  teacherCap,
} from '../../src/logic/arena.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import {
  facilityApprenticeChoices,
  facilityCards,
  facilitySlots,
  facilityTeacherChoices,
} from '../../src/ui/screens/facilities.ts';
import { rosterCardModel } from '../../src/ui/screens/roster.ts';

// A guild that can pay for every stage, with its first swordsman grown to its own cap.
function richGuild() {
  const arena = allLeaguesConqueredGuild();
  arena.money = 1000;
  arena.materials = 1000;
  arena.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
  return arena;
}

test('the facility cards show the stage, the numbers and the next price', () => {
  const arena = richGuild();
  const [barracks, warRoom, training] = facilityCards(arena);
  expect(barracks?.name).toBe(t('guild.facility.barracks'));
  expect(barracks?.stage).toBe(t('guild.facilityStage', { n: 0, max: FACILITY_TUNE.barracks.costs.length }));
  expect(barracks?.effect).toBe(t('guild.facilityRoster', { n: rosterCap(arena) }));
  expect(barracks?.cost).toEqual(FACILITY_TUNE.barracks.costs[0]);
  expect(barracks?.button).toBe(t('guild.facilityBuild'));
  expect(barracks?.buildable).toBe(true);

  expect(warRoom?.name).toBe(t('guild.facility.warRoom'));
  expect(warRoom?.stage).toBe(t('guild.facilityStage', { n: 0, max: FACILITY_TUNE.warRoom.costs.length }));
  expect(warRoom?.effect).toBe(t('guild.facilityParties', { n: partyGroupCap(arena) }));
  expect(warRoom?.gain).toBe(t('guild.facilityPartiesNext', { n: FACILITY_TUNE.warRoom.placesPerStage }));
  expect(warRoom?.cost).toEqual(FACILITY_TUNE.warRoom.costs[0]);
  expect(warRoom?.buildable).toBe(true);
  expect(buildFacility(arena, 'warRoom')).toBe(true);
  const builtWarRoom = facilityCards(arena).find(card => card.kind === 'warRoom')!;
  expect(builtWarRoom.stage).toBe(t('guild.facilityStage', { n: 1, max: FACILITY_TUNE.warRoom.costs.length }));
  expect(builtWarRoom.effect).toBe(t('guild.facilityParties', { n: partyGroupCap(arena) }));
  expect(builtWarRoom.cost).toEqual(FACILITY_TUNE.warRoom.costs[1]);

  expect(training?.name).toBe(t('guild.facility.training'));
  expect(training?.effect).toBe(t('guild.facilityTeachers', { n: teacherCap(arena) }));
  expect(training?.cost).toEqual(FACILITY_TUNE.training.costs[0]);

  expect(buildFacility(arena, 'training')).toBe(true);
  const built = facilityCards(arena).find(card => card.kind === 'training')!;
  expect(built.stage).toBe(t('guild.facilityStage', { n: 1, max: FACILITY_TUNE.training.costs.length }));
  expect(built.effect).toBe(t('guild.facilityTeachers', { n: teacherCap(arena) }));
  expect(built.cost).toEqual(FACILITY_TUNE.training.costs[1]);
  expect(built.button).toBe(t('guild.facilityExtend'));
});

test('the training hall card waits until the hall opens', () => {
  const arena = allLeaguesConqueredGuild();
  arena.money = 1000;
  arena.materials = 1000;
  for (const id of arena.roster) arena.memberExp[id] = experienceForLevel(10);
  expect(facilityCards(arena).map(card => card.kind)).toEqual(['barracks', 'warRoom']);

  arena.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
  expect(facilityCards(arena).map(card => card.kind)).toEqual(['barracks', 'warRoom', 'training']);
});

test('a facility with no stage left shows the top stage and no price', () => {
  const arena = richGuild();
  for (let stage = 0; stage < FACILITY_TUNE.barracks.costs.length; stage++) {
    expect(buildFacility(arena, 'barracks')).toBe(true);
  }
  const card = facilityCards(arena)[0]!;
  expect(card.stage).toBe(t('guild.facilityStage', { n: FACILITY_TUNE.barracks.costs.length, max: 3 }));
  expect(card.cost).toBeNull();
  expect(card.button).toBeNull();
  expect(card.buildable).toBe(false);
});

test('the training hall places only a teacher at its cap and a ready apprentice', () => {
  const arena = richGuild();
  expect(buildFacility(arena, 'training')).toBe(true);
  expect(facilitySlots(arena)).toEqual([
    {
      index: 0,
      teacherId: null,
      teacherName: t('guild.facilityEmpty'),
      apprenticeId: null,
      apprenticeName: t('guild.facilityEmpty'),
      apprenticeDisabled: true,
    },
  ]);

  expect(facilityTeacherChoices(arena)).toContain('swordsman-1');
  expect(facilityTeacherChoices(arena)).not.toContain('archer-1');
  expect(appointTeacher(arena, 'swordsman-1')).toBe(true);
  const slot = facilitySlots(arena)[0]!;
  expect(slot.teacherId).toBe('swordsman-1');
  expect(slot.teacherName).toBe(t('member.swordsman-1'));
  expect(slot.apprenticeDisabled).toBe(false);
  expect(facilityApprenticeChoices(arena, 'swordsman-1')).toContain('archer-1');
  expect(facilityApprenticeChoices(arena, 'swordsman-1')).not.toContain('swordsman-1');

  expect(appointApprentice(arena, 'swordsman-1', 'archer-1')).toBe(true);
  expect(facilitySlots(arena)[0]!.apprenticeName).toBe(t('member.archer-1'));

  expect(removeApprentice(arena, 'swordsman-1')).toBe(true);
  expect(facilitySlots(arena)[0]!.apprenticeId).toBeNull();
  expect(removeTeacher(arena, 'swordsman-1')).toBe(true);
  expect(facilitySlots(arena)[0]!.teacherId).toBeNull();
});

test('the teacher and apprentice cards carry their mark and leave the field closed', () => {
  const arena = richGuild();
  expect(buildFacility(arena, 'training')).toBe(true);
  expect(appointTeacher(arena, 'swordsman-1')).toBe(true);
  expect(appointApprentice(arena, 'swordsman-1', 'archer-1')).toBe(true);

  const teacher = rosterCardModel(arena, 'swordsman-1');
  expect(teacher.marks.map(mark => mark.kind)).toContain('teacher');
  const apprentice = rosterCardModel(arena, 'archer-1');
  expect(apprentice.marks.map(mark => mark.kind)).toContain('apprentice');
});
