import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, openLeagueMatch, resetLeague, setSeed } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

function pickedIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')].map(
    chip => chip.dataset.divePick ?? '',
  );
}

test('the arena party picks its members from the chips, and the board follows', () => {
  resetLeague('novice');
  openLeagueMatch('novice', 0);
  // The top row names the arena party and marks the members who go out.
  expect(el('#glDivePicks').hidden).toBe(false);
  expect(el('#glDivePicks .dive-picks-label').textContent).toBe(t('guild.arenaParty'));
  expect(pickedIds()).toEqual(['swordsman-1', 'archer-1', 'mage-1']);
  // Take the mage out, then put the second swordsman in.
  el<HTMLButtonElement>('#glDivePicks [data-dive-pick="mage-1"]').click();
  expect(pickedIds()).not.toContain('mage-1');
  expect(el('#glBoard .board-token.ally[data-member="mage-1"]')).toBeNull();
  el<HTMLButtonElement>('#glDivePicks [data-dive-pick="swordsman-2"]').click();
  expect(pickedIds()).toContain('swordsman-2');
  expect(el('#glBoard .board-token.ally[data-member="swordsman-2"]')).toBeTruthy();
  expect(loadGuildProgress().arenaParty.members).toContain('swordsman-2');
  expect(loadGuildProgress().arenaParty.members).not.toContain('mage-1');
});

test('a front member moves to an empty back seat, and the build screen keeps the seat', () => {
  openLeagueMatch('novice', 0);
  // The party now has two front swordsmen; the front keeps one when the other steps back.
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-1"]').dataset.seat).toBe('1');
  el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-1"]').click();
  el<HTMLElement>('#glBoard [data-form-seat="6"]').click();
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-1"]').dataset.seat).toBe('6');
  expect(loadGuildProgress().arenaParty.seats['swordsman-1']).toBe(6);
});

test('two members swap their seats on the board, and the swap is saved', () => {
  openLeagueMatch('novice', 0);
  // The archer moves to the second swordsman's seat and the swordsman takes the archer's.
  el<HTMLElement>('#glBoard .board-token.ally[data-member="archer-1"]').click();
  el<HTMLElement>('#glBoard [data-form-seat="2"]').click();
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="archer-1"]').dataset.seat).toBe('2');
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-2"]').dataset.seat).toBe('4');
  const saved = loadGuildProgress();
  expect(saved.arenaParty.seats['archer-1']).toBe(2);
  expect(saved.arenaParty.seats['swordsman-2']).toBe(4);
});

test('a seat the front rule refuses leaves the seats alone', () => {
  // The new guild keeps one member in front, so the front cannot give that seat up.
  resetLeague('novice');
  openLeagueMatch('novice', 0);
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-1"]').dataset.seat).toBe('1');
  el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-1"]').click();
  el<HTMLElement>('#glBoard [data-form-seat="6"]').click();
  expect(el<HTMLElement>('#glBoard .board-token.ally[data-member="swordsman-1"]').dataset.seat).toBe('1');
});

test('the arena party chosen on the build screen can fight a match', async () => {
  openLeagueMatch('novice', 0);
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(true);
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);
  expect(el('#glFightSeats').querySelectorAll('.seat').length).toBeGreaterThan(0);
});
