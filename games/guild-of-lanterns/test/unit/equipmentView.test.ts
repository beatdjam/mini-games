import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { equipmentItem } from '../../src/data/equipment.ts';
import { HOME_GUIDE_RULES, equipItem, unequipItem } from '../../src/logic/arena.ts';
import { createGuildDive, withdrawGuildDive } from '../../src/logic/guildDive.ts';
import { departureModel } from '../../src/ui/screens/departure.ts';
import { rosterCardFlags, rosterDetailModel } from '../../src/ui/screens/roster.ts';
import { shopModel } from '../../src/ui/screens/shop.ts';
import { freshGuild, hordeConqueredGuild } from '../fixtures.ts';

test('the shop lists the stock with its buy reasons and the warehouse with half-price sales', () => {
  const arena = freshGuild();
  arena.money = 25;
  arena.warehouse = ['ironSword', 'woodenCharm'];
  const model = shopModel(arena);
  const sword = model.stock.find(item => item.id === 'ironSword')!;
  expect(sword.name).toBe(t('equipment.name.ironSword'));
  expect(sword.slotName).toBe(t('equipment.slot.weapon'));
  expect(sword.classes).toBe(t('class.swordsman'));
  expect(sword.bonus).toBe(t('equipment.bonusPart', { stat: t('guild.stat.atk'), value: '+7' }));
  expect(sword.price).toBe(equipmentItem('ironSword')!.price);
  expect(sword.buyable).toBe(false);
  expect(sword.reason).toBe(t('reason.moneyShort', { n: 5 }));
  const armor = model.stock.find(item => item.id === 'leatherArmor')!;
  expect(armor.classes).toBe(t('equipment.allClasses'));
  const charm = model.stock.find(item => item.id === 'woodenCharm')!;
  expect(charm.buyable).toBe(true);
  expect(charm.reason).toBeNull();
  expect(model.warehouse.map(item => [item.id, item.sellPrice])).toEqual([
    ['ironSword', 15],
    ['woodenCharm', 10],
  ]);
});

test('the detail offers only the warehouse items of the slot that the class can use, and shows the stat difference', () => {
  const arena = freshGuild();
  arena.warehouse = ['ironSword', 'huntingBow', 'leatherArmor'];
  expect(equipItem(arena, 'swordsman-1', 'ironSword')).toBe(true);
  const detail = rosterDetailModel(arena, 'swordsman-1', null, 0)!;
  const weapon = detail.equipment!.find(slot => slot.slot === 'weapon')!;
  expect(weapon.itemName).toBe(t('equipment.name.ironSword'));
  expect(weapon.choices.map(choice => choice.id)).toEqual([]);
  const armor = detail.equipment!.find(slot => slot.slot === 'armor')!;
  expect(armor.choices.map(choice => choice.id)).toEqual(['leatherArmor']);
  const accessory = detail.equipment!.find(slot => slot.slot === 'accessory')!;
  expect(accessory.choices).toEqual([]);
  const attack = detail.stats.find(stat => stat.key === 'atk')!;
  expect(attack.before).not.toBeNull();
  expect(attack.value).toBeGreaterThan(attack.before!);
  const mp = detail.stats.find(stat => stat.key === 'spirit')!;
  expect(mp.before).toBeNull();

  const scout = rosterDetailModel(arena, arena.scouts[0]!.id, null, 0)!;
  expect(scout.equipment).toBeNull();
});

test('the party chips carry the slots the member has equipped', () => {
  const arena = freshGuild();
  arena.warehouse = ['ironSword', 'leatherArmor'];
  expect(equipItem(arena, 'swordsman-1', 'ironSword')).toBe(true);
  expect(equipItem(arena, 'swordsman-1', 'leatherArmor')).toBe(true);
  const model = departureModel(arena, ['swordsman-1'], t('guild.arenaParty'), {
    arena: true,
    currentPartyId: null,
  });
  expect(model.members.find(member => member.id === 'swordsman-1')?.equipment).toEqual(['weapon', 'armor']);
  expect(model.members.find(member => member.id === 'archer-1')?.equipment).toEqual([]);
});

test('the shop and the detail show the effect sentence for an item that carries one', () => {
  const arena = freshGuild();
  arena.warehouse = ['galeBow', 'ironSword'];
  const shop = shopModel(arena);
  expect(shop.stock.find(item => item.id === 'ironSword')?.effect).toBeNull();
  const carried = shop.warehouse.find(item => item.id === 'galeBow')!;
  expect(carried.effect).toBe(t('equipment.effect.flyingAim'));
  expect(equipItem(arena, 'archer-1', 'galeBow')).toBe(true);
  const detail = rosterDetailModel(arena, 'archer-1', null, 0)!;
  const weapon = detail.equipment!.find(slot => slot.slot === 'weapon')!;
  expect(weapon.effect).toBe(t('equipment.effect.flyingAim'));
  expect(detail.equipment!.find(slot => slot.slot === 'armor')!.effect).toBeNull();
});

test('the shop lists the members who can take each item and the money reason for a missing copy', () => {
  const arena = freshGuild();
  arena.money = 25;
  arena.warehouse = ['ironSword'];
  const model = shopModel(arena);
  const sword = model.stock.find(item => item.id === 'ironSword')!;
  expect(sword.equipMembers.map(member => member.id)).toEqual(['swordsman-1', 'swordsman-2']);
  expect(sword.equipMembers.map(member => member.name)).toEqual([t('member.swordsman-1'), t('member.swordsman-2')]);
  expect(sword.equipReason).toBeNull();
  const armor = model.stock.find(item => item.id === 'leatherArmor')!;
  expect(armor.equipMembers.map(member => member.id)).toEqual(['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1']);
  expect(armor.equipReason).toBe(t('reason.moneyShort', { n: 7 }));
  const bow = model.stock.find(item => item.id === 'huntingBow')!;
  expect(bow.equipMembers.map(member => member.id)).toEqual(['archer-1']);
  expect(bow.equipReason).toBe(t('reason.moneyShort', { n: 3 }));
  expect(model.warehouse[0]!.equipMembers.map(member => member.id)).toEqual(['swordsman-1', 'swordsman-2']);

  const away = hordeConqueredGuild();
  away.money = 100;
  away.warehouse = [];
  expect(
    createGuildDive(away, {
      dungeon: 'forest',
      seed: 0,
      members: ['swordsman-2', 'archer-1'],
      retreat: [{ when: { kind: 'never' } }],
    }),
  ).not.toBeNull();
  expect(
    shopModel(away)
      .stock.find(item => item.id === 'ironSword')!
      .equipMembers.map(member => member.id),
  ).toEqual(['swordsman-1']);
  expect(
    shopModel(away)
      .stock.find(item => item.id === 'huntingBow')!
      .equipMembers.map(member => member.id),
  ).toEqual(['archer-2']);
});

test('a member out on a dive keeps its equipment until it comes home, and the detail says why', () => {
  const arena = hordeConqueredGuild();
  const id = 'swordsman-1';
  arena.warehouse = ['ironSword', 'leatherArmor'];
  expect(equipItem(arena, id, 'ironSword')).toBe(true);
  expect(rosterDetailModel(arena, id, null, 0)!.equipmentReason).toBeNull();
  const dive = createGuildDive(arena, { dungeon: 'forest', seed: 0, members: [id], retreat: [] })!;

  expect(equipItem(arena, id, 'leatherArmor')).toBe(false);
  expect(unequipItem(arena, id, 'weapon')).toBe(false);
  expect(arena.warehouse).toEqual(['leatherArmor']);
  expect(rosterDetailModel(arena, id, null, 0)!.equipmentReason).toBe(t('reason.equipDiving'));
  expect(rosterCardFlags(arena, id).canEquip).toBe(false);
  expect(rosterCardFlags(arena, 'swordsman-2').canEquip).toBe(true);

  withdrawGuildDive(arena, dive);
  expect(equipItem(arena, id, 'leatherArmor')).toBe(true);
});

test('the next step does not send the player to equip a member out on a dive', () => {
  const arena = hordeConqueredGuild();
  arena.roster = ['swordsman-1', 'archer-1'];
  arena.warehouse = ['ironSword'];
  const equips = () => HOME_GUIDE_RULES.find(rule => rule.kind === 'equip')!.build(arena);
  expect(equips()).not.toBeNull();
  createGuildDive(arena, { dungeon: 'forest', seed: 0, members: ['swordsman-1'], retreat: [] });
  expect(equips()).toBeNull();
});
