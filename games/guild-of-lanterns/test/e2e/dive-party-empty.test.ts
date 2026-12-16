// A party with no members shows it on its card and a batch leaves it behind.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, setSeed, showGuildTab } from './helpers.ts';

const GUILD = allLeaguesConqueredGuild();
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: [],
    seats: {},
    retreat: [{ when: { kind: 'never' } }],
  },
  {
    id: 'dive-party-2',
    destination: 'cave',
    members: ['swordsman-1', 'archer-1'],
    seats: { 'swordsman-1': 1, 'archer-1': 4 },
    retreat: [{ when: { kind: 'never' } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD);
});

test('an empty party is marked on its card and left out of the batch', async () => {
  showGuildTab('dungeons');
  const empty = el<HTMLElement>('#glDungeons [data-party="dive-party-1"]');
  expect(empty.querySelector('.dive-party-empty')?.textContent).toBe(t('guild.divePartyEmpty'));
  expect(el<HTMLButtonElement>('#glDungeons [data-party-launch="dive-party-1"]').disabled).toBe(true);

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();
  // Only the party with members set out, so the single dive's result frame opens with no batch rows for the empty one.
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(document.querySelectorAll('#glDiveResult .batch-result-party')).toHaveLength(0);
  expect(el('#glDiveResult .result-headline').textContent).toBeTruthy();
});
