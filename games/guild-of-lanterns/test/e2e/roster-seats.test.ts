import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, openLeague, resetLeague, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

// The seat a member sits in on the roster's seat shape, or null when the member is not on it.
function rosterSeatOf(id: string): string | null {
  const card = el<HTMLElement>(`#glRoster [data-roster-member="${id}"]`);
  return card.closest<HTMLElement>('[data-roster-seat]')?.dataset.rosterSeat ?? null;
}

test('a front member moves to an empty back seat, and the build screen keeps the seat', () => {
  showGuildTab('roster');
  // With a swordsman in front, the empty back seat takes the chosen member; the front keeps the other swordsman.
  expect(rosterSeatOf('swordsman-1')).toBe('1');
  el<HTMLElement>('#glRoster [data-roster-seat="1"]').click();
  expect(el<HTMLElement>('#glRoster [data-roster-seat="1"]').dataset.rosterPick).toBe('own');
  expect(el<HTMLElement>('#glRoster [data-roster-seat="6"]').dataset.rosterPick).toBe('open');
  expect(el<HTMLElement>('#glRoster [data-roster-seat="6"]').classList.contains('open-target')).toBe(true);
  el<HTMLElement>('#glRoster [data-roster-seat="6"]').click();
  expect(rosterSeatOf('swordsman-1')).toBe('6');
  expect(el('#glRoster [data-roster-seat="1"] [data-roster-member="swordsman-1"]')).toBeNull();
  expect(el<HTMLElement>('#glRoster [data-roster-seat="1"]').classList.contains('empty')).toBe(true);
  // The chosen seat is put away once the move is done.
  expect(el<HTMLElement>('#glRoster [data-roster-seat="1"]').dataset.rosterPick).toBe('idle');
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
  // The build screen draws the same seats.
  openLeague('horde');
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-1"]').dataset.seat).toBe('6');
  expect(el('#glBoard .board-token.ally[data-member="swordsman-1"]')).toBeTruthy();
});

test('two members swap their seats on the roster, and the build screen keeps the swap', () => {
  showGuildTab('roster');
  // The archer moves to the mage's seat and the mage takes the archer's.
  el<HTMLElement>('#glRoster [data-roster-seat="4"]').click();
  el<HTMLElement>('#glRoster [data-roster-seat="5"]').click();
  expect(rosterSeatOf('archer-1')).toBe('5');
  expect(rosterSeatOf('mage-1')).toBe('4');
  openLeague('horde');
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="archer-1"]').dataset.seat).toBe('5');
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="mage-1"]').dataset.seat).toBe('4');
});

test('a seat the front rule refuses looks unpressable and leaves the seats alone', () => {
  // The new guild keeps one member in front, so the front cannot give that seat up.
  resetLeague('novice');
  showGuildTab('roster');
  expect(rosterSeatOf('swordsman-1')).toBe('1');
  el<HTMLElement>('#glRoster [data-roster-seat="1"]').click();
  const blocked = el<HTMLElement>('#glRoster [data-roster-seat="6"]');
  expect(blocked.dataset.rosterPick).toBe('blocked');
  expect(blocked.classList.contains('blocked')).toBe(true);
  blocked.click();
  expect(rosterSeatOf('swordsman-1')).toBe('1');
  // The chosen seat stays chosen after a refused move, and a second press puts it away.
  expect(el<HTMLElement>('#glRoster [data-roster-seat="1"]').dataset.rosterPick).toBe('own');
  el<HTMLElement>('#glRoster [data-roster-seat="1"]').click();
  expect(el<HTMLElement>('#glRoster [data-roster-seat="1"]').dataset.rosterPick).toBe('select');
});
