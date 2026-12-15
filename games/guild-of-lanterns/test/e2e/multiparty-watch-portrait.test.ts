// A phone held upright: the watch screen and the party list line their cards up in one column and the page never scrolls
// sideways. Two parties leave at once and the batch's result still fits.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, setSeed, showGuildTab } from './helpers.ts';

const W = 390;
const H = 844;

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
  await bootPage(GUILD, {}, { width: W, height: H });
});

function noSideScroll(name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(W);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(W);
}

test('the party list stays one column with no sideways scroll', () => {
  showGuildTab('dungeons');
  noSideScroll('parties');
  const cards = [...document.querySelectorAll<HTMLElement>('#glDungeons .dive-party')];
  expect(cards.length).toBe(2);
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(W + 0.5);
  }
});

test('the watch screen stacks its small battles in one column', async () => {
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();
  const list = el<HTMLElement>('#glWatch .watch-list');
  expect(getComputedStyle(list).flexDirection).toBe('column');
  const cards = [...document.querySelectorAll<HTMLElement>('#glWatch .watch-card')];
  expect(cards.length).toBe(2);
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(W + 0.5);
    const members = [...card.querySelectorAll<HTMLElement>('.watch-member')];
    expect(members).toHaveLength(4);
    for (const member of members) {
      expect(member.querySelector('.watch-member-bar[data-bar="hp"]')).toBeTruthy();
      const box = member.getBoundingClientRect();
      expect(box.left).toBeGreaterThanOrEqual(rect.left - 0.5);
      expect(box.right).toBeLessThanOrEqual(rect.right + 0.5);
    }
    const head = card.querySelector<HTMLElement>('.watch-card-head')!;
    expect(head.scrollWidth).toBeLessThanOrEqual(head.clientWidth + 1);
    const row = card.querySelector<HTMLElement>('.watch-members')!;
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth + 1);
  }
  noSideScroll('watch');
});
