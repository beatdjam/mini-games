// The training hall's teacher and apprentice names open their member details with the inheritance's progress, and the
// reason beside a shut apprentice place opens that teacher place. The screens keep their width wide and upright.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { INHERITANCE_TUNE } from '../../src/data/guild.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const guild = allLeaguesConqueredGuild();
guild.money = 1000;
guild.materials = 1000;
guild.trainingStage = 2;
guild.teachers = ['swordsman-1'];
guild.apprentices = { 'swordsman-1': 'archer-1' };
guild.inheritances = { 'swordsman-1': { kind: 'ability', stage: 1, rounds: 2 } };
guild.inheritanceTaught['swordsman-1'] = 1;
guild.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
guild.memberExp['swordsman-2'] = experienceForLevel(GROWTH_TUNE.maxLevel);

beforeAll(async () => {
  await bootPage(guild);
});

function progressText(): string {
  const left = (INHERITANCE_TUNE.stages - 1) * INHERITANCE_TUNE.roundsPerStage - 2;
  return t('guild.inheritance.progress', { stage: 1, stages: INHERITANCE_TUNE.stages, left });
}

function closeDetail(): void {
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
}

test('the teacher and apprentice names open their details with the inheritance progress', () => {
  showGuildTab('facilities');
  expect(el('#glFacilities [data-facility-teacher="0"] .facility-place-name')?.textContent).toBe(
    t('member.swordsman-1'),
  );
  expect(el('#glFacilities [data-facility-apprentice="0"] .facility-place-name')?.textContent).toBe(
    t('member.archer-1'),
  );

  el<HTMLButtonElement>('#glFacilities [data-facility-open-member="swordsman-1"]').click();
  const teacherDetail = el<HTMLElement>('#glRosterDetail');
  expect(teacherDetail.closest('#glFacilities')).not.toBeNull();
  expect(teacherDetail.querySelector('.roster-detail-name')?.textContent).toBe(t('member.swordsman-1'));
  expect(teacherDetail.querySelector('.roster-detail-inheritance-progress')?.textContent).toBe(progressText());
  expect(teacherDetail.querySelector('.roster-detail-inheritance-what')?.textContent).not.toBeNull();
  closeDetail();
  expect(el('#glRosterDetail')).toBeNull();

  el<HTMLButtonElement>('#glFacilities [data-facility-open-member="archer-1"]').click();
  const apprenticeDetail = el<HTMLElement>('#glRosterDetail');
  expect(apprenticeDetail.querySelector('.roster-detail-name')?.textContent).toBe(t('member.archer-1'));
  expect(apprenticeDetail.querySelector('.roster-detail-inheritance-progress')?.textContent).toBe(progressText());
  closeDetail();
  expect(el('#glRosterDetail')).toBeNull();
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="facilities"]'), 'facilities');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(WIDE.height);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(WIDE.width);
});

test('the reason beside an empty apprentice place opens that teacher place', () => {
  showGuildTab('facilities');
  const row = el<HTMLElement>('#glFacilities [data-facility-slot="1"]');
  expect(row.querySelector('.disabled-reason')?.textContent).toBe(t('reason.noTeacher'));
  const go = row.querySelector<HTMLButtonElement>('[data-reason-go="teacherSlot"]')!;
  expect(go.textContent).toBe(t('reason.goTeacher'));
  go.click();
  expect(el('#glFacilities [data-facility-pick-teacher="swordsman-2"]')).not.toBeNull();
});

test('the new presses keep a finger height and stay inside the phone', async () => {
  await page.viewport(PHONE.width, PHONE.height);
  try {
    showGuildTab('facilities');
    const names = [
      ...document.querySelectorAll<HTMLButtonElement>('#glFacilities .facility-place-name[data-facility-open-member]'),
    ];
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      name.scrollIntoView({ block: 'center', inline: 'nearest' });
      const rect = name.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
      expect(rect.width).toBeGreaterThanOrEqual(44);
      expect(rect.height).toBeGreaterThanOrEqual(44);
    }
    el<HTMLButtonElement>('#glFacilities [data-facility-open-member="swordsman-1"]').click();
    el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
    showGuildTab('facilities');
    const go = el<HTMLButtonElement>('#glFacilities [data-reason-go="teacherSlot"]');
    go.scrollIntoView({ block: 'center', inline: 'nearest' });
    const goRect = go.getBoundingClientRect();
    expect(goRect.left).toBeGreaterThanOrEqual(-0.5);
    expect(goRect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
    expect(goRect.width).toBeGreaterThanOrEqual(44);
    expect(goRect.height).toBeGreaterThanOrEqual(44);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    expect(document.body.scrollWidth).toBeLessThanOrEqual(PHONE.width);
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});
