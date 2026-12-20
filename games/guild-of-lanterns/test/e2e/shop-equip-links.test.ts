// The shop's equip button puts an item on a member on the spot and the member detail's empty slot opens the shop.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const PHONE = { width: 390, height: 844 };

const GUILD = freshGuild();
GUILD.money = 100;
GUILD.warehouse = [];

beforeAll(async () => {
  await bootPage(GUILD);
});

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

function noSideScroll(width: number, name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(width);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(width);
  expect(el<HTMLElement>('#glApp').getBoundingClientRect().right, `${name} app`).toBeLessThanOrEqual(width + 0.5);
  const guild = el<HTMLElement>('#glGuild');
  expect(guild.scrollWidth, `${name} guild`).toBeLessThanOrEqual(guild.clientWidth + 1);
}

test('the shop buys an item and its equip button puts it on the swordsman', () => {
  showGuildTab('shop');
  const buy = el<HTMLButtonElement>('#glShopStock [data-shop-buy="ironSword"]');
  expect(buy.disabled).toBe(false);
  buy.click();
  expect(loadGuildProgress().money).toBe(70);
  expect(loadGuildProgress().warehouse).toEqual(['ironSword']);

  const card = el<HTMLElement>('#glShopWarehouse [data-shop-warehouse-item="ironSword"]');
  const equip = card.querySelector<HTMLButtonElement>('[data-shop-equip="ironSword"]')!;
  expect(equip.textContent).toBe(t('guild.shopEquip'));
  equip.click();
  const picker = el<HTMLElement>('#glShopWarehouse [data-shop-equip-picker="ironSword"]');
  const choices = [...picker.querySelectorAll<HTMLButtonElement>('[data-shop-equip-member]')];
  expect(choices.map(node => node.dataset.shopEquipMember)).toEqual(['swordsman-1', 'swordsman-2']);
  expect(picker.querySelector('[data-shop-equip-member="archer-1"]')).toBeNull();
  expect(picker.querySelector('[data-shop-equip-member="mage-1"]')).toBeNull();
  expect(picker.querySelector<HTMLButtonElement>('[data-shop-equip-member="swordsman-1"]')!.textContent).toBe(
    t('member.swordsman-1'),
  );
  picker.querySelector<HTMLButtonElement>('[data-shop-equip-member="swordsman-1"]')!.click();
  expect(loadGuildProgress().equipment['swordsman-1']).toEqual({ weapon: 'ironSword' });
  expect(loadGuildProgress().warehouse).not.toContain('ironSword');
  expect(el('#glShopWarehouse [data-shop-equip-picker="ironSword"]')).toBeNull();
  const message = el<HTMLElement>('#glShopMessage');
  expect(message.hidden).toBe(false);
  expect(message.textContent).toBe(t('guild.shopEquipped', { name: t('member.swordsman-1') }));
});

test('the shop equip button buys a stock item first, returns the replaced item, and shows the reason when money is short', () => {
  showGuildTab('shop');
  el<HTMLButtonElement>('#glShopStock [data-shop-equip="leatherArmor"]').click();
  el<HTMLButtonElement>('#glShopStock [data-shop-equip-member="swordsman-2"]').click();
  expect(loadGuildProgress().money).toBe(38);
  expect(loadGuildProgress().equipment['swordsman-2']).toEqual({ armor: 'leatherArmor' });

  el<HTMLButtonElement>('#glShopStock [data-shop-equip="clothRobe"]').click();
  el<HTMLButtonElement>('#glShopStock [data-shop-equip-member="swordsman-2"]').click();
  const after = loadGuildProgress();
  expect(after.money).toBe(14);
  expect(after.equipment['swordsman-2']).toEqual({ armor: 'clothRobe' });
  expect(after.warehouse).toContain('leatherArmor');

  el<HTMLButtonElement>('#glShopStock [data-shop-equip="woodenCharm"]').click();
  const picker = el<HTMLElement>('#glShopStock [data-shop-equip-picker="woodenCharm"]');
  const charmChoice = picker.querySelector<HTMLButtonElement>('[data-shop-equip-member="swordsman-1"]')!;
  expect(charmChoice.disabled).toBe(true);
  expect(picker.querySelector('[data-disabled-reason]')?.textContent).toBe(t('reason.moneyShort', { n: 6 }));
  el<HTMLButtonElement>('#glShopStock [data-shop-equip="woodenCharm"]').click();
  expect(el('#glShopStock [data-shop-equip-picker="woodenCharm"]')).toBeNull();
});

test('the member detail shows the shop-equipped item and opens the shop from an empty slot', () => {
  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.querySelector('[data-roster-equip-slot="weapon"] .roster-equip-slot-name')?.textContent).toBe(
    t('equipment.name.ironSword'),
  );
  detail.querySelector<HTMLButtonElement>('[data-roster-equip-slot="accessory"]')!.click();
  expect(el<HTMLElement>('#glRosterDetail .roster-equip-none').textContent).toBe(t('guild.equipmentNoChoice'));
  const goShop = el<HTMLButtonElement>('#glRosterDetail [data-roster-go-shop]');
  expect(goShop.textContent).toBe(t('guild.equipmentGoShop'));
  goShop.click();
  expect(el<HTMLElement>('#glShop').hidden).toBe(false);
  expect(el('#glGuild [data-guild-tab="shop"]').classList.contains('active')).toBe(true);
  noScroll(el<HTMLElement>('#glShop'), 'shop panel after detail');
});

test('the shop equip board and the detail shop button fit a phone held upright', async () => {
  await page.viewport(PHONE.width, PHONE.height);
  showGuildTab('shop');
  el<HTMLButtonElement>('#glShopWarehouse [data-shop-equip="leatherArmor"]').click();
  noSideScroll(PHONE.width, 'shop equip portrait');
  const equip = el<HTMLButtonElement>('#glShopWarehouse [data-shop-equip="leatherArmor"]');
  expect(equip.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  const picker = el<HTMLElement>('#glShopWarehouse [data-shop-equip-picker="leatherArmor"]');
  expect(picker.scrollWidth).toBeLessThanOrEqual(picker.clientWidth + 1);
  for (const node of visible('#glShop .shop-card, #glShop .shop-equip-picker .shop-equip-member')) {
    const rect = node.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
  }
  for (const member of visible('#glShopWarehouse [data-shop-equip-member]')) {
    expect(member.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  }

  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="archer-1"] .roster-name').click();
  el<HTMLButtonElement>('#glRosterDetail [data-roster-equip-slot="weapon"]').click();
  const goShop = el<HTMLButtonElement>('#glRosterDetail [data-roster-go-shop]');
  expect(goShop.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  noSideScroll(PHONE.width, 'detail shop button portrait');
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth + 1);
});
