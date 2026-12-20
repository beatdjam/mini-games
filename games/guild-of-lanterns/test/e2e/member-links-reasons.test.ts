// The short presses beside the reasons that have a screen to fix them: the party cap opens the war room, the full
// barracks opens the barracks, and the training hall's reason link is checked with its places.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { rosterCap } from '../../src/logic/arena.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const guild = allLeaguesConqueredGuild();
guild.money = 100000;
guild.materials = 1000;
guild.warRoomStage = 0;
guild.diveParties = [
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
  await bootPage(guild);
});

test('the party cap reason goes to the war room card on the facilities tab', () => {
  showGuildTab('dungeons');
  expect(el<HTMLButtonElement>('#glDungeons [data-party-add]').disabled).toBe(true);
  const box = el<HTMLElement>('#glDungeons .dive-party-add-box');
  expect(box.querySelector('.disabled-reason')?.textContent).toBe(t('reason.partyCap', { n: 2 }));
  const go = box.querySelector<HTMLButtonElement>('[data-reason-go="warRoom"]')!;
  expect(go.textContent).toBe(t('reason.goWarRoom'));
  go.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);
  expect(el('#glFacilities [data-facility="warRoom"]')).not.toBeNull();
  expect(el<HTMLElement>('#glGuildTabs [data-guild-parent="guild"]').classList.contains('active')).toBe(true);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(WIDE.width);
});

test('the full barracks reason on a scout card goes to the barracks card', () => {
  showGuildTab('reception');
  const saved = loadGuildProgress();
  expect(saved.roster).toHaveLength(rosterCap(saved));
  const candidate = saved.scouts[0]!;
  const card = el<HTMLElement>(`#glReception [data-scout="${candidate.id}"]`);
  expect(card.querySelector<HTMLButtonElement>('[data-scout-hire]')?.disabled).toBe(true);
  expect(card.querySelector('.disabled-reason')?.textContent).toBe(
    t('reason.rosterFull', { have: saved.roster.length, cap: rosterCap(saved) }),
  );
  const go = card.querySelector<HTMLButtonElement>('[data-reason-go="barracks"]')!;
  expect(go.textContent).toBe(t('reason.goBarracks'));
  go.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);
  expect(el('#glFacilities [data-facility="barracks"]')).not.toBeNull();
});

test('the full barracks reason in the scout detail goes to the barracks card and closes the detail', () => {
  showGuildTab('reception');
  const candidate = loadGuildProgress().scouts[0]!;
  el<HTMLButtonElement>(`#glReception [data-scout="${candidate.id}"] .reception-scout-name`).click();
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.querySelector<HTMLButtonElement>('[data-scout-detail-hire]')?.disabled).toBe(true);
  const go = detail.querySelector<HTMLButtonElement>('[data-reason-go="barracks"]')!;
  expect(go.textContent).toBe(t('reason.goBarracks'));
  go.click();
  expect(el('#glRosterDetail')).toBeNull();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);
  expect(el('#glFacilities [data-facility="barracks"]')).not.toBeNull();
});

test('the reason link takes a finger on an upright phone and does not spill sideways', async () => {
  await page.viewport(PHONE.width, PHONE.height);
  try {
    showGuildTab('reception');
    const go = el<HTMLButtonElement>('#glReception [data-reason-go="barracks"]');
    go.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = go.getBoundingClientRect();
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
