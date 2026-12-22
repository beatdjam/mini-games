// A guild with no dungeon open yet: a shortage of money or materials keeps its reason but does not offer the dungeons.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { equipmentItem } from '../../src/data/equipment.ts';
import { FACILITY_TUNE } from '../../src/data/guild.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const guild = freshGuild();
guild.money = 0;
guild.materials = 0;

beforeAll(async () => {
  await bootPage(guild);
});

test('a guild with no open dungeon shows no dungeon link beside its shortages', () => {
  showGuildTab('shop');
  const price = equipmentItem('ironSword')!.price;
  const card = el<HTMLElement>('#glShopStock [data-shop-item="ironSword"]');
  expect(card.querySelector('.disabled-reason')?.textContent).toBe(t('reason.moneyShort', { n: price }));
  expect(card.querySelector('[data-reason-go="dungeons"]')).toBeNull();

  showGuildTab('reception');
  const candidate = loadGuildProgress().scouts[0]!;
  const scout = el<HTMLElement>(`#glReception [data-scout="${candidate.id}"]`);
  expect(scout.querySelector('.disabled-reason')?.textContent).toBe(t('reason.moneyShort', { n: candidate.price }));
  expect(scout.querySelector('[data-reason-go="dungeons"]')).toBeNull();

  showGuildTab('facilities');
  const cost = FACILITY_TUNE.barracks.costs[0]!;
  const facility = el<HTMLElement>('#glFacilities [data-facility="barracks"]');
  expect(facility.querySelector('.disabled-reason')?.textContent).toBe(
    [t('reason.moneyShort', { n: cost.money }), t('reason.materialsShort', { n: cost.materials })].join(t('list.sep')),
  );
  expect(facility.querySelector('[data-reason-go="dungeons"]')).toBeNull();
});
