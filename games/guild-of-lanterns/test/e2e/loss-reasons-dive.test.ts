// A wiped guild dive shows the same reason cards, and seeing a scene returns to the result without settling the dive again.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('a wiped dive shows its reasons and a scene returns without paying or stranding twice', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'never');
  await setSeed(10);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.wipe'));
  const reasons = [...el<HTMLElement>('#glDiveResult').querySelectorAll<HTMLElement>('[data-result-reason]')];
  expect(reasons.length).toBeGreaterThan(0);
  expect(reasons.length).toBeLessThanOrEqual(3);
  for (const reason of reasons) {
    expect(reason.querySelector('.result-reason-title')?.textContent).toBeTruthy();
    expect(reason.querySelector('[data-result-scene]')?.textContent).toBe(t('result.seeScene'));
  }

  const before = JSON.stringify(loadGuildProgress());
  el<HTMLButtonElement>('#glDiveResult [data-result-scene]').click();
  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.wipe'));
  expect(JSON.stringify(loadGuildProgress())).toBe(before);
});
