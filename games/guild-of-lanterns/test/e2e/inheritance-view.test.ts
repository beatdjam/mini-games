// The inheritance views: the training hall asks what a teacher passes on, shows why an offer cannot be chosen, the
// teacher and apprentice cards and the detail carry the progress and the gift, and after the set number of dives the
// apprentice's detail lists what it received. The screens keep their width on a wide screen and a phone held upright.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { INHERITANCE_TUNE } from '../../src/data/guild.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { inheritanceAbilityValue } from '../../src/ui/inheritance.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, change, noScroll, setSeed, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const guild = allLeaguesConqueredGuild();
guild.money = 1000;
guild.materials = 1000;
guild.trainingStage = 0;
guild.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);

beforeAll(async () => {
  await bootPage(guild);
});

function activeLine(stage: number, left: number): string {
  return t('guild.inheritance.activeLine', {
    progress: t('guild.inheritance.progress', { stage, stages: INHERITANCE_TUNE.stages, left }),
    whatLabel: t('guild.inheritance.whatLabel', {
      what: t('guild.inheritance.whatValue', {
        kind: t('guild.inheritance.kind.ability'),
        value: inheritanceAbilityValue(3),
      }),
    }),
  });
}

async function diveOnce(): Promise<void> {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildReturn').click();
}

function closeDetail(): void {
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
}

function openDetail(id: string): HTMLElement {
  el<HTMLButtonElement>(`#glRoster [data-roster-member="${id}"] .roster-name`).click();
  return el<HTMLElement>('#glRosterDetail');
}

test('a teacher chooses what to pass on, the cards and detail show the progress, and the dives hand it over', async () => {
  showGuildTab('facilities');
  el<HTMLButtonElement>('#glFacilities [data-facility-build="training"]').click();
  el<HTMLButtonElement>('#glFacilities [data-facility-teacher="0"]').click();
  el<HTMLButtonElement>('#glFacilities [data-facility-pick-teacher="swordsman-1"]').click();

  el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();
  el<HTMLButtonElement>('#glFacilities [data-facility-pick-apprentice="archer-1"]').click();
  const board = el<HTMLElement>('#glFacilities .facility-inheritance-board');
  expect(board.querySelector('.facility-inheritance-title')?.textContent).toBe(t('guild.inheritance.choose'));
  const ability = el<HTMLButtonElement>('#glFacilities [data-facility-inherit-kind="ability"]');
  expect(ability.textContent).toBe(
    t('guild.inheritance.boardOption', {
      kind: t('guild.inheritance.kind.ability'),
      value: inheritanceAbilityValue(3),
    }),
  );
  expect(ability.disabled).toBe(false);
  expect(el('#glFacilities [data-facility-inherit-kind="condition"]')?.textContent).toBe(
    t('guild.inheritance.boardOption', {
      kind: t('guild.inheritance.kind.condition'),
      value: t('condition.lowestHpEnemy'),
    }),
  );
  expect(el('#glFacilities [data-facility-inherit-kind="skill"]')?.textContent).toContain(
    t('guild.inheritance.kind.skill'),
  );
  ability.click();

  const started = loadGuildProgress();
  expect(started.teachers).toEqual(['swordsman-1']);
  expect(started.apprentices).toEqual({ 'swordsman-1': 'archer-1' });
  expect(started.inheritances['swordsman-1']).toEqual({ kind: 'ability', stage: 0, rounds: 0 });
  expect(el('#glFacilities [data-facility-inheritance="0"]')?.textContent).toBe(activeLine(0, 15));
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="facilities"]'), 'facilities');

  showGuildTab('roster');
  expect(el(`#glRoster [data-roster-member="swordsman-1"] [data-roster-inheritance="swordsman-1"]`)?.textContent).toBe(
    activeLine(0, 15),
  );
  expect(el(`#glRoster [data-roster-member="archer-1"] [data-roster-inheritance="archer-1"]`)?.textContent).toBe(
    activeLine(0, 15),
  );
  const activeDetail = openDetail('archer-1');
  expect(activeDetail.querySelector('.roster-detail-inheritance-progress')?.textContent).toBe(
    t('guild.inheritance.progress', { stage: 0, stages: INHERITANCE_TUNE.stages, left: 15 }),
  );
  expect(activeDetail.querySelector('.roster-detail-inheritance-what')?.textContent).toBe(
    t('guild.inheritance.whatLabel', {
      what: t('guild.inheritance.whatValue', {
        kind: t('guild.inheritance.kind.ability'),
        value: inheritanceAbilityValue(3),
      }),
    }),
  );
  expect(activeDetail.querySelector('.roster-detail-inheritance .roster-detail-none')?.textContent).toBe(
    t('guild.detail.none'),
  );
  closeDetail();
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');

  const rounds = INHERITANCE_TUNE.roundsPerStage * INHERITANCE_TUNE.stages;
  for (let round = 0; round < rounds; round++) await diveOnce();
  const done = loadGuildProgress();
  expect(done.apprentices['swordsman-1']).toBeUndefined();
  expect(done.inheritances['swordsman-1']).toBeUndefined();
  const received = done.members['archer-1']?.inheritance;
  expect(received?.ability?.atk).toBeCloseTo(3);
  expect(received?.from?.ability).toBe('member.name.lisa');
  expect(done.homeInheritanceFact).toBe(
    t('guild.inheritance.completeAbility', {
      apprentice: t('member.name.yuna'),
      teacher: t('member.name.lisa'),
    }),
  );

  showGuildTab('roster');
  expect(el('#glRoster [data-roster-member="archer-1"] [data-roster-inheritance]')).toBeNull();
  const detail = openDetail('archer-1');
  const rows = [...detail.querySelectorAll<HTMLElement>('.roster-detail-inheritance-row')];
  const rowLine = (stat: string): string =>
    t('guild.detail.inheritanceLine', {
      name: t('member.name.lisa'),
      what: t('guild.inheritance.abilityPart', { stat: t(`guild.stat.${stat}`), pct: '3' }),
    });
  expect(rows.map(row => row.textContent)).toEqual([rowLine('hp'), rowLine('atk'), rowLine('def'), rowLine('speed')]);
  expect(rows[1]?.textContent).toBe(rowLine('atk'));
  const card = detail.querySelector<HTMLElement>('.roster-detail-card')!;
  expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
  expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth + 1);
  closeDetail();

  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  const line = el<HTMLElement>('#glHomeInheritance');
  expect(line.hidden).toBe(false);
  expect(line.textContent).toBe(done.homeInheritanceFact);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="home"]'), 'home');
});

test('an offer already received stays visible with its reason and the screens keep their width upright', async () => {
  showGuildTab('facilities');
  el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();
  el<HTMLButtonElement>('#glFacilities [data-facility-pick-apprentice="archer-1"]').click();
  const ability = el<HTMLButtonElement>('#glFacilities [data-facility-inherit-kind="ability"]');
  expect(ability.disabled).toBe(true);
  expect(
    el<HTMLElement>('#glFacilities .facility-inherit-option').querySelector('[data-disabled-reason]')?.textContent,
  ).toBe(t('reason.inheritanceReceived'));
  expect(el<HTMLButtonElement>('#glFacilities [data-facility-inherit-kind="condition"]').disabled).toBe(false);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="facilities"]'), 'facilities');
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(WIDE.width);
  el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();
  el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();

  await page.viewport(PHONE.width, PHONE.height);
  try {
    showGuildTab('facilities');
    el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();
    el<HTMLButtonElement>('#glFacilities [data-facility-pick-apprentice="archer-1"]').click();
    const board = el<HTMLElement>('#glFacilities .facility-inheritance-board');
    const boardRect = board.getBoundingClientRect();
    expect(boardRect.left).toBeGreaterThanOrEqual(-0.5);
    expect(boardRect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
    expect(board.scrollWidth).toBeLessThanOrEqual(board.clientWidth + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    expect(document.body.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();
    el<HTMLButtonElement>('#glFacilities [data-facility-apprentice="0"]').click();

    showGuildTab('roster');
    const detail = openDetail('archer-1');
    for (const row of detail.querySelectorAll<HTMLElement>('.roster-detail-inheritance-row')) {
      const rect = row.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
    }
    const card = detail.querySelector<HTMLElement>('.roster-detail-card')!;
    expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    closeDetail();
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});
