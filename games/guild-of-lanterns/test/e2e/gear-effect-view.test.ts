// The equipment screens show the one-line tactic effect on the shop cards and on the member detail's current item.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { equipItem } from '../../src/logic/arena.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const GUILD = hordeConqueredGuild();
GUILD.money = 1000;
GUILD.warehouse = ['galeBow'];
equipItem(GUILD, 'archer-1', 'galeBow');

beforeAll(async () => {
  await bootPage(GUILD);
});

test('the shop stock and the equipped member slot show the effect sentence', () => {
  showGuildTab('shop');
  const stock = el<HTMLElement>('#glShopStock [data-shop-item="galeBow"]');
  expect(stock.querySelector('.shop-name')?.textContent).toBe(t('equipment.name.galeBow'));
  expect(stock.querySelector('.shop-effect')?.textContent).toBe(t('equipment.effect.flyingAim'));
  expect(el('#glShopStock [data-shop-item="yewBow"] .shop-effect')).toBeNull();

  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="archer-1"] .roster-name').click();
  const slot = el<HTMLElement>('#glRosterDetail [data-roster-equip-slot="weapon"]');
  expect(slot.querySelector('.roster-equip-slot-name')?.textContent).toBe(t('equipment.name.galeBow'));
  expect(slot.querySelector('.roster-equip-slot-effect')?.textContent).toBe(t('equipment.effect.flyingAim'));
  expect(el('#glRosterDetail [data-roster-equip-slot="armor"] .roster-equip-slot-effect')).toBeNull();
});
