// The shop tab: the items the shop offers and the guild's warehouse. A purchase pays the price and puts the item in the
// warehouse; a sale returns half the price. The choices are pure models; the draw functions below make the DOM.
import { el, t } from '@engine/core/index.ts';
import type { EquipmentItem, EquipmentSlot } from '../../data/equipment.ts';
import { equipmentItem } from '../../data/equipment.ts';
import { buyItem, sellItem, shopStock, type GuildProgress } from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import {
  equipmentBonusText,
  equipmentClassesText,
  equipmentEffectText,
  equipmentMark,
  equipmentSlotName,
} from '../parts/equipment.ts';
import { reasonNode, shortageReason } from '../reasons.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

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
}

export interface ShopModel {
  stock: ShopItemModel[];
  warehouse: ShopWarehouseItemModel[];
}

// The shop's cards: the stock at the guild's current cap and every copy in its warehouse.
export function shopModel(progress: GuildProgress): ShopModel {
  const stock = shopStock(progress).map(item => ({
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
  }));
  const warehouse = progress.warehouse.flatMap(id => {
    const item = equipmentItem(id);
    if (!item) return [];
    return [warehouseCard(item)];
  });
  return { stock, warehouse };
}

function warehouseCard(item: EquipmentItem): ShopWarehouseItemModel {
  return {
    id: item.id,
    name: t(item.name),
    slot: item.slot,
    slotName: equipmentSlotName(item.slot),
    classes: equipmentClassesText(item),
    bonus: equipmentBonusText(item),
    effect: equipmentEffectText(item),
    sellPrice: item.price / 2,
  };
}

export function renderShop(): void {
  const model = shopModel(guildArena());
  const stock = $('glShopStock');
  stock.replaceChildren();
  for (const card of model.stock) stock.append(stockCard(card));
  const warehouse = $('glShopWarehouse');
  warehouse.replaceChildren();
  if (model.warehouse.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'shop-empty';
    empty.textContent = t('guild.shopEmpty');
    warehouse.append(empty);
    return;
  }
  for (const card of model.warehouse) warehouse.append(warehouseItemCard(card));
}

function itemCardHead(slot: EquipmentSlot, name: string, slotName: string, itemId: string): HTMLElement {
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

function stockCard(card: ShopItemModel): HTMLElement {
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
  const buy = document.createElement('button');
  buy.type = 'button';
  buy.className = 'shop-buy gl-btn';
  buy.dataset.shopBuy = card.id;
  buy.textContent = t('guild.shopBuy');
  buy.disabled = !card.buyable;
  action.append(buy);
  const reason = reasonNode(card.reason);
  if (reason) action.append(reason);
  foot.append(price, action);
  item.append(itemCardHead(card.slot, card.name, card.slotName, card.id), classes, bonus);
  if (effect) item.append(effect);
  item.append(foot);
  return item;
}

function warehouseItemCard(card: ShopWarehouseItemModel): HTMLElement {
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
  const sell = document.createElement('button');
  sell.type = 'button';
  sell.className = 'shop-sell gl-btn';
  sell.dataset.shopSell = card.id;
  sell.textContent = t('guild.shopSell');
  foot.append(price, sell);
  item.append(itemCardHead(card.slot, card.name, card.slotName, card.id), classes, bonus);
  if (effect) item.append(effect);
  item.append(foot);
  return item;
}

// Buy one item from the shop, save it and draw the shop and the purse again.
export function buyShopItem(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!buyItem(arena, id)) return;
  writeGuildProgress(arena);
  refresh();
}

// Sell one copy of an item from the warehouse for half its price, save it and draw again.
export function sellShopItem(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!sellItem(arena, id)) return;
  writeGuildProgress(arena);
  refresh();
}
