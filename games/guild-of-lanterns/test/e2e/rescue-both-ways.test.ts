import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { homeGuide, rescueRequests } from '../../src/logic/arena.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage, change, openGuild, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  const guild = fullRosterGuild();
  guild.money = 5000;
  // Every member is ready and fresh, so both parties can be wiped in one flow and someone stays to send again.
  guild.teachers = [];
  guild.apprentices = {};
  guild.retired = [];
  guild.stranded = {};
  guild.downed = [];
  for (const id of guild.roster) guild.memberExp[id] = 0;
  await bootPage(guild);
});

function deepestForestFloor(): number {
  return Math.max(
    ...Object.values(loadGuildProgress().stranded)
      .filter(entry => entry.dungeon === 'forest')
      .map(entry => entry.floor),
  );
}

async function wipeIntoForest(): Promise<void> {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  // A remembered party whose members are all stranded comes back empty; pick the ready members for the next party.
  let picked = [...document.querySelectorAll<HTMLButtonElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')];
  while (picked.length < 4) {
    const free = [...document.querySelectorAll<HTMLButtonElement>('#glDivePicks [data-dive-pick]:not(:disabled)')].find(
      chip => chip.getAttribute('aria-pressed') !== 'true',
    );
    if (!free) break;
    free.click();
    picked = [...document.querySelectorAll<HTMLButtonElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')];
  }
  // The new dive starts with the row that turns back when an ally falls; a wipe test asks the party to go on.
  if (getComputedStyle(el<HTMLElement>('#glRetreat [data-role="when"]')).display === 'none') {
    el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  }
  change('#glRetreat [data-role="when"]', 'never');
  await setSeed(10);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.wipe'));
}

function openHome(): void {
  openGuild();
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
}

function expectRescueDeparture(floor = deepestForestFloor()): void {
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glDiveNote').textContent).toBe(
    t('guild.dungeonRescueTarget', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor }),
    }),
  );
}

test('after a wipe the result frame and the home card both lead to going yourself and to requesting', async () => {
  await wipeIntoForest();
  const saved = loadGuildProgress();
  const request = rescueRequests(saved)[0]!;

  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ] as const) {
    await page.viewport(width, height);
    const frame = el<HTMLElement>('#glDiveResult').getBoundingClientRect();
    expect(frame.left, `${width} frame left`).toBeGreaterThanOrEqual(-0.5);
    expect(frame.right, `${width} frame right`).toBeLessThanOrEqual(width + 0.5);
    expect(frame.top, `${width} frame top`).toBeGreaterThanOrEqual(-0.5);
    expect(frame.bottom, `${width} frame bottom`).toBeLessThanOrEqual(height + 0.5);
    expect(document.documentElement.scrollWidth, `${width} sideways`).toBeLessThanOrEqual(width);
    for (const button of document.querySelectorAll<HTMLButtonElement>('#glDiveResult .result-actions button')) {
      if (!button.getClientRects().length) continue;
      const rect = button.getBoundingClientRect();
      expect(rect.left, `${width} button left`).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right, `${width} button right`).toBeLessThanOrEqual(width + 0.5);
      expect(rect.top, `${width} button top`).toBeGreaterThanOrEqual(-0.5);
      expect(rect.bottom, `${width} button bottom`).toBeLessThanOrEqual(height + 0.5);
      if (width === 390) expect(rect.height, 'portrait button height').toBeGreaterThanOrEqual(44);
    }
  }
  await page.viewport(1280, 800);

  // The result frame carries both rescue ways.
  const resultSelf = el<HTMLButtonElement>('#glDiveResult [data-result-next="rescueSelf"]');
  expect(resultSelf.textContent).toBe(t('guild.rescueSelfGo'));
  expect(resultSelf.disabled).toBe(false);
  expect(resultSelf.dataset.homeDungeon).toBe(request.dungeon);
  expect(resultSelf.dataset.homeRescue).toBe(String(request.floor));
  const resultOrder = el<HTMLButtonElement>('#glDiveResult [data-result-next="rescue"]');
  expect(resultOrder.textContent).toBe(t('guild.rescueOrderGo', { n: request.cost }));
  expect(resultOrder.dataset.homeGo).toBe('reception');

  resultSelf.click();
  expectRescueDeparture();
  openGuild();

  // A second wipe leaves the stranded party again so the remaining ways can be walked from the result and the home.
  await wipeIntoForest();
  const current = rescueRequests(loadGuildProgress())[0]!;
  el<HTMLButtonElement>('#glDiveResult [data-result-next="rescue"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="reception"]').hidden).toBe(false);

  // The reception's request card goes to the departure for its own floor.
  const receptionSelf = el<HTMLButtonElement>('#glReceptionRescues .reception-rescue [data-rescue-self]');
  expect(receptionSelf.textContent).toBe(t('guild.rescueSelfGo'));
  expect(receptionSelf.disabled).toBe(false);
  receptionSelf.click();
  expectRescueDeparture();
  openGuild();

  // The home's receptionist sends the guild to the rescue departure and leaves no matching rescue card.
  openHome();
  const guide = homeGuide(loadGuildProgress());
  expect(guide.kind).toBe('rescue');
  expect(guide.target.kind).toBe('dungeon');
  const guideFloor = guide.target.kind === 'dungeon' ? guide.target.rescueFloor : undefined;
  expect(
    document.querySelector(
      `#glHomeCards [data-home-card="rescue"] [data-home-action="self"][data-home-rescue="${guideFloor}"]`,
    ),
  ).toBeNull();
  const homeSelf = el<HTMLButtonElement>('#glHomeGuideGo');
  expect(homeSelf.textContent).toBe(guide.label);
  expect(homeSelf.dataset.homeGo).toBe('dungeon');
  expect(homeSelf.dataset.homeDungeon).toBe('forest');
  expect(homeSelf.dataset.homeRescue).toBe(String(guideFloor));
  homeSelf.click();
  expectRescueDeparture(guideFloor ?? 1);
  openGuild();

  // The dungeon card's request button sits beside its own rescue way and opens the reception.
  showGuildTab('dungeons');
  const dungeonOrder = el<HTMLButtonElement>('#glDungeons [data-dungeon-rescue-order="forest"]');
  expect(dungeonOrder.textContent).toBe(t('guild.rescueOrderGo', { n: current.cost }));
  expect(el<HTMLButtonElement>('#glDungeons [data-dungeon-rescue="forest"]')).not.toBeNull();
  dungeonOrder.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="reception"]').hidden).toBe(false);
});
