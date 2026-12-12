import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, openLeagueMatch, rectsOverlap, setSeed } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('after every member falls, the cards sharing a seat sit apart and keep their names whole', async () => {
  // The novice league's last match: with this seed every member falls while the fight runs at the instant speed.
  openLeagueMatch('novice', 2);
  await setSeed(1);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const seats = el('#glFightSeats');
  const cards = [...seats.querySelectorAll<HTMLElement>('.seat[data-id]')];
  expect(cards).toHaveLength(4);
  for (const card of cards) expect(card.classList.contains('downed'), card.dataset.id).toBe(true);

  // The fallen members of a seat are drawn as two small cards side by side, not one over the other.
  const shared = [...seats.querySelectorAll<HTMLElement>('.seat-stack')].filter(
    stack => stack.querySelectorAll<HTMLElement>('.seat.downed').length === 2,
  );
  expect(shared.length).toBeGreaterThan(0);
  for (const stack of shared) {
    const [first, second] = [...stack.querySelectorAll<HTMLElement>('.seat')].map(card => card.getBoundingClientRect());
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(Math.abs(first!.top - second!.top)).toBeLessThan(2);
    expect(first!.right <= second!.left || second!.right <= first!.left).toBe(true);
  }

  // No two member cards share a piece of the screen.
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      expect(rectsOverlap(cards[i]!.getBoundingClientRect(), cards[j]!.getBoundingClientRect())).toBe(false);
    }
  }

  // Every name is drawn whole: nothing is cut by an ellipsis or by the card's edge.
  for (const card of cards) {
    const name = card.querySelector<HTMLElement>('.seat-name');
    expect(name, card.dataset.id).not.toBeNull();
    expect((name!.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(name!.scrollWidth, card.dataset.id).toBeLessThanOrEqual(name!.clientWidth + 1);
    expect(name!.scrollHeight, card.dataset.id).toBeLessThanOrEqual(name!.clientHeight + 1);
    const nameBox = name!.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    expect(nameBox.left).toBeGreaterThanOrEqual(cardBox.left - 0.5);
    expect(nameBox.right).toBeLessThanOrEqual(cardBox.right + 0.5);
    expect(nameBox.bottom).toBeLessThanOrEqual(cardBox.bottom + 0.5);
  }

  // The member cards still fit the 1280x800 frame without a scroll.
  noScroll(el('.fight-seats'), 'member cards');
});
