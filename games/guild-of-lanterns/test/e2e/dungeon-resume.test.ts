// The guild's dive keeps its floor when the page is left in the middle of it: the dungeon tab offers the way back to
// the same floor, and the dive brings home the same result it would have without the leave.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('leaving a dive in the middle of a floor and coming back plays the same floor', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const floorLine = t('dive.status', {
    floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 1 }),
    total: DUNGEONS.forest.floors.length,
  });
  expect(el('#glDiveStatus').textContent).toContain(floorLine);

  // Leave before the floor ends; the dungeon tab keeps the dive on the floor it stopped on.
  el<HTMLButtonElement>('#glBackToGuild').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
  expect(el<HTMLElement>('#glDiveStates').hidden).toBe(false);
  expect(el('#glDiveStates').textContent).toContain(t('dungeon.forest'));
  expect(el('#glDiveStates').textContent).toContain(
    t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 1 }),
  );
  const resume = el<HTMLButtonElement>('#glDiveStates [data-dive-resume="0"]');
  expect(resume.textContent).toBe(t('guild.diveResume'));

  // The same floor plays again from its start, and the dive still comes home after clearing it.
  resume.click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);
  expect(el('#glDiveStatus').textContent).toContain(floorLine);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  await expect.poll(() => el<HTMLElement>('#glDiveResult').hidden, { timeout: 60000 }).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  expect(el('#glDiveResult').textContent).toContain(t('dive.materials', { n: DIVE_TUNE.materialsPerFloor }));
});
