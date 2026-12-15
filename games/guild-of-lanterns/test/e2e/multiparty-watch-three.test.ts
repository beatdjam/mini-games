// Three parties watched at once on the wide screen: the cards stand in three columns, the member cards shrink, and
// the watch frame keeps every card and member card inside without scrolling.
import { beforeAll, expect, test, vi } from 'vitest';
import { el } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, setSeed, showGuildTab } from './helpers.ts';

const W = 1280;
const H = 800;

const GUILD = allLeaguesConqueredGuild();
GUILD.trainingStage = Math.max(1, GUILD.trainingStage);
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
    members: ['archer-2', 'mage-2'],
    seats: { 'archer-2': 1, 'mage-2': 5 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
  {
    id: 'dive-party-3',
    destination: 'forest',
    members: ['swordsman-2', 'swordsman-3'],
    seats: { 'swordsman-2': 1, 'swordsman-3': 2 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD, {}, { width: W, height: H });
});

test('three parties keep their members cards inside the watch frame', async () => {
  showGuildTab('dungeons');
  await setSeed(0);
  vi.useFakeTimers();
  try {
    el<HTMLButtonElement>('[data-speed="1"]').click();
    el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();

    const cards = [...document.querySelectorAll<HTMLElement>('#glWatch .watch-card')];
    expect(cards).toHaveLength(3);
    noScroll(el<HTMLElement>('#glWatch'), 'watch with three parties');
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(H);
    const watchBox = el<HTMLElement>('#glWatch').getBoundingClientRect();
    for (const card of cards) {
      const cardBox = card.getBoundingClientRect();
      expect(cardBox.left).toBeGreaterThanOrEqual(watchBox.left - 0.5);
      expect(cardBox.right).toBeLessThanOrEqual(watchBox.right + 0.5);
      expect(cardBox.top).toBeGreaterThanOrEqual(watchBox.top - 0.5);
      expect(cardBox.bottom).toBeLessThanOrEqual(watchBox.bottom + 0.5);
      const head = card.querySelector<HTMLElement>('.watch-card-head')!;
      expect(head.scrollWidth).toBeLessThanOrEqual(head.clientWidth + 1);
      const members = card.querySelector<HTMLElement>('.watch-members')!;
      expect(members.scrollWidth).toBeLessThanOrEqual(members.clientWidth + 1);
      for (const member of card.querySelectorAll<HTMLElement>('.watch-member')) {
        const box = member.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(cardBox.left - 0.5);
        expect(box.right).toBeLessThanOrEqual(cardBox.right + 0.5);
        expect(box.bottom).toBeLessThanOrEqual(cardBox.bottom + 0.5);
      }
    }
  } finally {
    vi.useRealTimers();
  }
});
