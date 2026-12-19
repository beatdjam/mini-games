// The equipment: the three slots, the items a guild may buy and equip, the cap on their stat bonus and the tactic
// effects some items carry. An item adds a percentage to a member's HP, attack, defence or speed; a weapon is limited
// to some classes, while armour and accessories fit everyone. An item joins the shop once the guild's level cap
// reaches its `shopCap`. Everything here is provisional (仮).
import type { ClassKind } from './types.ts';

export type EquipmentSlot = 'weapon' | 'armor' | 'accessory';

export const EQUIPMENT_SLOTS: readonly EquipmentSlot[] = ['weapon', 'armor', 'accessory'];

export interface EquipmentBonus {
  hp: number; // % added to the member's max HP
  atk: number; // % added to the member's attack
  def: number; // % added to the member's defence
  speed: number; // % added to the member's speed
}

// What one member has equipped in each slot, by item id. A missing slot is empty.
export type EquipmentLoadout = Partial<Record<EquipmentSlot, string>>;

// The four tactic effects an item can carry. `mul` is the strength of the effect; each battle applies it to its own
// value: `flyingAim` to the archer's bonus on a flying enemy, `fastCast` to a mage's or cleric's gauge speed,
// `longTaunt` to the taunt's seconds, and `strongGuard` divides the damage taken while guarding. Missing kinds do
// nothing.
export type EquipmentEffectKind = 'flyingAim' | 'fastCast' | 'longTaunt' | 'strongGuard';

export interface EquipmentEffect {
  kind: EquipmentEffectKind;
  mul: number;
}

export type EquipmentEffects = Partial<Record<EquipmentEffectKind, number>>;

export function equipmentEffectMul(effects: EquipmentEffects | undefined, kind: EquipmentEffectKind): number {
  return effects?.[kind] ?? 1;
}

export interface EquipmentItem {
  id: string;
  name: string; // the i18n key of the item's name
  picture?: string; // the picture's id: the art file is assets/items/<picture>.png; missing keeps the slot's mark
  slot: EquipmentSlot;
  classes?: readonly ClassKind[]; // weapons only: the classes that may equip it; missing fits every class
  bonus: Partial<EquipmentBonus>; // percentage points; missing stats add nothing
  effect?: EquipmentEffect; // tactic effect; effect items keep their stat bonus small
  price: number; // money the shop asks
  shopCap: number; // the guild's level cap at which the item joins the shop
}

// The highest percentage the equipped items may add to one stat, in the arena and on a dive alike. Everything here is
// provisional (仮).
export const EQUIPMENT_TUNE = {
  arenaCapPct: 30, // %; the most the equipped items add to one stat
} as const;

// The items in the shop's order: early, mid and late items of each slot. Everything here is provisional (仮).
export const EQUIPMENT_ITEMS: readonly EquipmentItem[] = [
  {
    id: 'ironSword',
    picture: 'ironSword',
    name: 'equipment.name.ironSword',
    slot: 'weapon',
    classes: ['swordsman'],
    bonus: { atk: 7 },
    price: 30,
    shopCap: 5,
  },
  {
    id: 'huntingBow',
    picture: 'huntingBow',
    name: 'equipment.name.huntingBow',
    slot: 'weapon',
    classes: ['archer'],
    bonus: { atk: 5, speed: 3 },
    price: 28,
    shopCap: 5,
  },
  {
    id: 'apprenticeStaff',
    picture: 'apprenticeStaff',
    name: 'equipment.name.apprenticeStaff',
    slot: 'weapon',
    classes: ['mage'],
    bonus: { atk: 8, def: -2 },
    price: 30,
    shopCap: 5,
  },
  {
    id: 'leatherArmor',
    picture: 'leatherArmor',
    name: 'equipment.name.leatherArmor',
    slot: 'armor',
    bonus: { hp: 5, def: 3 },
    price: 32,
    shopCap: 5,
  },
  {
    id: 'clothRobe',
    picture: 'clothRobe',
    name: 'equipment.name.clothRobe',
    slot: 'armor',
    bonus: { hp: 4, speed: 3 },
    price: 24,
    shopCap: 5,
  },
  {
    id: 'woodenCharm',
    picture: 'woodenCharm',
    name: 'equipment.name.woodenCharm',
    slot: 'accessory',
    bonus: { hp: 4, speed: 2 },
    price: 20,
    shopCap: 5,
  },
  {
    id: 'fighterBand',
    picture: 'fighterBand',
    name: 'equipment.name.fighterBand',
    slot: 'accessory',
    bonus: { atk: 5, def: -2 },
    price: 36,
    shopCap: 5,
  },
  {
    id: 'steelSword',
    picture: 'steelSword',
    name: 'equipment.name.steelSword',
    slot: 'weapon',
    classes: ['swordsman'],
    bonus: { atk: 10, def: 2, speed: -2 },
    price: 90,
    shopCap: 15,
  },
  {
    id: 'yewBow',
    picture: 'yewBow',
    name: 'equipment.name.yewBow',
    slot: 'weapon',
    classes: ['archer'],
    bonus: { atk: 9, speed: 5 },
    price: 80,
    shopCap: 15,
  },
  {
    id: 'prayerStaff',
    picture: 'prayerStaff',
    name: 'equipment.name.prayerStaff',
    slot: 'weapon',
    classes: ['cleric'],
    bonus: { atk: 8, hp: 5 },
    price: 84,
    shopCap: 15,
  },
  {
    id: 'chainMail',
    picture: 'chainMail',
    name: 'equipment.name.chainMail',
    slot: 'armor',
    bonus: { hp: 8, def: 8, speed: -3 },
    price: 100,
    shopCap: 15,
  },
  {
    id: 'travelingCloak',
    picture: 'travelingCloak',
    name: 'equipment.name.travelingCloak',
    slot: 'armor',
    bonus: { def: 4, speed: 7 },
    price: 76,
    shopCap: 15,
  },
  {
    id: 'swiftAnklet',
    picture: 'swiftAnklet',
    name: 'equipment.name.swiftAnklet',
    slot: 'accessory',
    bonus: { speed: 8, def: -3 },
    price: 70,
    shopCap: 15,
  },
  {
    id: 'guardianRing',
    picture: 'guardianRing',
    name: 'equipment.name.guardianRing',
    slot: 'accessory',
    bonus: { hp: 8, def: 6, atk: -2 },
    price: 110,
    shopCap: 15,
  },
  {
    id: 'galeBow',
    name: 'equipment.name.galeBow',
    picture: 'spare-1',
    slot: 'weapon',
    classes: ['archer'],
    bonus: { atk: 4, speed: 2 },
    effect: { kind: 'flyingAim', mul: 1.25 },
    price: 120,
    shopCap: 15,
  },
  {
    id: 'chantCharm',
    name: 'equipment.name.chantCharm',
    picture: 'spare-6',
    slot: 'accessory',
    bonus: { speed: 4 },
    effect: { kind: 'fastCast', mul: 1.15 },
    price: 106,
    shopCap: 15,
  },
  {
    id: 'tauntCharm',
    name: 'equipment.name.tauntCharm',
    picture: 'spare-7',
    slot: 'accessory',
    bonus: { hp: 4, def: 2 },
    effect: { kind: 'longTaunt', mul: 1.25 },
    price: 166,
    shopCap: 15,
  },
  {
    id: 'guardPlate',
    name: 'equipment.name.guardPlate',
    picture: 'spare-4',
    slot: 'armor',
    bonus: { hp: 4, def: 4 },
    effect: { kind: 'strongGuard', mul: 1.25 },
    price: 150,
    shopCap: 15,
  },
  {
    id: 'knightBlade',
    picture: 'knightBlade',
    name: 'equipment.name.knightBlade',
    slot: 'weapon',
    classes: ['swordsman'],
    bonus: { atk: 18, def: -4 },
    price: 220,
    shopCap: 30,
  },
  {
    id: 'sageStaff',
    picture: 'sageStaff',
    name: 'equipment.name.sageStaff',
    slot: 'weapon',
    classes: ['mage'],
    bonus: { atk: 15, speed: 5, hp: -5 },
    price: 210,
    shopCap: 30,
  },
  {
    id: 'highPriestStaff',
    picture: 'highPriestStaff',
    name: 'equipment.name.highPriestStaff',
    slot: 'weapon',
    classes: ['cleric'],
    bonus: { atk: 8, hp: 9, def: 4 },
    price: 200,
    shopCap: 30,
  },
  {
    id: 'plateArmor',
    picture: 'plateArmor',
    name: 'equipment.name.plateArmor',
    slot: 'armor',
    bonus: { hp: 10, def: 14, speed: -5 },
    price: 240,
    shopCap: 30,
  },
  {
    id: 'mysticRobe',
    picture: 'mysticRobe',
    name: 'equipment.name.mysticRobe',
    slot: 'armor',
    bonus: { hp: 12, def: 5, speed: 4 },
    price: 190,
    shopCap: 30,
  },
  {
    id: 'heroMedallion',
    picture: 'heroMedallion',
    name: 'equipment.name.heroMedallion',
    slot: 'accessory',
    bonus: { atk: 14, hp: 6, speed: -4 },
    price: 230,
    shopCap: 30,
  },
  {
    id: 'windCharm',
    picture: 'windCharm',
    name: 'equipment.name.windCharm',
    slot: 'accessory',
    bonus: { speed: 15, atk: 14, def: -6 },
    price: 180,
    shopCap: 30,
  },
  {
    id: 'eagleBow',
    name: 'equipment.name.eagleBow',
    slot: 'weapon',
    classes: ['archer'],
    bonus: { atk: 8, speed: 4 },
    effect: { kind: 'flyingAim', mul: 1.5 },
    price: 300,
    shopCap: 30,
  },
  {
    id: 'starCharm',
    name: 'equipment.name.starCharm',
    slot: 'accessory',
    bonus: { speed: 7 },
    effect: { kind: 'fastCast', mul: 1.25 },
    price: 270,
    shopCap: 30,
  },
  {
    id: 'warCryCharm',
    name: 'equipment.name.warCryCharm',
    slot: 'accessory',
    bonus: { hp: 6, def: 3 },
    effect: { kind: 'longTaunt', mul: 1.5 },
    price: 346,
    shopCap: 30,
  },
  {
    id: 'aegisPlate',
    name: 'equipment.name.aegisPlate',
    slot: 'armor',
    bonus: { hp: 5, def: 8 },
    effect: { kind: 'strongGuard', mul: 1.5 },
    price: 360,
    shopCap: 30,
  },
];

const EQUIPMENT_BY_ID: ReadonlyMap<string, EquipmentItem> = new Map(EQUIPMENT_ITEMS.map(item => [item.id, item]));

export function equipmentItem(id: string): EquipmentItem | undefined {
  return EQUIPMENT_BY_ID.get(id);
}

// Whether the class may use the item: only a weapon limits its classes.
export function itemUsableBy(item: EquipmentItem, classKind: ClassKind): boolean {
  return !item.classes || item.classes.includes(classKind);
}

// The bonus an equipped set adds, kept per stat at or below the cap. A negative stat's shortcoming is left as it is.
export function clampEquipmentBonus(bonus: Partial<EquipmentBonus>): EquipmentBonus {
  const cap = EQUIPMENT_TUNE.arenaCapPct;
  return {
    hp: Math.min(cap, bonus.hp ?? 0),
    atk: Math.min(cap, bonus.atk ?? 0),
    def: Math.min(cap, bonus.def ?? 0),
    speed: Math.min(cap, bonus.speed ?? 0),
  };
}
