// The watch screen shows each party's load in its card's top row and moves it with the party's cleared floors.
import { beforeAll, expect, test, vi } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, setSeed, showGuildTab } from './helpers.ts';

const GUILD = allLeaguesConqueredGuild();
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: ['swordsman-1', 'cleric-1', 'archer-1', 'mage-1'],
    seats: { 'swordsman-1': 1, 'cleric-1': 2, 'archer-1': 4, 'mage-1': 5 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
  {
    id: 'dive-party-2',
    destination: 'forest',
    members: ['swordsman-2', 'swordsman-3', 'archer-2', 'mage-2'],
    seats: { 'swordsman-2': 1, 'swordsman-3': 2, 'archer-2': 4, 'mage-2': 5 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD);
});

test('each watch card shows the party’s load at the top of the card', async () => {
  showGuildTab('dungeons');
  await setSeed(0);
  vi.useFakeTimers();
  try {
    el<HTMLButtonElement>('[data-speed="1"]').click();
    el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();
    const cards = [...document.querySelectorAll<HTMLElement>('#glWatch .watch-card')];
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.querySelector('.watch-carry')?.textContent).toBe(
        t('dive.carry', { n: 0, max: DIVE_TUNE.carryCapacity }),
      );
    }
  } finally {
    vi.useRealTimers();
  }
});

test('the load on the watch card grows with the cleared floor', async () => {
  // Finish the parties that are already out at instant speed: each ends after the first floor.
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  await expect.poll(() => el<HTMLElement>('#glDiveResult').hidden, { timeout: 60000 }).toBe(false);
  const cards = [...document.querySelectorAll<HTMLElement>('#glWatch .watch-card')];
  expect(cards.length).toBeGreaterThan(0);
  const initial = t('dive.carry', { n: 0, max: DIVE_TUNE.carryCapacity });
  for (const card of cards) {
    const text = card.querySelector('.watch-carry')?.textContent ?? '';
    expect(text).toMatch(new RegExp(`^${t('dive.carry', { n: '\\d+', max: DIVE_TUNE.carryCapacity })}$`));
    expect(text).not.toBe(initial);
  }
});
