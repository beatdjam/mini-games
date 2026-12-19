import { expect, test } from 'vitest';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { EQUIPMENT_ITEMS, EQUIPMENT_TUNE, equipmentItem, type EquipmentItem } from '../../src/data/equipment.ts';
import { buyItem, equipItem, memberEquipmentBonus, sellItem, shopStock, unequipItem } from '../../src/logic/arena.ts';
import { startArenaBattle } from '../../src/logic/arena.ts';
import { createGuildDive, guildDiveMaxes, startGuildDiveBattle } from '../../src/logic/guildDive.ts';
import { memberStats } from '../../src/logic/memberStats.ts';
import { guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import saveV19Raw from '../fixtures/save-v19.json?raw';
import { allLeaguesConqueredGuild, freshGuild, hordeConqueredGuild, noviceConqueredGuild } from '../fixtures.ts';

const NEVER = [{ when: { kind: 'never' } }] as const;

function richFreshGuild(money = 10000) {
  const progress = freshGuild();
  progress.money = money;
  return progress;
}

function richHordeGuild(money = 10000) {
  const progress = hordeConqueredGuild();
  progress.money = money;
  return progress;
}

function richAllGuild(money = 10000) {
  const progress = allLeaguesConqueredGuild();
  progress.money = money;
  return progress;
}

function item(id: string): EquipmentItem {
  const found = equipmentItem(id);
  if (!found) throw new Error(`missing equipment ${id}`);
  return found;
}

test('the shop stock grows with the guild level cap', () => {
  const fresh = richFreshGuild();
  const horde = richHordeGuild();
  const all = richAllGuild();

  expect(shopStock(fresh).length).toBeGreaterThan(0);
  expect(shopStock(fresh).every(entry => entry.shopCap <= 5)).toBe(true);
  expect(shopStock(fresh).map(entry => entry.id)).not.toContain('steelSword');
  expect(shopStock(horde).length).toBeGreaterThan(shopStock(fresh).length);
  expect(shopStock(horde).map(entry => entry.id)).toContain('steelSword');
  expect(shopStock(horde).map(entry => entry.id)).not.toContain('knightBlade');
  expect(shopStock(all)).toHaveLength(EQUIPMENT_ITEMS.length);
  expect(shopStock(all).map(entry => entry.id)).toContain('knightBlade');
  expect(EQUIPMENT_ITEMS).toHaveLength(21);
});

test('buying pays the price into the warehouse and selling returns half', () => {
  const progress = richFreshGuild(100);
  const sword = item('ironSword');
  expect(buyItem(progress, sword.id)).toBe(true);
  expect(progress.money).toBe(100 - sword.price);
  expect(progress.warehouse).toEqual([sword.id]);

  expect(buyItem(progress, 'not-an-item')).toBe(false);
  expect(buyItem(progress, 'ironSword')).toBe(true);
  expect(progress.warehouse).toEqual([sword.id, sword.id]);

  expect(sellItem(progress, sword.id)).toBe(true);
  expect(progress.money).toBe(100 - sword.price * 2 + sword.price / 2);
  expect(progress.warehouse).toEqual([sword.id]);
  expect(sellItem(progress, 'leatherArmor')).toBe(false);
  expect(sellItem(progress, 'not-an-item')).toBe(false);
});

test('a guild that cannot pay or has not unlocked the item cannot buy it', () => {
  const poor = richFreshGuild(item('ironSword').price - 1);
  expect(buyItem(poor, 'ironSword')).toBe(false);
  expect(poor.money).toBe(item('ironSword').price - 1);
  expect(poor.warehouse).toEqual([]);

  const early = richFreshGuild(10000);
  expect(buyItem(early, 'steelSword')).toBe(false);
  expect(early.money).toBe(10000);
  expect(early.warehouse).toEqual([]);

  const mid = richHordeGuild(10000);
  expect(buyItem(mid, 'steelSword')).toBe(true);
  expect(mid.money).toBe(10000 - item('steelSword').price);
});

test('equipping takes an item from the warehouse, and unequipping returns it', () => {
  const progress = richFreshGuild();
  expect(equipItem(progress, 'swordsman-1', 'ironSword')).toBe(false);
  expect(buyItem(progress, 'ironSword')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'ironSword')).toBe(true);
  expect(progress.warehouse).toEqual([]);
  expect(progress.equipment['swordsman-1']).toEqual({ weapon: 'ironSword' });

  expect(equipItem(progress, 'swordsman-1', 'ironSword')).toBe(false);
  expect(unequipItem(progress, 'swordsman-1', 'weapon')).toBe(true);
  expect(progress.warehouse).toEqual(['ironSword']);
  expect(progress.equipment['swordsman-1']).toBeUndefined();
  expect(unequipItem(progress, 'swordsman-1', 'weapon')).toBe(false);
});

test('an equipped slot swaps back to the warehouse, and only the item slot fits', () => {
  const progress = richHordeGuild();
  expect(buyItem(progress, 'ironSword')).toBe(true);
  expect(buyItem(progress, 'steelSword')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'ironSword')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'steelSword')).toBe(true);
  expect(progress.warehouse).toEqual(['ironSword']);
  expect(progress.equipment['swordsman-1']).toEqual({ weapon: 'steelSword' });
});

test('a weapon only fits its classes, and one item is equipped by only one member', () => {
  const progress = richFreshGuild();
  expect(buyItem(progress, 'ironSword')).toBe(true);
  expect(buyItem(progress, 'huntingBow')).toBe(true);

  expect(equipItem(progress, 'archer-1', 'ironSword')).toBe(false);
  expect(equipItem(progress, 'archer-1', 'huntingBow')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'ironSword')).toBe(true);
  // One copy is already on swordsman-1, so it cannot be equipped on a second member.
  expect(equipItem(progress, 'swordsman-2', 'ironSword')).toBe(false);
  expect(progress.equipment['swordsman-2']).toBeUndefined();

  expect(buyItem(progress, 'ironSword')).toBe(true);
  expect(equipItem(progress, 'swordsman-2', 'ironSword')).toBe(true);
  expect(progress.equipment['swordsman-1']).toEqual({ weapon: 'ironSword' });
  expect(progress.equipment['swordsman-2']).toEqual({ weapon: 'ironSword' });
  expect(progress.warehouse).toEqual([]);
});

test('an equipped item cannot be sold until it is taken off', () => {
  const progress = richFreshGuild();
  const start = progress.money;
  expect(buyItem(progress, 'leatherArmor')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'leatherArmor')).toBe(true);
  expect(sellItem(progress, 'leatherArmor')).toBe(false);
  expect(progress.money).toBe(start - item('leatherArmor').price);

  expect(unequipItem(progress, 'swordsman-1', 'armor')).toBe(true);
  expect(sellItem(progress, 'leatherArmor')).toBe(true);
  expect(progress.money).toBe(start - item('leatherArmor').price + item('leatherArmor').price / 2);
});

test('equipment adds its percentages to HP, attack, defence and speed, and stops at the cap', () => {
  const progress = richAllGuild();
  expect(buyItem(progress, 'knightBlade')).toBe(true);
  expect(buyItem(progress, 'heroMedallion')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'knightBlade')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'heroMedallion')).toBe(true);

  const bonus = memberEquipmentBonus(progress, 'swordsman-1');
  // 18 + 14 = 32 is held to the +30% cap; the item's other stats keep their values.
  expect(bonus.atk).toBe(EQUIPMENT_TUNE.arenaCapPct);
  expect(bonus.def).toBe(item('knightBlade').bonus.def);
  expect(bonus.hp).toBe(item('heroMedallion').bonus.hp);
  expect(bonus.speed).toBe(item('heroMedallion').bonus.speed);

  const base = memberStats('swordsman', 5, 1);
  const equipped = memberStats('swordsman', 5, 1, undefined, 'normal', bonus);
  expect(equipped.atk).toBeCloseTo(base.atk * (1 + EQUIPMENT_TUNE.arenaCapPct / 100));
  expect(equipped.def).toBeCloseTo(base.def * (1 + (item('knightBlade').bonus.def ?? 0) / 100));
  expect(equipped.speed).toBeCloseTo(base.speed * (1 + (item('heroMedallion').bonus.speed ?? 0) / 100));
  expect(equipped.maxHp).toBeGreaterThan(base.maxHp);
  expect(equipped.maxMp).toBe(base.maxMp);
  expect(equipped.maxSpirit).toBe(base.maxSpirit);

  // A larger bonus handed straight to the calculation is still held to the same cap.
  const direct = memberStats('swordsman', 5, 1, undefined, 'normal', { atk: 80, hp: 80, def: 80, speed: 80 });
  const capped = memberStats('swordsman', 5, 1, undefined, 'normal', { atk: 30, hp: 30, def: 30, speed: 30 });
  expect(direct).toEqual(capped);
});

test('equipment raises an arena ally and a dive ally by the same bonus', () => {
  const arenaPlain = freshGuild();
  const arenaEquipped = richFreshGuild();
  for (const id of ['ironSword', 'leatherArmor', 'woodenCharm']) {
    expect(buyItem(arenaEquipped, id)).toBe(true);
    expect(equipItem(arenaEquipped, 'swordsman-1', id)).toBe(true);
  }
  const before = startArenaBattle(arenaPlain, 0, 1).allies[0]!;
  const after = startArenaBattle(arenaEquipped, 0, 1).allies[0]!;
  expect(after.atk).toBeGreaterThan(before.atk);
  expect(after.maxHp).toBeGreaterThan(before.maxHp);
  expect(after.def).toBeGreaterThan(before.def);
  expect(after.speed).toBeGreaterThan(before.speed);

  const divePlain = noviceConqueredGuild();
  const diveEquipped = noviceConqueredGuild();
  diveEquipped.money = 10000;
  for (const id of ['ironSword', 'leatherArmor', 'woodenCharm']) {
    expect(buyItem(diveEquipped, id)).toBe(true);
    expect(equipItem(diveEquipped, 'swordsman-1', id)).toBe(true);
  }
  const options = { dungeon: 'forest' as const, seed: 1, members: ['swordsman-1'], retreat: NEVER };
  const plainDive = createGuildDive(divePlain, options)!;
  const equippedDive = createGuildDive(diveEquipped, options)!;
  const plainAlly = startGuildDiveBattle(divePlain, plainDive).allies[0]!;
  const equippedAlly = startGuildDiveBattle(diveEquipped, equippedDive).allies[0]!;
  expect(equippedAlly.atk).toBeGreaterThan(plainAlly.atk);
  expect(equippedAlly.maxHp).toBeGreaterThan(plainAlly.maxHp);
  expect(equippedAlly.def).toBeGreaterThan(plainAlly.def);
  expect(equippedAlly.speed).toBeGreaterThan(plainAlly.speed);
  // The HP a dive carries matches the battle's own full HP.
  expect(guildDiveMaxes(diveEquipped, equippedDive)[0]!.hp).toBe(equippedAlly.maxHp);
  expect(equippedDive.members[0]!.hp).toBe(equippedAlly.maxHp);
});

test('the current save keeps the warehouse and equipment, and a version 27 save reads them empty', () => {
  const progress = richAllGuild();
  expect(buyItem(progress, 'knightBlade')).toBe(true);
  expect(buyItem(progress, 'plateArmor')).toBe(true);
  expect(buyItem(progress, 'woodenCharm')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'knightBlade')).toBe(true);
  expect(equipItem(progress, 'swordsman-1', 'plateArmor')).toBe(true);

  const saved = JSON.parse(JSON.stringify(guildSaveShape(progress))) as RawGuildSave;
  const loaded = readGuildSave(saved, saved);
  expect(loaded.warehouse).toEqual(['woodenCharm']);
  expect(loaded.equipment).toEqual({ 'swordsman-1': { weapon: 'knightBlade', armor: 'plateArmor' } });

  const old = JSON.parse(JSON.stringify(saved)) as Record<string, unknown>;
  old.v = 27;
  delete old.warehouse;
  delete old.equipment;
  const migrated = readGuildSave(old as RawGuildSave, old as RawGuildSave);
  expect(migrated.warehouse).toEqual([]);
  expect(migrated.equipment).toEqual({});

  const v19 = JSON.parse(saveV19Raw) as RawGuildSave;
  const fromV19 = readGuildSave(v19, v19);
  expect(fromV19.warehouse).toEqual([]);
  expect(fromV19.equipment).toEqual({});
});

test('a dive floor carries the money set for equipment prices', () => {
  expect(DIVE_TUNE.moneyPerFloor).toBe(10);
});
