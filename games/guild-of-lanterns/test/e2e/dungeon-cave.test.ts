import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, change, noScroll, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(hordeConqueredGuild());
});

test('the horde league opens the cave card, and a party can walk its six floors', async () => {
  showGuildTab('dungeons');
  const card = el('#glDungeons [data-dungeon="cave"]');
  expect(card).toBeTruthy();
  expect(card.classList.contains('locked')).toBe(false);
  expect(card.textContent).toContain(t('dungeon.cave'));
  expect(card.querySelector('.dungeon-meta')?.textContent).toBe(t('guild.dungeonFloors', { n: 6 }));
  expect(card.querySelectorAll('.dungeon-foes img').length).toBeGreaterThan(0);

  // The new dungeons keep their cards in one row, and the deepest stays behind its league.
  const catacomb = el('#glDungeons [data-dungeon="catacomb"]');
  expect(catacomb.classList.contains('locked')).toBe(true);
  expect(catacomb.textContent).toContain(t('guild.dungeonLocked', { league: t('league.crypt') }));
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="dungeons"]'), 'dungeons');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="cave"]').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glDungeonFloors').querySelectorAll('.floor-chip')).toHaveLength(6);
  expect(el('#glBoard').querySelectorAll('.board-token.enemy').length).toBeGreaterThan(0);
  noScroll(el<HTMLElement>('#glBuild'), 'cave departure');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);

  // The first floor's retreat row sends the party home after it clears the floor, or a wipe ends the dive there.
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  const headline = el('#glDiveResult .result-headline').textContent;
  expect([t('dive.end.return'), t('dive.end.wipe')]).toContain(headline);
});
