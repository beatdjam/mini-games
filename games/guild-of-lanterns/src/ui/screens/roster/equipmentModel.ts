// The equipment a member can wear: the warehouse items that fit each slot, and what the detail panel's slots show.
import { t } from '@engine/core/index.ts';
import {
  EQUIPMENT_SLOTS,
  equipmentItem,
  itemUsableBy,
  type EquipmentItem,
  type EquipmentSlot,
} from '../../../data/equipment.ts';
import type { GuildMember } from '../../../data/roster.ts';
import type { GuildProgress } from '../../../logic/arena.ts';
import { equipmentBonusText, equipmentEffectText, equipmentSlotName } from '../../parts/equipment.ts';

export interface RosterEquipmentChoiceModel {
  id: string;
  name: string;
  bonus: string;
}

export interface RosterEquipmentSlotModel {
  slot: EquipmentSlot;
  label: string;
  itemId: string | null;
  itemName: string | null;
  bonus: string | null;
  effect: string | null;
  canUnequip: boolean;
  choices: RosterEquipmentChoiceModel[];
}

// The warehouse items that fit one of the member's slots and its class, in warehouse order. The detail's slot list
// and the card's equip mark both read this.
export function warehouseItemsFor(arena: GuildProgress, member: GuildMember, slot: EquipmentSlot): EquipmentItem[] {
  return [...new Set(arena.warehouse)].flatMap(id => {
    const item = equipmentItem(id);
    return item && item.slot === slot && itemUsableBy(item, member.classKind) ? [item] : [];
  });
}

// A member's three equipment slots: what each holds and the warehouse items that fit it.
export function memberEquipmentSlots(arena: GuildProgress, member: GuildMember): RosterEquipmentSlotModel[] {
  const loadout = arena.equipment[member.id];
  return EQUIPMENT_SLOTS.map(slot => {
    const equippedId = loadout?.[slot] ?? null;
    const equipped = equippedId ? equipmentItem(equippedId) : undefined;
    const choices = warehouseItemsFor(arena, member, slot).map(item => ({
      id: item.id,
      name: t(item.name),
      bonus: equipmentBonusText(item),
    }));
    return {
      slot,
      label: equipmentSlotName(slot),
      itemId: equipped?.id ?? null,
      itemName: equipped ? t(equipped.name) : null,
      bonus: equipped ? equipmentBonusText(equipped) : null,
      effect: equipped ? equipmentEffectText(equipped) : null,
      canUnequip: equipped !== undefined,
      choices,
    };
  });
}
