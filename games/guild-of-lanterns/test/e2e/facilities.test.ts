import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { apprenticeExperience, memberLevel } from '../../src/logic/arena.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, change, noScroll, setSeed, showGuildTab } from './helpers.ts';

// The guild can pay for the training hall, one member has grown to its own cap to teach, and the apprentice is still
// below its cap.
function facilityGuild() {
  const arena = allLeaguesConqueredGuild();
  arena.money = 1000;
  arena.materials = 1000;
  arena.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
  return arena;
}

beforeAll(async () => {
  await bootPage(facilityGuild());
});

test('the facilities tab builds the training hall and places a teacher and an apprentice', () => {
  showGuildTab('facilities');
  const training = el<HTMLElement>('#glFacilities [data-facility="training"]');
  expect(training.querySelector('.facility-name')?.textContent).toBe(t('guild.facility.training'));
  expect(training.querySelector('.facility-stage')?.textContent).toBe(t('guild.facilityStage', { n: 0, max: 3 }));
  expect(training.querySelector('.facility-effect')?.textContent).toBe(t('guild.facilityTeachers', { n: 0 }));
  const build = training.querySelector<HTMLButtonElement>('[data-facility-build="training"]');
  expect(build?.textContent).toBe(t('guild.facilityBuild'));
  expect(build?.disabled).toBe(false);

  build!.click();
  const built = el<HTMLElement>('#glFacilities [data-facility="training"]');
  expect(built.querySelector('.facility-stage')?.textContent).toBe(t('guild.facilityStage', { n: 1, max: 3 }));
  expect(built.querySelector('.facility-effect')?.textContent).toBe(t('guild.facilityTeachers', { n: 1 }));
  expect(built.querySelector<HTMLButtonElement>('[data-facility-build="training"]')?.textContent).toBe(
    t('guild.facilityExtend'),
  );

  // The teacher place opens only the members at their own cap; the apprentice place waits for a teacher.
  el<HTMLButtonElement>('#glFacilities [data-facility-teacher="0"]').click();
  expect(el('#glFacilities [data-facility-pick-teacher="swordsman-1"]')).toBeTruthy();
  expect(el('#glFacilities [data-facility-pick-teacher="archer-1"]')).toBeNull();
  el<HTMLButtonElement>('#glFacilities [data-facility-pick-teacher="swordsman-1"]').click();
  const teacherPlace = el<HTMLElement>('#glFacilities [data-facility-teacher="0"]');
  expect(teacherPlace.classList.contains('filled')).toBe(true);
  expect(teacherPlace.querySelector('.facility-place-name')?.textContent).toBe(t('member.swordsman-1'));

  el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();
  expect(el('#glFacilities [data-facility-pick-apprentice="archer-1"]')).toBeTruthy();
  el<HTMLButtonElement>('#glFacilities [data-facility-pick-apprentice="archer-1"]').click();
  expect(el('#glFacilities .facility-inheritance-board')).toBeTruthy();
  el<HTMLButtonElement>('#glFacilities [data-facility-inherit-kind="ability"]').click();
  const apprenticePlace = el<HTMLElement>('#glFacilities [data-facility-apprentice="0"]');
  expect(apprenticePlace.classList.contains('filled')).toBe(true);
  expect(apprenticePlace.querySelector('.facility-place-name')?.textContent).toBe(t('member.archer-1'));

  const saved = loadGuildProgress();
  expect(saved.trainingStage).toBe(1);
  expect(saved.teachers).toEqual(['swordsman-1']);
  expect(saved.apprentices).toEqual({ 'swordsman-1': 'archer-1' });
  expect(saved.inheritances['swordsman-1']).toEqual({ kind: 'ability', stage: 0, rounds: 0 });
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="facilities"]'), 'facilities');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the member cards mark the teacher and apprentice', () => {
  showGuildTab('roster');
  const teacher = el<HTMLElement>('#glRoster [data-roster-member="swordsman-1"]');
  expect(teacher.querySelector('[data-mark="teacher"]')?.textContent).toBe(t('guild.teacher'));
  const apprentice = el<HTMLElement>('#glRoster [data-roster-member="archer-1"]');
  expect(apprentice.querySelector('[data-mark="apprentice"]')?.textContent).toBe(t('guild.apprentice'));
});

test('a finished dive gives the apprentice experience', async () => {
  const before = loadGuildProgress();
  const start = before.memberExp['archer-1'] ?? 0;
  const gain = apprenticeExperience(memberLevel(before, 'swordsman-1'));
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildReturn').click();

  const after = loadGuildProgress();
  expect(after.memberExp['archer-1']).toBe(start + gain);
  showGuildTab('facilities');
  expect(el('#glFacilities [data-facility-apprentice="0"] .facility-place-name')?.textContent).toBe(
    t('member.archer-1'),
  );
});
