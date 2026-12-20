import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { rescueRequests } from '../../src/logic/arena.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, setSeed, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('a wiped dive offers both rescue ways: go yourself or request at the reception', async () => {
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
  // The main button still returns to the guild; the two secondary ways lead to the departure and the desk.
  expect(el<HTMLElement>('#glGuildReturn').classList.contains('primary')).toBe(true);
  const request = rescueRequests(loadGuildProgress())[0]!;
  const self = el<HTMLButtonElement>('#glDiveResult [data-result-next="rescueSelf"]');
  expect(self.textContent).toBe(t('guild.rescueSelfGo'));
  expect(self.dataset.homeGo).toBe('dungeon');
  expect(self.dataset.homeDungeon).toBe(request.dungeon);
  expect(self.dataset.homeRescue).toBe(String(request.floor));
  expect(self.disabled).toBe(false);
  const order = el<HTMLButtonElement>('#glDiveResult [data-result-next="rescue"]');
  expect(order.textContent).toBe(t('guild.rescueOrderGo', { n: request.cost }));
  expect(order.dataset.homeGo).toBe('reception');

  order.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="reception"]').hidden).toBe(false);
  expect(el<HTMLElement>('#glGuildTabs [data-guild-parent="guild"]').classList.contains('active')).toBe(true);
});
