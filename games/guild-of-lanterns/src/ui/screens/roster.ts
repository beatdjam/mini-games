// The guild's roster tab: every member as one card with the face, name, class, level and the state it is in. A press on
// a card's face or name opens the detail panel with the numbers, growth, experience, skills and conditions. This file
// holds which detail is open, draws the tab and answers its presses; the pure models and the DOM of each part are in
// roster/.
import { el, t } from '@engine/core/index.ts';
import type { EquipmentSlot } from '../../data/equipment.ts';
import { WIPE_TUNE } from '../../data/dive.ts';
import type { GuildMember } from '../../data/roster.ts';
import type { ActionKind } from '../../data/gambits.ts';
import {
  dismissMember,
  equipItem,
  memberDef,
  retireMember,
  reviveMember,
  rosterFull,
  unequipItem,
  type GuildProgress,
} from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { memberNameText, memberPortraitUrl, portraitUrl } from '../members.ts';
import { reasonNode, shortageDungeonLink, type ReasonLink } from '../reasons.ts';
import { emblemImage } from '../parts/emblems.ts';
import { equipmentMark } from '../parts/equipment.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import { rosterModel, type RosterCardModel } from './roster/cardModel.ts';
import { rosterDetailModel, type RosterDetailModel } from './roster/detailModel.ts';
import type { RosterStatModel } from './roster/stats.ts';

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

// One roster card: the face, name, class and level against the cap, then the member's state marks and buttons. The face
// and the name open the detail panel; the numbers, skills and conditions wait there. A member at its own growth cap
// wears the cap's hint on its level.
function rosterCard(card: RosterCardModel, member: GuildMember, arena: GuildProgress): HTMLElement {
  const item = document.createElement('div');
  item.className = 'roster-member gl-panel';
  item.dataset.rosterMember = member.id;
  // The arena mark takes a prefixed class: a bare `arena` would pick up the build screen's `.arena` box.
  for (const mark of card.marks) item.classList.add(mark.kind === 'arena' ? 'roster-in-arena' : mark.kind);
  // The portrait is the card's way into the detail panel.
  const memberName = memberNameText(member);
  const portrait = document.createElement('button');
  portrait.type = 'button';
  portrait.className = 'roster-open roster-open-face';
  portrait.dataset.rosterOpen = member.id;
  portrait.setAttribute('aria-label', memberName);
  portrait.append(
    faceImage({
      className: 'roster-emblem',
      src: memberPortraitUrl(member) ?? emblemImage(member.classKind),
      hidden: true,
    }),
  );
  const body = document.createElement('div');
  body.className = 'roster-body';
  const head = document.createElement('div');
  head.className = 'roster-head';
  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'roster-name';
  name.dataset.rosterOpen = member.id;
  name.textContent = memberName;
  head.append(name);
  const meta = document.createElement('div');
  meta.className = 'roster-meta';
  meta.textContent = t(`class.${member.classKind}`);
  const tags = document.createElement('div');
  tags.className = 'roster-tags';
  const level = document.createElement('span');
  level.className = 'roster-level';
  level.dataset.level = String(card.level);
  level.textContent = t('guild.levelOfCap', { n: card.level, cap: card.cap });
  if (card.atPersonalCap) {
    level.classList.add('at-personal-cap');
    level.title = t('guild.personalCapHint');
  }
  tags.append(level);
  body.append(head, meta, tags);
  if (card.marks.length > 0) {
    const marks = document.createElement('div');
    marks.className = 'roster-marks';
    for (const mark of card.marks) {
      if (mark.kind === 'equipReady') {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `roster-mark roster-mark-${mark.kind}`;
        button.dataset.mark = mark.kind;
        button.dataset.rosterOpen = member.id;
        button.dataset.rosterEquipMark = member.id;
        button.textContent = mark.text;
        marks.append(button);
      } else {
        const node = document.createElement('span');
        node.className = `roster-mark roster-mark-${mark.kind}`;
        node.dataset.mark = mark.kind;
        node.textContent = mark.text;
        marks.append(node);
      }
    }
    body.append(marks);
  }
  if (card.inheritance) {
    const line = document.createElement('span');
    line.className = 'roster-inheritance';
    line.dataset.rosterInheritance = card.id;
    line.textContent = card.inheritance;
    body.append(line);
  }
  const controls = document.createElement('div');
  controls.className = 'roster-controls';
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'roster-dismiss';
  dismiss.dataset.dismiss = member.id;
  dismiss.textContent = card.dismiss.label;
  dismiss.disabled = card.dismiss.disabled;
  const dismissAction = actionWithReason(dismiss, card.dismiss.reason);
  controls.append(dismissAction);
  if (card.retire) {
    const retire = document.createElement('button');
    retire.type = 'button';
    retire.className = 'roster-retire';
    retire.dataset.retire = member.id;
    retire.textContent = card.retire.label;
    retire.disabled = card.retire.disabled;
    controls.append(actionWithReason(retire, card.retire.reason));
  }
  if (card.makeTeacher) {
    const teacher = document.createElement('button');
    teacher.type = 'button';
    teacher.className = 'roster-teach';
    teacher.dataset.rosterMakeTeacher = member.id;
    teacher.textContent = card.makeTeacher.label;
    controls.append(teacher);
  }
  body.append(controls);
  if (card.revive) {
    const revive = document.createElement('button');
    revive.type = 'button';
    revive.className = 'roster-revive gl-btn';
    revive.dataset.revive = member.id;
    revive.textContent = card.revive.label;
    revive.disabled = card.revive.disabled;
    const reviveLink = shortageDungeonLink(arena, {
      materials: { have: arena.materials, need: WIPE_TUNE.reviveMaterials },
    });
    body.append(actionWithReason(revive, card.revive.reason, reviveLink));
  }
  item.append(portrait, body);
  return item;
}

// A roster button with its reason line under it when the button cannot be pressed.
function actionWithReason(
  button: HTMLButtonElement,
  reasonText: string | null,
  link: ReasonLink | readonly ReasonLink[] | null = null,
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'roster-action';
  wrap.append(button);
  const reason = reasonNode(reasonText, link);
  if (reason) wrap.append(reason);
  return wrap;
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

export function rosterDetailPanel(
  model: RosterDetailModel,
  openEquipmentSlot: EquipmentSlot | null = null,
  hireLinks: ReasonLink | readonly ReasonLink[] | null = null,
): HTMLElement {
  const panel = document.createElement('div');
  panel.id = 'glRosterDetail';
  panel.className = 'roster-detail';
  const card = document.createElement('div');
  card.className = 'roster-detail-card gl-panel';
  const head = document.createElement('div');
  head.className = 'roster-detail-head';
  head.append(
    faceImage({
      className: 'roster-detail-face',
      src: portraitUrl(model.face, model.faceColor) ?? emblemImage(model.classKind),
      hidden: true,
    }),
  );
  const title = document.createElement('div');
  title.className = 'roster-detail-title';
  const name = document.createElement('span');
  name.className = 'roster-detail-name';
  name.textContent = model.name;
  const meta = document.createElement('span');
  meta.className = 'roster-detail-meta';
  meta.textContent = t(`class.${model.classKind}`);
  title.append(name, meta);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'roster-detail-close gl-btn';
  close.dataset.rosterDetailClose = '';
  close.textContent = t('guild.detail.close');
  head.append(title, close);
  card.append(head);

  const blocks = document.createElement('div');
  blocks.className = 'roster-detail-blocks';
  blocks.append(detailStats(model));
  const equipment = detailEquipment(model, openEquipmentSlot);
  if (equipment) blocks.append(equipment);
  blocks.append(detailLevel(model));
  blocks.append(detailInheritance(model));
  blocks.append(detailSkills(model));
  blocks.append(detailConditions(model));
  const future = detailFuture(model);
  if (future) blocks.append(future);
  card.append(blocks);
  const hire = detailHire(model, hireLinks);
  if (hire) card.append(hire);
  panel.append(card);
  return panel;
}

// The scout's hire button at the foot of its detail, with the reason under it when it cannot be pressed.
function detailHire(model: RosterDetailModel, hireLink: ReasonLink | readonly ReasonLink[] | null): HTMLElement | null {
  if (!model.hire) return null;
  const actions = document.createElement('div');
  actions.className = 'roster-detail-actions';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'roster-detail-hire gl-btn-main';
  button.dataset.scoutDetailHire = model.id;
  button.textContent = model.hire.label;
  button.disabled = model.hire.disabled;
  actions.append(actionWithReason(button, model.hire.reason, hireLink));
  return actions;
}

function detailStats(model: RosterDetailModel): HTMLElement {
  const section = document.createElement('section');
  section.className = 'roster-detail-block';
  section.append(heading(t('guild.detail.stats'), 'roster-detail-heading', 'h3'), rosterStats(model.stats));
  return section;
}

// The member's three equipment slots. A press on a slot opens the warehouse items that fit it under the slots, with
// the way to take the item off when the slot holds one.
function detailEquipment(model: RosterDetailModel, openSlot: EquipmentSlot | null): HTMLElement | null {
  if (!model.equipment) return null;
  const section = document.createElement('section');
  section.className = 'roster-detail-block roster-detail-equipment';
  section.dataset.rosterEquipment = model.id;
  section.append(heading(t('guild.detail.equipment'), 'roster-detail-heading', 'h3'));
  const slots = document.createElement('div');
  slots.className = 'roster-equipment-slots';
  for (const entry of model.equipment) {
    const cell = document.createElement('div');
    cell.className = 'roster-equipment-slot';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'roster-equip-slot';
    button.dataset.rosterEquipSlot = entry.slot;
    button.setAttribute('aria-expanded', String(openSlot === entry.slot));
    if (entry.itemId) button.classList.add('filled');
    const mark = equipmentMark(entry.slot, entry.itemId);
    const label = document.createElement('span');
    label.className = 'roster-equip-slot-label';
    label.textContent = entry.label;
    const name = document.createElement('span');
    name.className = 'roster-equip-slot-name';
    name.textContent = entry.itemName ?? t('guild.equipmentEmpty');
    button.append(mark, label, name);
    if (entry.effect) {
      const effect = document.createElement('span');
      effect.className = 'roster-equip-slot-effect';
      effect.textContent = entry.effect;
      button.append(effect);
    }
    cell.append(button);
    slots.append(cell);
  }
  section.append(slots);
  const open = model.equipment.find(entry => entry.slot === openSlot);
  if (open) {
    const picker = document.createElement('div');
    picker.className = 'roster-equip-picker';
    if (open.choices.length === 0) {
      const row = document.createElement('div');
      row.className = 'roster-equip-none-row';
      const none = document.createElement('span');
      none.className = 'roster-equip-none';
      none.textContent = t('guild.equipmentNoChoice');
      const shop = document.createElement('button');
      shop.type = 'button';
      shop.className = 'roster-equip-go-shop gl-btn';
      shop.dataset.rosterGoShop = '';
      shop.textContent = t('guild.equipmentGoShop');
      row.append(none, shop);
      picker.append(row);
    }
    for (const choice of open.choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'roster-equip-pick';
      button.dataset.rosterEquipMember = model.id;
      button.dataset.rosterEquipItem = choice.id;
      const mark = equipmentMark(open.slot, choice.id);
      const name = document.createElement('span');
      name.className = 'roster-equip-pick-name';
      name.textContent = choice.name;
      const bonus = document.createElement('span');
      bonus.className = 'roster-equip-pick-bonus';
      bonus.textContent = choice.bonus;
      button.append(mark, name, bonus);
      picker.append(button);
    }
    if (open.canUnequip) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'roster-equip-remove';
      remove.dataset.rosterEquipMember = model.id;
      remove.dataset.rosterUnequip = open.slot;
      remove.textContent = t('guild.equipmentRemove');
      picker.append(remove);
    }
    section.append(picker);
  }
  return section;
}

// The pace, the personal cap, and the band of experience since the last level. A member at its cap shows the cap's
// word in place of the band.
function detailLevel(model: RosterDetailModel): HTMLElement {
  const section = document.createElement('section');
  section.className = 'roster-detail-block';
  const growth = document.createElement('div');
  growth.className = 'roster-detail-row';
  const growthLabel = document.createElement('span');
  growthLabel.className = 'roster-detail-label';
  growthLabel.textContent = t('guild.detail.growth');
  const growthValue = document.createElement('span');
  growthValue.className = 'roster-detail-growth';
  growthValue.textContent = model.growthName;
  growth.append(growthLabel, growthValue);
  const aptitude = document.createElement('div');
  aptitude.className = 'roster-detail-row roster-detail-aptitude-row';
  const aptitudeLabel = document.createElement('span');
  aptitudeLabel.className = 'roster-detail-label';
  aptitudeLabel.textContent = t('guild.detail.aptitude');
  const aptitudeValue = document.createElement('span');
  aptitudeValue.className = 'roster-detail-aptitude';
  if (model.aptitude.length === 0) {
    aptitudeValue.classList.add('roster-detail-none');
    aptitudeValue.textContent = t('guild.detail.none');
  } else {
    for (const mark of model.aptitude) {
      const node = document.createElement('span');
      node.className = `aptitude-mark roster-detail-aptitude-mark ${mark.direction}`;
      node.dataset.aptitudeStat = mark.stat;
      node.textContent = mark.text;
      node.title = mark.hint;
      aptitudeValue.append(node);
    }
  }
  aptitude.append(aptitudeLabel, aptitudeValue);
  const cap = document.createElement('div');
  cap.className = 'roster-detail-row';
  const capLabel = document.createElement('span');
  capLabel.className = 'roster-detail-label';
  capLabel.textContent = t('guild.personalCapHint');
  const capValue = document.createElement('span');
  capValue.className = 'roster-detail-cap';
  capValue.dataset.personalCap = String(model.personalCap);
  capValue.textContent = t('guild.level', { n: model.personalCap });
  if (model.personalCapBelowGuild) capValue.classList.add('below-guild-cap');
  if (model.atPersonalCap) capValue.classList.add('at-personal-cap');
  cap.append(capLabel, capValue);
  const exp = document.createElement('div');
  exp.className = 'roster-detail-exp';
  exp.dataset.level = String(model.level);
  const level = document.createElement('span');
  level.className = 'level-tag';
  level.textContent = t('guild.levelOfCap', { n: model.level, cap: model.cap });
  exp.append(level);
  if (model.preHire) {
    const before = document.createElement('span');
    before.className = 'roster-detail-before-hire';
    before.textContent = t('guild.detail.beforeHire');
    exp.append(before);
  } else if (model.expAtCap) {
    const reached = document.createElement('span');
    reached.className = 'level-cap';
    reached.textContent = t('guild.capReached');
    exp.append(reached);
  } else {
    const band = document.createElement('span');
    band.className = 'level-band';
    const fill = document.createElement('span');
    fill.style.width = `${model.expRatio * 100}%`;
    band.append(fill);
    const numbers = document.createElement('span');
    numbers.className = 'roster-detail-exp-value';
    numbers.textContent = t('guild.detail.expValue', { into: model.expInto, need: model.expNeed });
    exp.append(band, numbers);
  }
  section.append(growth, aptitude, cap, exp);
  return section;
}

// The inheritance in progress with its stage and what the teacher passes on, then the inheritances the member
// already received, each with the teacher it came from. A member with neither says none.
function detailInheritance(model: RosterDetailModel): HTMLElement {
  const section = document.createElement('section');
  section.className = 'roster-detail-block roster-detail-inheritance';
  section.dataset.rosterInheritance = model.id;
  if (model.inheritance.progress) {
    const active = document.createElement('div');
    active.className = 'roster-detail-inheritance-active';
    const progress = document.createElement('span');
    progress.className = 'roster-detail-inheritance-progress';
    progress.textContent = model.inheritance.progress;
    active.append(progress);
    if (model.inheritance.what) {
      const what = document.createElement('span');
      what.className = 'roster-detail-inheritance-what';
      what.textContent = model.inheritance.what;
      active.append(what);
    }
    section.append(active);
  }
  section.append(heading(t('guild.detail.inheritance'), 'roster-detail-heading', 'h3'));
  if (model.inheritance.received.length === 0) {
    const none = document.createElement('span');
    none.className = 'roster-detail-none';
    none.textContent = t('guild.detail.none');
    section.append(none);
    return section;
  }
  const list = document.createElement('div');
  list.className = 'roster-detail-inheritance-list';
  for (const row of model.inheritance.received) {
    const line = document.createElement('span');
    line.className = 'roster-detail-inheritance-row';
    line.dataset.inheritanceKind = row.kind;
    if (row.stat) line.dataset.inheritanceStat = row.stat;
    line.textContent = row.line;
    list.append(line);
  }
  section.append(list);
  return section;
}

function detailSkills(model: RosterDetailModel): HTMLElement {
  const section = document.createElement('section');
  section.className = 'roster-detail-block';
  section.append(heading(t('guild.skills'), 'roster-detail-heading', 'h3'));
  if (model.skills.length === 0) {
    const none = document.createElement('span');
    none.className = 'roster-detail-none';
    none.textContent = t('guild.detail.none');
    section.append(none);
    return section;
  }
  const row = document.createElement('div');
  row.className = 'roster-detail-skills';
  for (const skill of model.skills) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'skill-chip gl-chip roster-detail-skill';
    button.dataset.rosterSkill = skill.action;
    button.dataset.skill = skill.action;
    button.textContent = skill.name;
    button.title = skill.effect;
    if (skill.action === model.selected) button.classList.add('selected');
    row.append(button);
  }
  const effect = document.createElement('p');
  effect.className = 'roster-detail-effect';
  effect.textContent = model.effect ?? '';
  section.append(row, effect);
  return section;
}

function detailConditions(model: RosterDetailModel): HTMLElement {
  const section = document.createElement('section');
  section.className = 'roster-detail-block';
  section.append(heading(t('guild.detail.conditions'), 'roster-detail-heading', 'h3'));
  const row = document.createElement('div');
  row.className = 'roster-detail-conditions';
  for (const condition of model.conditions) {
    const chip = document.createElement('span');
    chip.className = 'roster-detail-condition gl-chip';
    chip.dataset.condition = condition.kind;
    chip.textContent = condition.name;
    chip.title = condition.hint;
    row.append(chip);
  }
  section.append(row);
  return section;
}

// A skill still to come stays a question mark, with the conquests the guild still needs for its rank.
function detailFuture(model: RosterDetailModel): HTMLElement | null {
  if (model.future.length === 0) return null;
  const section = document.createElement('section');
  section.className = 'roster-detail-block';
  section.append(heading(t('guild.detail.future'), 'roster-detail-heading', 'h3'));
  const list = document.createElement('div');
  list.className = 'roster-detail-future';
  for (const skill of model.future) {
    const row = document.createElement('div');
    row.className = 'roster-detail-future-row';
    row.dataset.rank = String(skill.rank);
    const unknown = document.createElement('span');
    unknown.className = 'roster-detail-unknown';
    unknown.textContent = t('guild.detail.unknown');
    const away = document.createElement('span');
    away.className = 'roster-detail-away';
    away.textContent = t('guild.detail.conquestsUntil', { n: skill.conquests });
    row.append(unknown, away);
    list.append(row);
  }
  section.append(list);
  return section;
}

// The member's numbers in a small table: HP, attack, defence and speed, then the pool its class spends (MP or spirit).
// Each number keeps its one-line explanation in its title, so the panel stays names and numbers.
function rosterStats(rows: readonly RosterStatModel[]): HTMLElement {
  const box = document.createElement('dl');
  box.className = 'roster-stats';
  for (const row of rows) {
    const cell = document.createElement('div');
    cell.className = 'roster-stat';
    cell.dataset.stat = row.key;
    const term = document.createElement('dt');
    term.textContent = row.label;
    const amount = document.createElement('dd');
    if (row.before !== null) {
      amount.classList.add('stat-changed');
      amount.dataset.before = String(row.before);
      amount.dataset.after = String(row.value);
      amount.textContent = t('guild.statChange', { before: row.before, after: row.value });
    } else {
      amount.textContent = String(row.value);
    }
    amount.title = row.hint;
    cell.append(term, amount);
    box.append(cell);
  }
  return box;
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
