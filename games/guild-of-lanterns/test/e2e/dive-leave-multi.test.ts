// Leaving the watch screen keeps both parties and both dives, the home board names each dive, and "Resume" opens the
// watch screen again with each party on its own floor.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { ARENA_SAVE_KEY } from '../../src/ui/arenaSave.ts';
import type { DiveParty } from '../../src/logic/dive.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, setSeed, showGuildTab } from './helpers.ts';

const PARTIES: DiveParty[] = [
  {
    id: 'dive-party-1',
    destination: 'forest' as const,
    members: ['swordsman-1', 'cleric-1', 'archer-1', 'mage-1'],
    seats: { 'swordsman-1': 1, 'cleric-1': 2, 'archer-1': 4, 'mage-1': 5 },
    retreat: [{ when: { kind: 'never' as const } }],
  },
  {
    id: 'dive-party-2',
    destination: 'forest' as const,
    members: ['swordsman-2', 'swordsman-3', 'archer-2', 'mage-2'],
    seats: { 'swordsman-2': 1, 'swordsman-3': 2, 'archer-2': 4, 'mage-2': 5 },
    retreat: [{ when: { kind: 'never' as const } }],
  },
];
const GUILD = allLeaguesConqueredGuild();
GUILD.diveParties = PARTIES;

beforeAll(async () => {
  await bootPage(GUILD);
});

function savedArena(): { dives?: unknown[]; diveParties?: { members: string[] }[] } {
  return JSON.parse(localStorage.getItem(ARENA_SAVE_KEY) ?? '{}') as {
    dives?: unknown[];
    diveParties?: { members: string[] }[];
  };
}

test('leaving the watch screen keeps both parties and both dives', async () => {
  showGuildTab('dungeons');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();
  expect(el<HTMLElement>('#glWatch').hidden).toBe(false);
  expect(document.querySelectorAll('#glWatch .watch-card')).toHaveLength(2);

  el<HTMLButtonElement>('#glBackToGuild').click();
  showGuildTab('dungeons');

  expect(savedArena().dives).toHaveLength(2);
  expect(savedArena().diveParties?.map(party => party.members.length)).toEqual([4, 4]);
  const cards = [...document.querySelectorAll<HTMLElement>('#glDungeons [data-party]')];
  expect(cards).toHaveLength(2);
  for (const card of cards) {
    expect(card.querySelectorAll('.dive-party-member')).toHaveLength(4);
    expect(card.querySelector('.dive-party-status')?.textContent).toBe(
      t('guild.diveDiving', {
        floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 1 }),
      }),
    );
    expect(card.querySelector('[data-dive-resume]')?.textContent).toBe(t('guild.diveResume'));
    expect(card.querySelector('[data-dive-return]')?.textContent).toBe(t('guild.diveReturn'));
  }
  expect(document.querySelectorAll('#glDiveStates [data-dive-return]')).toHaveLength(2);
  expect(el('#glDiveStates').textContent).toContain(
    t('guild.diveDiving', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 1 }),
    }),
  );

  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  const diveCards = [...document.querySelectorAll<HTMLElement>('#glHomeCards [data-home-card="dive"]')];
  expect(diveCards).toHaveLength(2);
  for (const card of diveCards) {
    expect(card.querySelector('.home-card-name')?.textContent).toBe(
      t('home.diveTitle', {
        floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 1 }),
      }),
    );
  }
  diveCards[0]!.querySelector<HTMLButtonElement>('[data-home-go]')!.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="dungeons"]').hidden).toBe(false);

  el<HTMLButtonElement>('#glDungeons [data-party="dive-party-1"] [data-dive-resume]').click();
  expect(el<HTMLElement>('#glWatch').hidden).toBe(false);
  expect(document.querySelectorAll('#glWatch .watch-card')).toHaveLength(2);
  const places = [...document.querySelectorAll<HTMLElement>('#glWatch .watch-place')].map(node => node.textContent);
  expect(places).toEqual([t('watch.floor', { floor: 1, total: 5 }), t('watch.floor', { floor: 1, total: 5 })]);
});
