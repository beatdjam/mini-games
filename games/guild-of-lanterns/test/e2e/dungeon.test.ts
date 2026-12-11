import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, noScroll, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('a conquered league opens the forest card, and an instant dive shows experience and materials', async () => {
  showGuildTab('dungeons');
  const card = el('#glDungeons [data-dungeon="forest"]');
  expect(card).toBeTruthy();
  expect(card.classList.contains('locked')).toBe(false);
  expect(card.querySelector('.dungeon-meta')?.textContent).toBe(t('guild.dungeonFloors', { n: 5 }));
  expect(card.querySelectorAll('.dungeon-foes img').length).toBeGreaterThan(0);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="dungeons"]'), 'dungeons');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // The departure uses the guild's party, its rules and the retreat rows.
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glDungeonFloors').querySelectorAll('.floor-chip')).toHaveLength(5);
  expect(el('#glRetreat').querySelectorAll('.rule')).toHaveLength(1);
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
  expect(result).toContain(t('dive.materials', { n: 6 }));
  expect(result).toContain(t('dive.expTitle'));
  expect(result).toContain(t('member.swordsman-1'));

  el<HTMLButtonElement>('#glGuildReturn').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
});

test('a fixed-seed wipe strands the party, and the roster shows where each member waits', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.wipe'));

  el<HTMLButtonElement>('#glGuildReturn').click();
  showGuildTab('roster');
  const card = el('#glRoster [data-roster-member="swordsman-1"]');
  expect(card.classList.contains('stranded')).toBe(true);
  expect(card.textContent).toContain(t('guild.strandedShort'));

  // The dungeon card carries the rescue way in, and the departure names the floor to reach.
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-rescue="forest"]').click();
  expect(el('#glDiveNote').textContent).toBe(
    t('guild.dungeonRescueTarget', { dungeon: t('dungeon.forest'), floor: 4 }),
  );
});
