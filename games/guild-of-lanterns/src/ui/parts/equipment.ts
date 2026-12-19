// The equipment's shared pieces on the screens: its slot names, a bonus line, the class list an item fits and the
// small mark each slot wears: the item's picture when the table names one, or the slot's symbol drawn by CSS.
import { t } from '@engine/core/index.ts';
import { equipmentItem, type EquipmentBonus, type EquipmentItem, type EquipmentSlot } from '../../data/equipment.ts';
import { faceImage } from './faces.ts';

const BONUS_KEYS: readonly (keyof EquipmentBonus)[] = ['hp', 'atk', 'def', 'speed'];

const pictures = import.meta.glob('../../../assets/items/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const pictureUrls: Record<string, string> = {};
for (const [path, url] of Object.entries(pictures)) {
  const file =
    path
      .split('/')
      .pop()
      ?.replace(/\.png$/, '') ?? '';
  pictureUrls[file] = url;
}

// The address of an item's picture, or null when the item has no picture yet.
export function equipmentPictureUrl(itemId: string | null | undefined): string | null {
  if (!itemId) return null;
  const picture = equipmentItem(itemId)?.picture;
  return (picture && pictureUrls[picture]) || null;
}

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

// One slot's small mark: the item's picture when it has one, else a sword, a shield or a ring drawn by CSS.
export function equipmentMark(slot: EquipmentSlot, itemId: string | null = null): HTMLElement {
  const label = equipmentSlotName(slot);
  const url = equipmentPictureUrl(itemId);
  if (url) {
    const image = faceImage({
      src: url,
      className: `equip-mark equip-mark-${slot} equip-mark-art`,
      alt: label,
      title: label,
    });
    image.dataset.equipSlot = slot;
    return image;
  }
  const mark = document.createElement('span');
  mark.className = `equip-mark equip-mark-${slot}`;
  mark.dataset.equipSlot = slot;
  mark.title = label;
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', label);
  return mark;
}

export interface EquipmentMarkEntry {
  slot: EquipmentSlot;
  itemId: string | null;
}

// The marks for the items a member wears, in slot order. An empty set leaves no node.
export function equipmentMarks(items: readonly EquipmentMarkEntry[]): HTMLElement | null {
  if (items.length === 0) return null;
  const box = document.createElement('span');
  box.className = 'equip-marks';
  for (const item of items) box.append(equipmentMark(item.slot, item.itemId));
  return box;
}
