// A dungeon trodden by a dive shows its wear and reward share on its card and on the departure screen, and the next
// dive's result names what the wear took off.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, noScroll, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

function wearLine(stage: 'quiet' | 'rough' | 'worn', pct: number): string {
  return t('dungeon.wearLine', {
    stage: t(`dungeon.wear.${stage}`),
    reward: t('dungeon.rewardPct', { pct }),
  });
}

test('a dungeon card and its departure show wear and reward, and a repeated dive result names the cut', async () => {
  showGuildTab('dungeons');
  const card = el('#glDungeons [data-dungeon="forest"]');
  expect(card.querySelector('.dungeon-wear')?.textContent).toBe(wearLine('quiet', 100));
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="dungeons"]'), 'dungeons');

  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  expect(el('#glDiveWear').textContent).toBe(wearLine('quiet', 100));
  noScroll(el<HTMLElement>('#glBuild'), 'dungeon departure');
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult').textContent).not.toContain(t('dive.wearCut', { money: 1, materials: 1 }));
  el<HTMLButtonElement>('#glGuildReturn').click();

  showGuildTab('dungeons');
  expect(el('#glDungeons [data-dungeon="forest"] .dungeon-wear')?.textContent).toBe(wearLine('quiet', 97));
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  expect(el('#glDiveWear').textContent).toBe(wearLine('quiet', 97));
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult').textContent).toContain(t('dive.wearCut', { money: 1, materials: 1 }));
});
