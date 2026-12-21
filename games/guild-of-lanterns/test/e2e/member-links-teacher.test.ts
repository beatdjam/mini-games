// A roster card for a retired or capped member offers "Make teacher": with the training hall built it fills the open
// teacher place and opens the facilities tab; without the hall it opens the training hall's card there.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const guild = allLeaguesConqueredGuild();
guild.money = 1000;
guild.materials = 1000;
guild.trainingStage = 0;
guild.trainingOpen = false;
guild.trainingNoticeSeen = true;
guild.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
guild.memberExp['swordsman-2'] = experienceForLevel(GROWTH_TUNE.maxLevel);
guild.memberExp['archer-1'] = 0;

beforeAll(async () => {
  await bootPage(guild);
});

test('without the training hall the button opens the training hall card on the facilities tab', () => {
  showGuildTab('roster');
  const teach = el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] [data-roster-make-teacher]');
  expect(teach.textContent).toBe(t('guild.makeTeacher'));
  expect(el('#glRoster [data-roster-member="archer-1"] [data-roster-make-teacher]')).toBeNull();
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');

  teach.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);
  const training = el<HTMLElement>('#glFacilities [data-facility="training"]');
  expect(training).not.toBeNull();
  expect(training.querySelector('.facility-stage')?.textContent).toBe(t('guild.facilityStage', { n: 0, max: 3 }));
  expect(training.querySelector<HTMLButtonElement>('[data-facility-build="training"]')?.disabled).toBe(false);
  expect(loadGuildProgress().teachers).toEqual([]);
});

test('with the training hall built the button puts the member at the open teacher place', () => {
  showGuildTab('facilities');
  el<HTMLButtonElement>('#glFacilities [data-facility-build="training"]').click();
  expect(loadGuildProgress().trainingStage).toBe(1);

  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] [data-roster-make-teacher]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);
  const place = el<HTMLElement>('#glFacilities [data-facility-teacher="0"]');
  expect(place.classList.contains('filled')).toBe(true);
  expect(place.querySelector('.facility-place-name')?.textContent).toBe(t('member.swordsman-1'));
  expect(loadGuildProgress().teachers).toEqual(['swordsman-1']);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(WIDE.width);

  showGuildTab('roster');
  expect(el('#glRoster [data-roster-member="swordsman-1"] [data-roster-make-teacher]')).toBeNull();
});

test('the button takes a finger on an upright phone and does not spill sideways', async () => {
  await page.viewport(PHONE.width, PHONE.height);
  try {
    showGuildTab('roster');
    const teach = el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-2"] [data-roster-make-teacher]');
    teach.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = teach.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    expect(document.body.scrollWidth).toBeLessThanOrEqual(PHONE.width);
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});
