import { beforeAll, expect, test } from 'vitest';
import { defaultLang, el, setLang, t } from '@engine/core/index.ts';
import { FACILITY_TUNE } from '../../src/data/guild.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

// A guild that can pay for the war room and already remembers two dive parties, the cap before the war room.
const GUILD = allLeaguesConqueredGuild();
GUILD.money = 1000;
GUILD.materials = 1000;
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: ['swordsman-1', 'cleric-1'],
    seats: { 'swordsman-1': 1, 'cleric-1': 2 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
  {
    id: 'dive-party-2',
    destination: 'cave',
    members: ['archer-1', 'mage-1'],
    seats: { 'archer-1': 4, 'mage-1': 5 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD);
});

test('the war room card shows its stage, parties, next price and gain', () => {
  showGuildTab('facilities');
  const card = el<HTMLElement>('#glFacilities [data-facility="warRoom"]');
  expect(card.querySelector('.facility-name')?.textContent).toBe(t('guild.facility.warRoom'));
  expect(card.querySelector('.facility-stage')?.textContent).toBe(t('guild.facilityStage', { n: 0, max: 3 }));
  expect(card.querySelector('.facility-effect')?.textContent).toBe(t('guild.facilityParties', { n: 2 }));
  expect(card.querySelector('.facility-gain')?.textContent).toBe(t('guild.facilityPartiesNext', { n: 1 }));
  expect(card.querySelector('.facility-cost')?.textContent).toContain(
    t('dive.money', { n: FACILITY_TUNE.warRoom.costs[0]!.money }),
  );
});

test('the party list cannot add a party at the cap and says the war room opens more', () => {
  setLang('ja');
  try {
    showGuildTab('dungeons');
    const add = el<HTMLButtonElement>('#glDungeons [data-party-add]');
    expect(add.disabled).toBe(true);
    expect(el('#glDungeons .dive-party-add-box .disabled-reason')?.textContent).toBe(t('reason.partyCap', { n: 2 }));
    expect(el('#glDungeons .dive-party-add-box .disabled-reason')?.textContent).toContain('作戦室で増やせる');
  } finally {
    setLang(defaultLang());
  }
});

test('building the war room opens another party in the list', () => {
  showGuildTab('facilities');
  el<HTMLButtonElement>('#glFacilities [data-facility-build="warRoom"]').click();
  const saved = loadGuildProgress();
  expect(saved.warRoomStage).toBe(1);
  const card = el<HTMLElement>('#glFacilities [data-facility="warRoom"]');
  expect(card.querySelector('.facility-stage')?.textContent).toBe(t('guild.facilityStage', { n: 1, max: 3 }));
  expect(card.querySelector('.facility-effect')?.textContent).toBe(t('guild.facilityParties', { n: 3 }));
  expect(card.querySelector('.facility-cost')?.textContent).toContain(
    t('dive.money', { n: FACILITY_TUNE.warRoom.costs[1]!.money }),
  );

  showGuildTab('dungeons');
  const add = el<HTMLButtonElement>('#glDungeons [data-party-add]');
  expect(add.disabled).toBe(false);
  expect(el('#glDungeons .dive-party-add-box .disabled-reason')).toBeNull();
  add.click();
  expect(loadGuildProgress().diveParties).toHaveLength(3);
});
