import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, noScroll, selectMember, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

// Take out every member the departure has picked, then pick the ones named, from the chips above the board.
function pickDiveParty(ids: readonly string[]): void {
  let picked = [...document.querySelectorAll<HTMLButtonElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')];
  while (picked.length > 0) {
    picked[0]!.click();
    picked = [...document.querySelectorAll<HTMLButtonElement>('#glDivePicks [data-dive-pick][aria-pressed="true"]')];
  }
  for (const id of ids) el<HTMLButtonElement>(`#glDivePicks [data-dive-pick="${id}"]`).click();
}

test('a conquered league opens the forest card, and an instant dive shows experience and materials', async () => {
  showGuildTab('dungeons');
  const card = el('#glDungeons [data-dungeon="forest"]');
  expect(card).toBeTruthy();
  expect(card.classList.contains('locked')).toBe(false);
  expect(card.querySelector('.dungeon-meta')?.textContent).toBe(t('guild.dungeonFloors', { n: 5 }));
  expect(card.querySelector('.dungeon-record')?.textContent).toBe(t('dungeon.recordLine', { floor: 0, clears: 0 }));
  expect(card.querySelectorAll('.dungeon-foes img').length).toBeGreaterThan(0);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="dungeons"]'), 'dungeons');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // The departure uses the guild's party, its rules and the retreat rows.
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glDiveRecord').textContent).toBe(t('dungeon.recordLine', { floor: 0, clears: 0 }));
  expect(el('#glDungeonFloors').querySelectorAll('.floor-chip')).toHaveLength(5);
  // The chosen floor keeps its words readable: the gold words do not sit on a gold ground.
  const activeFloor = el<HTMLElement>('#glDungeonFloors .floor-chip.active');
  expect(getComputedStyle(activeFloor).color).not.toBe(getComputedStyle(activeFloor).backgroundColor);
  expect(el('#glRetreat').querySelectorAll('.rule')).toHaveLength(1);
  // The board shows the first floor's enemies before the dive starts.
  expect(el('#glBoard').querySelectorAll('.board-token.enemy')).toHaveLength(3);
  expect(el('#glBoard .board-token.enemy[data-enemy-kind="golem"]')).toBeTruthy();
  // The party seats keep the arena's height, so the face, name and class line stay inside their seat.
  for (const token of el('#glBoard').querySelectorAll<HTMLElement>('.board-token.ally')) {
    const seat = token.getBoundingClientRect();
    for (const part of token.querySelectorAll<HTMLElement>('.board-face, .board-name, .board-meta')) {
      const box = part.getBoundingClientRect();
      expect(box.top, `${part.className} top`).toBeGreaterThanOrEqual(seat.top - 0.5);
      expect(box.bottom, `${part.className} bottom`).toBeLessThanOrEqual(seat.bottom + 0.5);
      expect(box.left, `${part.className} left`).toBeGreaterThanOrEqual(seat.left - 0.5);
      expect(box.right, `${part.className} right`).toBeLessThanOrEqual(seat.right + 0.5);
    }
  }
  // A retreat condition reads as a chip like a rule row: its pickers stay hidden until the chip is pressed.
  for (const picker of el('#glRetreat').querySelectorAll<HTMLSelectElement>('select')) {
    expect(getComputedStyle(picker).display, `${picker.dataset.role} stays a chip`).toBe('none');
  }
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  expect(getComputedStyle(el('#glRetreat [data-role="when"]')).display).not.toBe('none');
  noScroll(el<HTMLElement>('#glBuild'), 'dungeon departure');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');

  // One instant dive turns back after the first floor, so the result carries a depth, experience and materials.
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  const result = el('#glDiveResult').textContent ?? '';
  expect(result).toContain(t('dive.money', { n: DIVE_TUNE.moneyPerFloor }));
  expect(result).toContain(t('dive.materials', { n: DIVE_TUNE.materialsPerFloor }));
  expect(result).toContain(t('dive.recordUpdate', { dungeon: t('dungeon.forest'), before: 0, after: 1 }));
  expect(result).toContain(t('dive.expTitle'));
  expect(result).toContain(t('member.swordsman-1'));

  el<HTMLButtonElement>('#glGuildReturn').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
  showGuildTab('dungeons');
  expect(el('#glDungeons [data-dungeon="forest"] .dungeon-record')?.textContent).toBe(
    t('dungeon.recordLine', { floor: 1, clears: 0 }),
  );
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  expect(el('#glDiveRecord').textContent).toBe(t('dungeon.recordLine', { floor: 1, clears: 0 }));
});

test('a bench member can be picked on the departure and sent into the dive', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  const bench = el<HTMLButtonElement>('#glDivePicks [data-dive-pick="cleric-1"]');
  expect(bench.getAttribute('aria-pressed')).toBe('false');

  // The full party swaps the selected member for the bench member.
  selectMember(0);
  bench.click();
  expect(el('#glDivePicks [data-dive-pick="cleric-1"]').getAttribute('aria-pressed')).toBe('true');
  expect(el('#glBoard .board-token.ally[data-member="cleric-1"]')).toBeTruthy();

  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(2);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  expect(el('#glDiveResult').textContent).toContain(t('member.cleric-1'));
  el<HTMLButtonElement>('#glGuildReturn').click();
});

test('the retreat chip names the floor the party cleared', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  // The word is behind the chip; the chip reads the kind and the floor it names together.
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  const chip = el('#glRetreat [data-role="when-word"]');
  expect(chip.textContent).toBe(t('dive.retreatReached', { n: 1 }));
  expect(chip.textContent).toContain('1');
});

test('a fixed-seed wipe strands the party, and the roster shows where each member waits', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  // Send the arena's own party, so the wipe strands the members seated there.
  pickDiveParty(['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1']);
  // The new dive starts with the row that turns back when an ally falls; a wipe test asks the party to go on.
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'never');
  await setSeed(10);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.wipe'));
  // A wipe brings no experience, so the result leaves the experience rows out.
  expect(el('#glDiveResult').textContent).not.toContain(t('dive.expTitle'));
  expect(el('#glDiveResult').querySelectorAll('.dive-exp-row')).toHaveLength(0);

  el<HTMLButtonElement>('#glGuildReturn').click();
  showGuildTab('roster');
  // The stranded members keep their arena party mark and wear the stranded mark beside it.
  const card = el('#glRoster [data-roster-member="swordsman-1"]');
  expect(card.classList.contains('stranded')).toBe(true);
  expect(card.querySelector('[data-mark="arena"]')).toBeTruthy();
  expect(card.querySelector('[data-mark="stranded"]')?.textContent).toContain(t('guild.strandedShort'));
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // The dungeon card carries the rescue way in, and the departure names the floor to reach.
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-rescue="forest"]').click();
  expect(el('#glDiveNote').textContent).toBe(
    t('guild.dungeonRescueTarget', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 4 }),
    }),
  );
});
