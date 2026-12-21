// The roster card marks the members the companion tab counts: those with a warehouse item they can equip and those
// who can retire. Pressing the equip mark opens the member detail's equipment section, and equipping the item clears
// the mark and the badge. Both screens keep inside a wide screen and a phone held upright.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const GUILD = freshGuild();
GUILD.warehouse = ['ironSword'];

beforeAll(async () => {
  await bootPage(GUILD);
});

function markedCards(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('#glRoster .roster-member')].filter(
    card => card.querySelector('[data-mark="equipReady"], [data-mark="retireReady"]') !== null,
  );
}

function rosterBadge(): HTMLElement | null {
  return document.querySelector<HTMLElement>('#glGuild [data-guild-tab="roster"] [data-guild-badge]');
}

function noSideScroll(width: number, name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(width);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(width);
  const guild = el<HTMLElement>('#glGuild');
  expect(guild.scrollWidth, `${name} guild`).toBeLessThanOrEqual(guild.clientWidth + 1);
}

test('the roster marks the swordsmen with a usable sword, and the badge counts the marked cards', async () => {
  showGuildTab('roster');
  const marked = markedCards();
  expect(marked.map(card => card.dataset.rosterMember)).toEqual(['swordsman-1', 'swordsman-2']);
  expect(rosterBadge()?.textContent).toBe(String(marked.length));
  const swordMark = el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] [data-mark="equipReady"]');
  expect(swordMark.tagName).toBe('BUTTON');
  expect(swordMark.textContent).toBe(t('guild.equipReady'));
  expect(el('#glRoster [data-roster-member="archer-1"] [data-mark="equipReady"]')).toBeNull();
  noSideScroll(WIDE.width, 'roster wide');
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster wide panel');

  await page.viewport(PHONE.width, PHONE.height);
  try {
    showGuildTab('roster');
    noSideScroll(PHONE.width, 'roster portrait');
    for (const card of markedCards()) {
      const mark = card.querySelector<HTMLButtonElement>('[data-mark="equipReady"]')!;
      mark.scrollIntoView({ block: 'center', inline: 'nearest' });
      const rect = mark.getBoundingClientRect();
      expect(rect.left, `${card.dataset.rosterMember} left`).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right, `${card.dataset.rosterMember} right`).toBeLessThanOrEqual(PHONE.width + 0.5);
      expect(rect.width, `${card.dataset.rosterMember} width`).toBeGreaterThanOrEqual(44);
      expect(rect.height, `${card.dataset.rosterMember} height`).toBeGreaterThanOrEqual(44);
    }
    // The mark opens the detail with the equipment section inside the panel on a phone too.
    markedCards()[0]!.querySelector<HTMLButtonElement>('[data-mark="equipReady"]')!.click();
    const detail = el<HTMLElement>('#glRosterDetail');
    const equipment = detail.querySelector<HTMLElement>('[data-roster-equipment]');
    expect(equipment).toBeTruthy();
    const card = detail.querySelector<HTMLElement>('.roster-detail-card')!;
    const cardRect = card.getBoundingClientRect();
    const equipmentRect = equipment!.getBoundingClientRect();
    expect(equipmentRect.top).toBeGreaterThanOrEqual(cardRect.top - 0.5);
    expect(equipmentRect.bottom).toBeLessThanOrEqual(cardRect.bottom + 0.5);
    expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth + 1);
    el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});

test('equipping the sword from the marked detail clears the mark and the badge', () => {
  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] [data-mark="equipReady"]').click();
  const detail = el<HTMLElement>('#glRosterDetail');
  const equipment = detail.querySelector<HTMLElement>('[data-roster-equipment]');
  expect(equipment?.querySelectorAll('[data-roster-equip-slot]')).toHaveLength(3);
  detail.querySelector<HTMLButtonElement>('[data-roster-equip-slot="weapon"]')!.click();
  el<HTMLButtonElement>('#glRosterDetail [data-roster-equip-item="ironSword"]').click();
  expect(loadGuildProgress().equipment['swordsman-1']).toEqual({ weapon: 'ironSword' });
  expect(loadGuildProgress().warehouse).not.toContain('ironSword');
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
  expect(markedCards()).toHaveLength(0);
  expect(rosterBadge()).toBeNull();
});
