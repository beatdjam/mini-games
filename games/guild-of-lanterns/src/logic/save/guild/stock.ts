// Reads what the guild owns: the money, the warehouse, each member's equipment, and the shop items and candidates it
// has seen.
import { EQUIPMENT_SLOTS, equipmentItem, itemUsableBy, type EquipmentLoadout } from '../../../data/equipment.ts';
import { START_TUNE } from '../../../data/guild.ts';
import type { GuildMember } from '../../../data/roster.ts';
import { isString, readNumber, unique } from './values.ts';

// The guild's money: a loan may leave it below zero, and the save keeps the debt. A missing or broken value starts at
// the new guild's money.
export function readMoney(value: unknown): number {
  const number = readNumber(value);
  return number === null ? START_TUNE.money : Math.trunc(number);
}

// The item ids the guild has seen, kept to the ones still at the shop or desk, once each.
export function readSeenIds(raw: unknown, allowed: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const allowedIds = new Set(allowed);
  return raw
    .filter(isString)
    .filter(id => allowedIds.has(id))
    .filter(unique);
}

// The equipment items in the guild's warehouse, one entry per copy. An item the game no longer knows is dropped.
export function readWarehouse(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isString).filter(id => equipmentItem(id) !== undefined);
}

// Each roster member's equipped items, by slot. An item the game no longer knows, a slot the item does not fill, or a
// weapon the member's class may not use is dropped.
export function readEquipment(
  raw: unknown,
  roster: readonly string[],
  members: Readonly<Record<string, GuildMember>>,
): Record<string, EquipmentLoadout> {
  const equipment: Record<string, EquipmentLoadout> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return equipment;
  const saved = raw as Record<string, unknown>;
  for (const id of roster) {
    const member = members[id];
    const value = saved[id];
    if (!member || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    const loadout: EquipmentLoadout = {};
    for (const slot of EQUIPMENT_SLOTS) {
      const itemId = (value as Record<string, unknown>)[slot];
      if (!isString(itemId)) continue;
      const item = equipmentItem(itemId);
      if (!item || item.slot !== slot || !itemUsableBy(item, member.classKind)) continue;
      loadout[slot] = itemId;
    }
    if (Object.keys(loadout).length > 0) equipment[id] = loadout;
  }
  return equipment;
}
