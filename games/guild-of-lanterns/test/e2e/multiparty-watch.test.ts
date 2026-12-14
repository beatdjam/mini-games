// Two remembered parties leave together: the watch screen shows one small battle for each, and every party home gives
// the batch's one result. One party alone keeps the single dive's own fight screen and result frame.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, setSeed, showGuildTab } from './helpers.ts';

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

function watchCards(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('#glWatch .watch-card')];
}

test('two parties sent together fill the watch screen and end on one shared result', async () => {
  showGuildTab('dungeons');
  expect(document.querySelectorAll('#glDungeons [data-party]').length).toBe(2);
  expect(el('#glDungeons [data-party="dive-party-1"] .dive-party-dungeon').textContent).toBe(t('dungeon.forest'));
  expect(el('#glDungeons [data-party="dive-party-2"] .dive-party-retreat').textContent).toBe(
    t('dive.retreatReached', { n: 1 }),
  );
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="dungeons"]'), 'dungeons with two parties');

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();

  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(watchCards().length).toBe(2);
  expect(document.querySelectorAll('#glDiveResult .batch-result-party').length).toBe(2);
  expect(el('#glDiveResult .batch-result-total').textContent).toContain(t('result.batchTotal'));
  expect(el('#glDiveResult [data-home-go="home"]')).toBeTruthy();
});

test('one party alone keeps the single dive result frame', async () => {
  el<HTMLButtonElement>('#glDiveResult [data-home-go="home"]').click();
  showGuildTab('dungeons');
  await setSeed(1);
  el<HTMLButtonElement>('#glDungeons [data-party-launch="dive-party-1"]').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBeTruthy();
  expect(document.querySelectorAll('#glDiveResult .batch-result-party').length).toBe(0);
  expect(el<HTMLElement>('#glWatch').hidden).toBe(true);
});

test('a press on one party opens its own fight screen and the back way returns to the watch screen', async () => {
  el<HTMLButtonElement>('#glGuildReturn').click();
  showGuildTab('dungeons');
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();
  expect(watchCards().length).toBe(2);
  expect(el<HTMLElement>('#glWatch').hidden).toBe(false);

  el<HTMLButtonElement>('#glWatch [data-watch-party="dive-party-1"]').click();
  expect(el<HTMLElement>('#glWatch').hidden).toBe(true);
  expect(el<HTMLElement>('#glBattle').classList.contains('watching')).toBe(false);
  expect(el('#glStage').querySelector('canvas')).toBeTruthy();
  expect(el('#glFightSeats').querySelectorAll('.seat').length).toBeGreaterThan(0);
  expect(el('#glBackToGuild').textContent).toBe(t('watch.back'));

  el<HTMLButtonElement>('#glBackToGuild').click();
  expect(el<HTMLElement>('#glWatch').hidden).toBe(false);
  expect(watchCards().length).toBe(2);
  el<HTMLButtonElement>('#glBackToGuild').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
});
