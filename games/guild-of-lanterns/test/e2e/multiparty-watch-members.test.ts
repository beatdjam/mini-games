// Two parties watched together: each party's card carries one small member card for every member, with the face,
// name, HP band and number and the MP or spirit band, and the floor and the foes still standing. A member who acts
// lights its card and shows the action's words above it.
import { beforeAll, expect, test, vi } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, setSeed, showGuildTab } from './helpers.ts';

const W = 1280;
const H = 800;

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
    members: ['archer-2', 'mage-2'],
    seats: { 'archer-2': 1, 'mage-2': 5 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD, {}, { width: W, height: H });
});

function watchCards(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('#glWatch .watch-card')];
}

test('two parties show their members cards, floor, foes and the acting member', async () => {
  showGuildTab('dungeons');
  await setSeed(0);
  vi.useFakeTimers();
  try {
    el<HTMLButtonElement>('[data-speed="1"]').click();
    el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();

    const cards = watchCards();
    expect(cards).toHaveLength(2);
    const expected = [
      ['swordsman-1', 'cleric-1', 'archer-1', 'mage-1'],
      ['archer-2', 'mage-2'],
    ];
    cards.forEach((card, index) => {
      const members = [...card.querySelectorAll<HTMLElement>('.watch-member')];
      expect(members.map(member => member.dataset.member)).toEqual(expected[index]);
      for (const member of members) {
        expect(member.querySelector('.watch-member-face')).toBeTruthy();
        expect(member.querySelector('.watch-member-name')?.textContent?.trim().length).toBeGreaterThan(0);
        const hpBand = member.querySelector<HTMLElement>('.watch-member-bar[data-bar="hp"]');
        expect(hpBand).toBeTruthy();
        expect(hpBand!.querySelector('span')).toBeTruthy();
        expect(member.querySelector('.watch-member-hp-value')?.textContent).toMatch(/^\d+$/);
        expect(
          member.querySelector('.watch-member-bar[data-bar="mp"], .watch-member-bar[data-bar="spirit"]'),
        ).toBeTruthy();
      }
      const head = card.querySelector<HTMLElement>('.watch-card-head');
      expect(head?.querySelector('.watch-place')?.textContent).toBe(t('watch.floor', { floor: 1, total: 5 }));
      expect(head?.querySelector('.watch-enemies')?.textContent).toBe(t('watch.enemies', { n: 3 }));
    });

    noScroll(el<HTMLElement>('#glWatch'), 'watch');
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(H);
    for (const card of cards) {
      const cardBox = card.getBoundingClientRect();
      const head = card.querySelector<HTMLElement>('.watch-card-head')!;
      expect(head.scrollWidth).toBeLessThanOrEqual(head.clientWidth + 1);
      for (const member of card.querySelectorAll<HTMLElement>('.watch-member')) {
        const box = member.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(cardBox.left - 0.5);
        expect(box.right).toBeLessThanOrEqual(cardBox.right + 0.5);
        expect(box.top).toBeGreaterThanOrEqual(cardBox.top - 0.5);
        expect(box.bottom).toBeLessThanOrEqual(cardBox.bottom + 0.5);
      }
    }

    // The seed lets one member act at the first step that fills a gauge.
    let acting: HTMLElement[] = [];
    for (let step = 0; step < 60 && acting.length === 0; step++) {
      await vi.advanceTimersByTimeAsync(100);
      acting = [...document.querySelectorAll<HTMLElement>('#glWatch .watch-member.acting')];
    }
    expect(acting).toHaveLength(1);
    const tile = acting[0]!;
    const caption = tile.closest<HTMLElement>('.watch-member-slot')?.querySelector<HTMLElement>('.watch-member-action');
    expect(caption).toBeTruthy();
    expect(caption!.hidden).toBe(false);
    expect(caption!.textContent?.length).toBeGreaterThan(0);
    expect(caption!.textContent).toMatch(/^(\d+|それ以外) /);
    for (const other of document.querySelectorAll<HTMLElement>('#glWatch .watch-member-action')) {
      if (other === caption) continue;
      expect(other.hidden).toBe(true);
    }
  } finally {
    vi.useRealTimers();
  }
});
