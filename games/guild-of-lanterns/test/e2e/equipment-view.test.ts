// The equipment screens: the shop buys into the warehouse and sells back for half, the member detail equips from the
// warehouse and shows the stat difference, and the build screen's member cards carry the equipped slot marks. The
// screens keep their width on a wide screen and a phone held upright.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { equipmentItem } from '../../src/data/equipment.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, noScroll, openLeagueMatch, showGuildTab } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

const GUILD = freshGuild();
GUILD.money = 25;
GUILD.warehouse = ['ironSword', 'leatherArmor', 'huntingBow'];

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

test('the shop buys into the warehouse, shows the reason when money is short, and sells for half', () => {
  showGuildTab('shop');
  const sword = el<HTMLElement>('#glShopStock [data-shop-item="ironSword"]');
  expect(sword.querySelector('.shop-name')?.textContent).toBe(t('equipment.name.ironSword'));
  expect(sword.querySelector('.shop-slot')?.textContent).toBe(t('equipment.slot.weapon'));
  expect(sword.querySelector('.shop-classes')?.textContent).toBe(t('class.swordsman'));
  expect(sword.querySelector('.shop-bonus')?.textContent).toBe(
    t('equipment.bonusPart', { stat: t('guild.stat.atk'), value: '+7' }),
  );
  expect(sword.querySelector('.shop-price')?.textContent).toBe(
    t('dive.money', { n: equipmentItem('ironSword')!.price }),
  );
  const buySword = sword.querySelector<HTMLButtonElement>('[data-shop-buy="ironSword"]')!;
  expect(buySword.textContent).toBe(t('guild.shopBuy'));
  expect(buySword.disabled).toBe(true);
  expect(sword.querySelector('[data-disabled-reason]')?.textContent).toBe(t('reason.moneyShort', { n: 5 }));
  expect(el('#glShopStock [data-shop-item="leatherArmor"] .shop-classes')?.textContent).toBe(t('equipment.allClasses'));

  const buyCharm = el<HTMLButtonElement>('#glShopStock [data-shop-buy="woodenCharm"]');
  expect(buyCharm.disabled).toBe(false);
  buyCharm.click();
  expect(loadGuildProgress().money).toBe(5);
  expect(loadGuildProgress().warehouse).toContain('woodenCharm');
  expect(el<HTMLButtonElement>('#glShopStock [data-shop-buy="woodenCharm"]').disabled).toBe(true);
  const stored = el<HTMLElement>('#glShopWarehouse [data-shop-warehouse-item="woodenCharm"]');
  expect(stored.querySelector('.shop-name')?.textContent).toBe(t('equipment.name.woodenCharm'));
  expect(stored.querySelector('.shop-price')?.textContent).toBe(t('guild.shopSellPrice', { n: 10 }));

  stored.querySelector<HTMLButtonElement>('[data-shop-sell="woodenCharm"]')!.click();
  expect(loadGuildProgress().money).toBe(15);
  expect(loadGuildProgress().warehouse).not.toContain('woodenCharm');
  expect(el('#glShopWarehouse [data-shop-warehouse-item="woodenCharm"]')).toBeNull();

  noSideScroll(WIDE.width, 'shop');
  noScroll(el<HTMLElement>('#glShop'), 'shop panel');
});

test('the member detail equips from the warehouse and shows the stat difference, and the build marks the slots', () => {
  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.querySelectorAll('[data-roster-equip-slot]')).toHaveLength(3);
  for (const slot of ['weapon', 'armor', 'accessory']) {
    const button = detail.querySelector<HTMLButtonElement>(`[data-roster-equip-slot="${slot}"]`)!;
    expect(button.querySelector('.roster-equip-slot-name')?.textContent).toBe(t('guild.equipmentEmpty'));
  }
  const beforeText = detail.querySelector<HTMLElement>('[data-stat="atk"] dd')!.textContent!;
  const beforeAtk = Number(beforeText);
  expect(beforeAtk).toBeGreaterThan(0);

  detail.querySelector<HTMLButtonElement>('[data-roster-equip-slot="weapon"]')!.click();
  // Only the weapon a swordsman can use appears from the warehouse; the bow and the armour stay out.
  expect(el('#glRosterDetail [data-roster-equip-item="ironSword"]')).toBeTruthy();
  expect(el('#glRosterDetail [data-roster-equip-item="huntingBow"]')).toBeNull();
  expect(el('#glRosterDetail [data-roster-equip-item="leatherArmor"]')).toBeNull();
  el<HTMLButtonElement>('#glRosterDetail [data-roster-equip-item="ironSword"]').click();
  expect(loadGuildProgress().equipment['swordsman-1']).toEqual({ weapon: 'ironSword' });
  expect(el('#glRosterDetail [data-roster-equip-slot="weapon"] .roster-equip-slot-name')?.textContent).toBe(
    t('equipment.name.ironSword'),
  );
  const afterAtkText = el<HTMLElement>('#glRosterDetail [data-stat="atk"] dd').textContent;
  const afterAtk = Number(el<HTMLElement>('#glRosterDetail [data-stat="atk"] dd').dataset.after);
  expect(afterAtk).toBeGreaterThan(beforeAtk);
  expect(afterAtkText).toBe(t('guild.statChange', { before: beforeAtk, after: afterAtk }));

  el<HTMLButtonElement>('#glRosterDetail [data-roster-equip-slot="armor"]').click();
  expect(el('#glRosterDetail [data-roster-equip-item="leatherArmor"]')).toBeTruthy();
  el<HTMLButtonElement>('#glRosterDetail [data-roster-equip-item="leatherArmor"]').click();
  expect(loadGuildProgress().equipment['swordsman-1']).toEqual({
    weapon: 'ironSword',
    armor: 'leatherArmor',
  });
  expect(el<HTMLElement>('#glRosterDetail [data-stat="hp"] dd').dataset.before).toBeTruthy();

  const card = detail.querySelector<HTMLElement>('.roster-detail-card')!;
  expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
  expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth + 1);
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();

  openLeagueMatch('novice', 0);
  const chip = el<HTMLElement>('#glDivePicks [data-dive-pick="swordsman-1"]');
  expect([...chip.querySelectorAll<HTMLElement>('.equip-mark')].map(mark => mark.dataset.equipSlot)).toEqual([
    'weapon',
    'armor',
  ]);
  expect(el('#glDivePicks [data-dive-pick="archer-1"]').querySelectorAll('.equip-mark')).toHaveLength(0);
  expect(
    [...el('#glMemberHead').querySelectorAll<HTMLElement>('.equip-mark')].map(mark => mark.dataset.equipSlot),
  ).toEqual(['weapon', 'armor']);
  expect(el('#glBuild').scrollWidth).toBeLessThanOrEqual(el<HTMLElement>('#glBuild').clientWidth + 1);
});

test('the shop, detail and build screens keep their width on a phone held upright', async () => {
  await page.viewport(PHONE.width, PHONE.height);

  showGuildTab('shop');
  noSideScroll(PHONE.width, 'shop portrait');
  for (const node of visible('#glShop .shop-card')) {
    const rect = node.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
  }
  expect(
    el<HTMLElement>('#glShopStock [data-shop-buy="woodenCharm"]').getBoundingClientRect().height,
  ).toBeGreaterThanOrEqual(44);

  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
  noSideScroll(PHONE.width, 'detail portrait');
  expect(el('#glRosterDetail [data-roster-equip-slot="weapon"] .roster-equip-slot-name')?.textContent).toBe(
    t('equipment.name.ironSword'),
  );
  el<HTMLButtonElement>('#glRosterDetail [data-roster-equip-slot="accessory"]').click();
  const detail = el<HTMLElement>('#glRosterDetail');
  expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth + 1);
  expect(detail.getBoundingClientRect().right).toBeGreaterThanOrEqual(PHONE.width - 0.5);
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();

  openLeagueMatch('novice', 0);
  noSideScroll(PHONE.width, 'build portrait');
  const faces = visible('#glBuildFaces .build-face');
  expect(faces.length).toBeGreaterThan(0);
  for (const face of faces) {
    const rect = face.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
  }
  const firstFace = faces[0]!;
  expect([...firstFace.querySelectorAll<HTMLElement>('.equip-mark')].map(mark => mark.dataset.equipSlot)).toEqual([
    'weapon',
    'armor',
  ]);
});
