// Leaving a single dive after its first floor keeps the remembered party and the dive on the dungeon tab, and
// "Resume" goes back to the floor the dive stopped on.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { ARENA_SAVE_KEY } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, setSeed, showGuildTab } from './helpers.ts';

const MEMBERS = ['swordsman-1', 'cleric-1', 'archer-1', 'mage-1'];
const GUILD = allLeaguesConqueredGuild();
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: MEMBERS,
    seats: { 'swordsman-1': 1, 'cleric-1': 2, 'archer-1': 4, 'mage-1': 5 },
    retreat: [{ when: { kind: 'never' } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD);
});

function savedArena(): { dives?: { floorIndex: number }[]; diveParties?: { members: string[] }[] } {
  return JSON.parse(localStorage.getItem(ARENA_SAVE_KEY) ?? '{}') as {
    dives?: { floorIndex: number }[];
    diveParties?: { members: string[] }[];
  };
}

test('leaving after the first floor keeps the party and the dive and resumes on the same floor', async () => {
  showGuildTab('dungeons');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch="dive-party-1"]').click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);

  await expect.poll(() => savedArena().dives?.[0]?.floorIndex, { timeout: 60000 }).toBe(1);
  el<HTMLButtonElement>('#glBackToGuild').click();
  showGuildTab('dungeons');

  const card = el<HTMLElement>('#glDungeons [data-party="dive-party-1"]');
  expect(card.querySelectorAll('.dive-party-member')).toHaveLength(MEMBERS.length);
  expect(card.querySelector('.dive-party-count')?.textContent).toBe(t('guild.divePartyCount', { n: MEMBERS.length }));
  expect(card.querySelector('.dive-party-status')?.textContent).toBe(
    t('guild.diveDiving', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 2 }),
    }),
  );
  expect(card.querySelector('[data-dive-resume]')?.textContent).toBe(t('guild.diveResume'));
  expect(card.querySelector('[data-dive-return]')?.textContent).toBe(t('guild.diveReturn'));
  expect(el('#glDiveStates').textContent).toContain(
    t('guild.diveDiving', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 2 }),
    }),
  );
  expect(savedArena().dives).toHaveLength(1);
  expect(savedArena().diveParties?.[0]?.members).toEqual(MEMBERS);

  el<HTMLButtonElement>('#glDungeons [data-party="dive-party-1"] [data-dive-resume]').click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);
  expect(el('#glDiveStatus').textContent).toContain(
    t('dive.status', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 2 }),
      total: DUNGEONS.forest.floors.length,
    }),
  );
});
