// The guild's equipment: the shop's stock at the guild's level cap, buying and selling from the warehouse, and each
// member's equipped items with the bonus they add. It reads the tables and never draws.
import {
  EQUIPMENT_ITEMS,
  EQUIPMENT_SLOTS,
  clampEquipmentBonus,
  equipmentItem,
  itemUsableBy,
  type EquipmentBonus,
  type EquipmentEffects,
  type EquipmentItem,
  type EquipmentSlot,
} from '../../data/equipment.ts';
import { guildLevelCap } from '../growth.ts';
import { divingMemberIds, memberDef, type GuildProgress } from './progress.ts';

// The items the shop offers at a guild level cap: an item joins when its `shopCap` is reached.
export function shopStockAtCap(levelCap: number): EquipmentItem[] {
  return EQUIPMENT_ITEMS.filter(item => item.shopCap <= levelCap);
}

// The items the shop offers the guild now, at its level cap.
export function shopStock(progress: GuildProgress): EquipmentItem[] {
  return shopStockAtCap(guildLevelCap(progress.conquered.length));
}

// The slots a member has an item equipped in, in the table's slot order.
export function equippedSlots(progress: GuildProgress, memberId: string): EquipmentSlot[] {
  const loadout = progress.equipment[memberId];
  if (!loadout) return [];
  return EQUIPMENT_SLOTS.filter(slot => loadout[slot] !== undefined);
}

// The percentage bonus a member's equipped items add to its stats, summed per stat and held to the cap.
export function memberEquipmentBonus(progress: GuildProgress, memberId: string): EquipmentBonus {
  const loadout = progress.equipment[memberId];
  const sum: EquipmentBonus = { hp: 0, atk: 0, def: 0, speed: 0 };
  if (!loadout) return sum;
  for (const slot of EQUIPMENT_SLOTS) {
    const id = loadout[slot];
    if (!id) continue;
    const item = equipmentItem(id);
    if (!item) continue;
    sum.hp += item.bonus.hp ?? 0;
    sum.atk += item.bonus.atk ?? 0;
    sum.def += item.bonus.def ?? 0;
    sum.speed += item.bonus.speed ?? 0;
  }
  return clampEquipmentBonus(sum);
}

// The tactic effect multipliers a member's equipped items add, multiplied per kind. Only the equipped items count.
export function memberEquipmentEffects(progress: GuildProgress, memberId: string): EquipmentEffects {
  const loadout = progress.equipment[memberId];
  const effects: EquipmentEffects = {};
  if (!loadout) return effects;
  for (const slot of EQUIPMENT_SLOTS) {
    const id = loadout[slot];
    if (!id) continue;
    const effect = equipmentItem(id)?.effect;
    if (!effect) continue;
    effects[effect.kind] = (effects[effect.kind] ?? 1) * effect.mul;
  }
  return effects;
}

// Buy an item from the shop into the warehouse. An item not yet in stock or a guild that cannot pay is refused.
export function buyItem(progress: GuildProgress, itemId: string): boolean {
  const item = equipmentItem(itemId);
  if (!item) return false;
  if (item.shopCap > guildLevelCap(progress.conquered.length)) return false;
  if (progress.money < item.price) return false;
  progress.money -= item.price;
  progress.warehouse.push(itemId);
  return true;
}

// Sell one item from the warehouse for half its price. An item not in the warehouse is refused; an equipped item must
// be taken off first.
export function sellItem(progress: GuildProgress, itemId: string): boolean {
  const item = equipmentItem(itemId);
  if (!item) return false;
  const at = progress.warehouse.indexOf(itemId);
  if (at < 0) return false;
  progress.warehouse.splice(at, 1);
  progress.money += item.price / 2;
  return true;
}

// Equip an item from the warehouse on a member. Only an item the warehouse holds, that the member's class may use,
// and whose slot is the item's own is taken; an item already in that slot goes back to the warehouse. A member out on a
// dive keeps what it set out with, as it keeps its rules.
export function equipItem(progress: GuildProgress, memberId: string, itemId: string): boolean {
  const item = equipmentItem(itemId);
  const member = memberDef(progress, memberId);
  if (!item || !member || !progress.roster.includes(memberId)) return false;
  if (!itemUsableBy(item, member.classKind) || divingMemberIds(progress).includes(memberId)) return false;
  const at = progress.warehouse.indexOf(itemId);
  if (at < 0) return false;
  const loadout = progress.equipment[memberId] ?? {};
  if (loadout[item.slot] === itemId) return false;
  progress.warehouse.splice(at, 1);
  const previous = loadout[item.slot];
  if (previous) progress.warehouse.push(previous);
  loadout[item.slot] = itemId;
  progress.equipment[memberId] = loadout;
  return true;
}

// Take the item in a slot off a member and put it back in the warehouse. A member out on a dive keeps it.
export function unequipItem(progress: GuildProgress, memberId: string, slot: EquipmentSlot): boolean {
  const loadout = progress.equipment[memberId];
  if (!loadout || divingMemberIds(progress).includes(memberId)) return false;
  const itemId = loadout[slot];
  if (!itemId) return false;
  delete loadout[slot];
  if (Object.keys(loadout).length === 0) delete progress.equipment[memberId];
  progress.warehouse.push(itemId);
  return true;
}
