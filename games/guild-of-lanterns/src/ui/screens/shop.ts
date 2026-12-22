// The shop tab: the items the shop offers and the guild's warehouse. A purchase pays the price and puts the item in the
// warehouse; a sale returns half the price. The choices are pure models; the draw functions below make the DOM.
import { el, t } from '@engine/core/index.ts';
import type { EquipmentItem, EquipmentSlot } from '../../data/equipment.ts';
import { equipmentItem, itemUsableBy } from '../../data/equipment.ts';
import {
  buyItem,
  divingMemberIds,
  equipItem,
  memberDef,
  sellItem,
  shopStock,
  type GuildProgress,
} from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import {
  equipmentBonusText,
  equipmentClassesText,
  equipmentEffectText,
  equipmentMark,
  equipmentSlotName,
} from '../parts/equipment.ts';
import { memberNameText } from '../members.ts';
import { reasonNode, shortageDungeonLink, shortageReason, type ReasonLink } from '../reasons.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export interface ShopEquipMemberModel {
  id: string;
  name: string;
}

export interface ShopItemModel {
  id: string;
  name: string;
  slot: EquipmentSlot;
  slotName: string;
  classes: string;
  bonus: string;
  effect: string | null;
  price: number;
  buyable: boolean;
  reason: string | null;
  equipMembers: ShopEquipMemberModel[];
  equipReason: string | null;
  isNew: boolean;
}

export interface ShopWarehouseItemModel {
  id: string;
  name: string;
  slot: EquipmentSlot;
  slotName: string;
  classes: string;
  bonus: string;
  effect: string | null;
  sellPrice: number;
  equipMembers: ShopEquipMemberModel[];
}

export interface ShopModel {
  stock: ShopItemModel[];
  warehouse: ShopWarehouseItemModel[];
}

// The members who can take an item from the shop: those whose class may use it and who are not out on a dive. A
// member already wearing the same item is left out.
export function shopEquipMembers(progress: GuildProgress, item: EquipmentItem): ShopEquipMemberModel[] {
  const diving = new Set(divingMemberIds(progress));
  return progress.roster.flatMap(id => {
    const member = memberDef(progress, id);
    if (!member || diving.has(id) || !itemUsableBy(item, member.classKind)) return [];
    if (progress.equipment[id]?.[item.slot] === item.id) return [];
    return [{ id, name: memberNameText(member) }];
  });
}

// The shop's cards: the stock at the guild's current cap and every copy in its warehouse.
export function shopModel(progress: GuildProgress): ShopModel {
  const seen = new Set(progress.seenShop);
  const stock = shopStock(progress).map(item => {
    const owned = progress.warehouse.includes(item.id);
    return {
      id: item.id,
      name: t(item.name),
      slot: item.slot,
      slotName: equipmentSlotName(item.slot),
      classes: equipmentClassesText(item),
      bonus: equipmentBonusText(item),
      effect: equipmentEffectText(item),
      price: item.price,
      buyable: progress.money >= item.price,
      reason: shortageReason({ money: { have: progress.money, need: item.price } }),
      equipMembers: shopEquipMembers(progress, item),
      isNew: !seen.has(item.id),
      equipReason: owned ? null : shortageReason({ money: { have: progress.money, need: item.price } }),
    };
  });
  const warehouse = progress.warehouse.flatMap(id => {
    const item = equipmentItem(id);
    if (!item) return [];
    return [warehouseCard(progress, item)];
  });
  return { stock, warehouse };
}

function warehouseCard(progress: GuildProgress, item: EquipmentItem): ShopWarehouseItemModel {
  return {
    id: item.id,
    name: t(item.name),
    slot: item.slot,
    slotName: equipmentSlotName(item.slot),
    classes: equipmentClassesText(item),
    bonus: equipmentBonusText(item),
    effect: equipmentEffectText(item),
    sellPrice: item.price / 2,
    equipMembers: shopEquipMembers(progress, item),
  };
}

type ShopEquipSource = 'stock' | 'warehouse';

interface ShopEquipOpen {
  itemId: string;
  source: ShopEquipSource;
  index: number;
}

let shopEquip: ShopEquipOpen | null = null;
let shopEquipMessage: string | null = null;

function shopEquipOpenFor(source: ShopEquipSource, index: number, itemId: string): boolean {
  return shopEquip?.source === source && shopEquip.index === index && shopEquip.itemId === itemId;
}

export function renderShop(): void {
  const arena = guildArena();
  const model = shopModel(arena);
  const message = $('glShopMessage');
  message.textContent = shopEquipMessage ?? '';
  message.hidden = shopEquipMessage === null;
  const stock = $('glShopStock');
  stock.replaceChildren();
  for (const card of model.stock) {
    const link = shortageDungeonLink(arena, { money: { have: arena.money, need: card.price } });
    stock.append(stockCard(card, shopEquipOpenFor('stock', 0, card.id), link));
  }
  const warehouse = $('glShopWarehouse');
  warehouse.replaceChildren();
  if (model.warehouse.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'shop-empty';
    empty.textContent = t('guild.shopEmpty');
    warehouse.append(empty);
    return;
  }
  model.warehouse.forEach((card, index) => {
    warehouse.append(warehouseItemCard(card, index, shopEquipOpenFor('warehouse', index, card.id)));
  });
}

function itemCardHead(slot: EquipmentSlot, name: string, slotName: string, itemId: string, isNew = false): HTMLElement {
  const head = document.createElement('div');
  head.className = 'shop-card-head';
  const mark = equipmentMark(slot, itemId);
  mark.classList.add('shop-card-mark');
  const title = document.createElement('h3');
  title.className = 'shop-name';
  title.textContent = name;
  const slotLabel = document.createElement('span');
  slotLabel.className = 'shop-slot';
  slotLabel.textContent = slotName;
  head.append(mark, title, slotLabel);
  if (isNew) {
    const fresh = document.createElement('span');
    fresh.className = 'shop-new gl-new';
    fresh.textContent = t('builder.new');
    head.append(fresh);
  }
  return head;
}

function itemCardLines(card: { classes: string; bonus: string; effect: string | null }): {
  classes: HTMLElement;
  bonus: HTMLElement;
  effect: HTMLElement | null;
} {
  const classes = document.createElement('span');
  classes.className = 'shop-classes';
  classes.textContent = card.classes;
  const bonus = document.createElement('span');
  bonus.className = 'shop-bonus';
  bonus.textContent = card.bonus;
  let effect: HTMLElement | null = null;
  if (card.effect) {
    effect = document.createElement('span');
    effect.className = 'shop-effect';
    effect.textContent = card.effect;
  }
  return { classes, bonus, effect };
}

function stockCard(card: ShopItemModel, open: boolean, link: ReasonLink | null): HTMLElement {
  const item = document.createElement('article');
  item.className = 'shop-card gl-panel';
  item.dataset.shopItem = card.id;
  item.dataset.slot = card.slot;
  const { classes, bonus, effect } = itemCardLines(card);
  const foot = document.createElement('div');
  foot.className = 'shop-foot';
  const price = document.createElement('span');
  price.className = 'shop-price';
  price.textContent = t('dive.money', { n: card.price });
  const action = document.createElement('div');
  action.className = 'shop-action';
  const buttons = document.createElement('div');
  buttons.className = 'shop-buttons';
  const buy = document.createElement('button');
  buy.type = 'button';
  buy.className = 'shop-buy gl-btn';
  buy.dataset.shopBuy = card.id;
  buy.textContent = t('guild.shopBuy');
  buy.disabled = !card.buyable;
  buttons.append(buy, shopEquipButton(card.id, 'stock', 0));
  action.append(buttons);
  const reason = reasonNode(card.reason, link);
  if (reason) action.append(reason);
  foot.append(price, action);
  item.append(itemCardHead(card.slot, card.name, card.slotName, card.id, card.isNew), classes, bonus);
  if (effect) item.append(effect);
  item.append(foot);
  if (open) item.append(shopEquipPicker(card.id, card, link));
  return item;
}

function warehouseItemCard(card: ShopWarehouseItemModel, index: number, open: boolean): HTMLElement {
  const item = document.createElement('article');
  item.className = 'shop-card shop-warehouse-card gl-panel';
  item.dataset.shopWarehouseItem = card.id;
  item.dataset.slot = card.slot;
  const { classes, bonus, effect } = itemCardLines(card);
  const foot = document.createElement('div');
  foot.className = 'shop-foot';
  const price = document.createElement('span');
  price.className = 'shop-price';
  price.textContent = t('guild.shopSellPrice', { n: card.sellPrice });
  const action = document.createElement('div');
  action.className = 'shop-action';
  const buttons = document.createElement('div');
  buttons.className = 'shop-buttons';
  const sell = document.createElement('button');
  sell.type = 'button';
  sell.className = 'shop-sell gl-btn';
  sell.dataset.shopSell = card.id;
  sell.textContent = t('guild.shopSell');
  buttons.append(sell, shopEquipButton(card.id, 'warehouse', index));
  action.append(buttons);
  foot.append(price, action);
  item.append(itemCardHead(card.slot, card.name, card.slotName, card.id), classes, bonus);
  if (effect) item.append(effect);
  item.append(foot);
  if (open) item.append(shopEquipPicker(card.id, card, null));
  return item;
}

function shopEquipButton(itemId: string, source: ShopEquipSource, index: number): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'shop-equip gl-btn';
  button.dataset.shopEquip = itemId;
  button.dataset.shopEquipSource = source;
  if (source === 'warehouse') button.dataset.shopEquipIndex = String(index);
  button.textContent = t('guild.shopEquip');
  return button;
}

function shopEquipPicker(
  itemId: string,
  card: { equipMembers: ShopEquipMemberModel[]; equipReason?: string | null },
  link: ReasonLink | null,
): HTMLElement {
  const picker = document.createElement('div');
  picker.className = 'shop-equip-picker';
  picker.dataset.shopEquipPicker = itemId;
  if (card.equipMembers.length === 0) {
    const none = document.createElement('span');
    none.className = 'shop-equip-none';
    none.textContent = t('guild.shopEquipNone');
    picker.append(none);
  }
  for (const member of card.equipMembers) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'shop-equip-member';
    button.dataset.shopEquipMember = member.id;
    button.dataset.shopEquipItem = itemId;
    button.textContent = member.name;
    button.disabled = Boolean(card.equipReason);
    picker.append(button);
  }
  const reason = reasonNode(card.equipReason, link);
  if (reason) picker.append(reason);
  return picker;
}

// Open or close the small board of members who can take an item from the shop.
export function toggleShopEquip(itemId: string, source: ShopEquipSource, index: number, refresh: () => void): void {
  const same = shopEquip?.itemId === itemId && shopEquip.source === source && shopEquip.index === index;
  shopEquip = same ? null : { itemId, source, index };
  shopEquipMessage = null;
  refresh();
}

// Buy one item from the shop, save it and draw the shop and the purse again.
export function buyShopItem(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!buyItem(arena, id)) return;
  shopEquipMessage = null;
  writeGuildProgress(arena);
  refresh();
}

// Sell one copy of an item from the warehouse for half its price, save it and draw again.
export function sellShopItem(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!sellItem(arena, id)) return;
  shopEquipMessage = null;
  writeGuildProgress(arena);
  refresh();
}

// Equip a shop item on a member in its own slot, buying it into the warehouse first when the guild does not hold one.
// The previous item in that slot goes back to the warehouse, as in the member detail's own list.
export function equipShopItem(itemId: string, memberId: string, refresh: () => void): void {
  const arena = guildArena();
  const item = equipmentItem(itemId);
  const member = memberDef(arena, memberId);
  if (!item || !member || !arena.roster.includes(memberId)) return;
  if (!itemUsableBy(item, member.classKind) || divingMemberIds(arena).includes(memberId)) return;
  if (arena.equipment[memberId]?.[item.slot] === itemId) return;
  if (!arena.warehouse.includes(itemId) && !buyItem(arena, itemId)) return;
  if (!equipItem(arena, memberId, itemId)) return;
  writeGuildProgress(arena);
  shopEquip = null;
  shopEquipMessage = t('guild.shopEquipped', { name: memberNameText(member) });
  refresh();
}
