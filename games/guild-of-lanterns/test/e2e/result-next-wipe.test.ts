import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('a wiped dive sends the second button to the reception for the rescue', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  // The new dive starts with the row that turns back when an ally falls; a wipe test asks the party to go on.
  el<HTMLButtonElement>('#glRetreat [data-role="when-word"]').click();
  change('#glRetreat [data-role="when"]', 'never');
  await setSeed(10);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  expect(el<HTMLElement>('#glDiveResult').hidden).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.wipe'));
  // The main button still returns to the guild; the second one goes to the desk that takes the rescue.
  expect(el<HTMLElement>('#glGuildReturn').classList.contains('primary')).toBe(true);
  const next = el<HTMLButtonElement>('#glDiveResult [data-result-next]');
  expect(next.textContent).toBe(t('result.goRescue'));
  expect(next.dataset.homeGo).toBe('reception');

  next.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="reception"]').hidden).toBe(false);
  expect(el<HTMLElement>('#glGuildTabs [data-guild-parent="guild"]').classList.contains('active')).toBe(true);
});
