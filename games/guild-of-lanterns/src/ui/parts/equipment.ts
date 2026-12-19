// The equipment's shared pieces on the screens: its slot names, a bonus line, the class list an item fits and the
// small symbol each slot wears. The symbols are CSS pixel shapes for now; pictures come later.
import { t } from '@engine/core/index.ts';
import type { EquipmentBonus, EquipmentItem, EquipmentSlot } from '../../data/equipment.ts';

const BONUS_KEYS: readonly (keyof EquipmentBonus)[] = ['hp', 'atk', 'def', 'speed'];

// The name of a slot: weapon, armour or accessory.
export function equipmentSlotName(slot: EquipmentSlot): string {
  return t(`equipment.slot.${slot}`);
}

// The classes an item fits: its own list for a weapon, every class for armour and accessories.
export function equipmentClassesText(item: EquipmentItem): string {
  if (!item.classes) return t('equipment.allClasses');
  return item.classes.map(classKind => t(`class.${classKind}`)).join(t('list.sep'));
}

// The item's stat bonus as a short line, such as "攻撃 +7%・防御 -2%".
export function equipmentBonusText(item: EquipmentItem): string {
  const parts: string[] = [];
  for (const key of BONUS_KEYS) {
    const value = item.bonus[key];
    if (value === undefined) continue;
    const signed = value > 0 ? `+${value}` : String(value);
    parts.push(t('equipment.bonusPart', { stat: t(`guild.stat.${key}`), value: signed }));
  }
  return parts.join(t('equipment.bonusSep'));
}

// The item's tactic effect as one short sentence, or null when it has none.
export function equipmentEffectText(item: EquipmentItem): string | null {
  const effect = item.effect;
  return effect ? t(`equipment.effect.${effect.kind}`) : null;
}

// One slot's small mark: a sword, a shield or a ring drawn by CSS.
export function equipmentMark(slot: EquipmentSlot): HTMLElement {
  const mark = document.createElement('span');
  mark.className = `equip-mark equip-mark-${slot}`;
  mark.dataset.equipSlot = slot;
  const label = equipmentSlotName(slot);
  mark.title = label;
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', label);
  return mark;
}

// The marks for the slots a member has filled, in slot order. An empty set leaves no node.
export function equipmentMarks(slots: readonly EquipmentSlot[]): HTMLElement | null {
  if (slots.length === 0) return null;
  const box = document.createElement('span');
  box.className = 'equip-marks';
  for (const slot of slots) box.append(equipmentMark(slot));
  return box;
}
