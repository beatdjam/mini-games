// The guild's roster tab: every member as one card with the face, name, class, level and the state it is in. A press on
// a card's face or name opens the detail panel with the numbers, growth, experience, skills and conditions. This file
// holds which detail is open, draws the tab and answers its presses; the pure models and the DOM of each part are in
// roster/.
import { el, t } from '@engine/core/index.ts';
import type { EquipmentSlot } from '../../data/equipment.ts';
import type { ActionKind } from '../../data/gambits.ts';
import {
  dismissMember,
  equipItem,
  memberDef,
  retireMember,
  reviveMember,
  rosterFull,
  unequipItem,
} from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { memberNameText } from '../members.ts';
import { shortageDungeonLink, type ReasonLink } from '../reasons.ts';
import { rosterCard } from './roster/card.ts';
import { rosterModel } from './roster/cardModel.ts';
import { rosterDetailModel } from './roster/detailModel.ts';
import { rosterDetailPanel } from './roster/detailPanel.ts';

export { rosterCardFlags, rosterCardModel, rosterModel } from './roster/cardModel.ts';
export type {
  RosterActionModel,
  RosterCardFlags,
  RosterCardModel,
  RosterMarkKind,
  RosterMarkModel,
  RosterModel,
  RosterReviveModel,
} from './roster/cardModel.ts';
export { aptitudeMarkModels, rosterDetailModel } from './roster/detailModel.ts';
export type {
  AptitudeMarkModel,
  RosterConditionModel,
  RosterDetailModel,
  RosterFutureSkillModel,
  RosterHireModel,
  RosterInheritanceModel,
  RosterSkillModel,
} from './roster/detailModel.ts';
export { rosterDetailPanel } from './roster/detailPanel.ts';
export type { RosterEquipmentChoiceModel, RosterEquipmentSlotModel } from './roster/equipmentModel.ts';
export { memberElementChoices, memberMeta } from './roster/memberMeta.ts';
export { memberStatValues, type RosterStatModel } from './roster/stats.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The member whose detail panel is open, the skill whose effect line it shows and the equipment slot whose picker is
// open. All drop when the panel closes.
let detailMemberId: string | null = null;
let detailSkill: ActionKind | null = null;
let detailEquipmentSlot: EquipmentSlot | null = null;

// What the draw needs from the build screen: how many opponents the skills' effect lines name.
export interface RosterRenderOptions {
  opponentCount: number;
}

export function renderRoster(options: RosterRenderOptions): void {
  const arena = guildArena();
  const model = rosterModel(arena);
  // A detail panel whose member has left the guild closes itself.
  if (detailMemberId !== null && !memberDef(arena, detailMemberId)) closeRosterDetail();
  const box = $('glRoster');
  box.replaceChildren();
  const list = document.createElement('div');
  list.className = 'roster-list';
  for (const card of model.cards) {
    const member = memberDef(arena, card.id);
    if (member) list.append(rosterCard(card, member, arena));
  }
  box.append(list);
  if (detailMemberId !== null) {
    const detail = rosterDetailElement(options.opponentCount);
    if (detail) box.append(detail);
  }
}

// The detail panel: the member's face, name and class, then the numbers, growth, experience band, learned skills (each
// with its one-line effect on a press), conditions, and the skills still to come with their conquest count. A close
// button puts it away, and a scout's detail ends with its hire button. The draw keeps the labels and numbers only.
export function rosterDetailElement(opponentCount: number): HTMLElement | null {
  const arena = guildArena();
  if (detailMemberId === null) return null;
  const isMember = memberDef(arena, detailMemberId) !== undefined;
  const isScout = arena.scouts.some(candidate => candidate.id === detailMemberId);
  if (!isMember && !isScout) {
    closeRosterDetail();
    return null;
  }
  const model = rosterDetailModel(arena, detailMemberId, detailSkill, opponentCount);
  if (!model) return null;
  const hireLinks: ReasonLink[] = [];
  if (model.preHire) {
    const candidate = arena.scouts.find(scout => scout.id === detailMemberId);
    if (candidate) {
      const dungeonLink = shortageDungeonLink(arena, { money: { have: arena.money, need: candidate.price } });
      if (dungeonLink) hireLinks.push(dungeonLink);
    }
    if (rosterFull(arena)) hireLinks.push({ kind: 'barracks' });
  }
  return rosterDetailPanel(model, detailEquipmentSlot, hireLinks);
}

// Pay the materials to bring a downed member back, then redraw the roster.
export function reviveGuildMember(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!reviveMember(arena, id)) return;
  writeGuildProgress(arena);
  refresh();
}

// Dismiss a member behind one confirmation. The guild then draws the roster again without it.
export function dismissRosterMember(id: string, refresh: () => void): void {
  const arena = guildArena();
  const member = memberDef(arena, id);
  if (!member) return;
  if (!window.confirm(t('guild.dismissConfirm', { name: memberNameText(member) }))) return;
  if (!dismissMember(arena, id)) return;
  writeGuildProgress(arena);
  refresh();
}

// Retire a member at its own growth cap. It keeps its place in the roster and only teaches after this.
export function retireRosterMember(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!retireMember(arena, id)) return;
  writeGuildProgress(arena);
  refresh();
}

// Open a member's (or a scout candidate's) detail panel. One who has left the guild opens nothing.
export function openRosterDetail(id: string): void {
  const arena = guildArena();
  if (!memberDef(arena, id) && !arena.scouts.some(candidate => candidate.id === id)) return;
  detailMemberId = id;
  detailSkill = null;
  detailEquipmentSlot = null;
}

export function closeRosterDetail(): void {
  detailMemberId = null;
  detailSkill = null;
  detailEquipmentSlot = null;
}

// Choose the skill whose one-line effect the detail panel shows; a second press puts the line away.
export function chooseRosterSkill(action: ActionKind): void {
  detailSkill = detailSkill === action ? null : action;
}

// Open or close one equipment slot's warehouse list under the slots.
export function toggleRosterEquipmentSlot(slot: EquipmentSlot): void {
  detailEquipmentSlot = detailEquipmentSlot === slot ? null : slot;
}

// Put a warehouse item on the member in its slot, save it and draw the detail again.
export function equipRosterItem(memberId: string, itemId: string, refresh: () => void): void {
  const arena = guildArena();
  if (!equipItem(arena, memberId, itemId)) return;
  writeGuildProgress(arena);
  detailEquipmentSlot = null;
  refresh();
}

// Take the item off the member's slot back into the warehouse, save it and draw the detail again.
export function unequipRosterItem(memberId: string, slot: EquipmentSlot, refresh: () => void): void {
  const arena = guildArena();
  if (!unequipItem(arena, memberId, slot)) return;
  writeGuildProgress(arena);
  detailEquipmentSlot = null;
  refresh();
}
