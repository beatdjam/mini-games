// The guild's roster tab: every member as one card with the face, name, class, level and the state it is in. A press on
// a card's face or name opens the detail panel with the numbers, growth, experience, skills and conditions. The choices
// are pure models; the draw functions below make the DOM from them.
import { el, t } from '@engine/core/index.ts';
import { dungeonFloorText } from '../floorName.ts';
import {
  EQUIPMENT_SLOTS,
  equipmentItem,
  itemUsableBy,
  type EquipmentBonus,
  type EquipmentItem,
  type EquipmentSlot,
} from '../../data/equipment.ts';
import { WIPE_TUNE } from '../../data/dive.ts';
import type { ActionKind, ConditionKind } from '../../data/gambits.ts';
import {
  APTITUDE_STATS,
  zeroAptitude,
  type AptitudeStat,
  type GrowthKind,
  type MemberAptitude,
} from '../../data/growth.ts';
import { memberConditionKinds, memberElements, type GuildMember } from '../../data/roster.ts';
import type { Element, Row } from '../../data/types.ts';
import {
  apprenticeOf,
  dismissMember,
  divingMemberIds,
  equipItem,
  guildParts,
  memberActions,
  memberAtPersonalCap,
  memberDef,
  memberEquipmentBonus,
  memberGrowth,
  memberLevel,
  memberLevelProgress,
  memberPersonalCapOf,
  memberRank,
  memberSlotsFor,
  retireMember,
  reviveMember,
  rosterCap,
  rosterFull,
  teacherEligible,
  unequipItem,
  type GuildProgress,
} from '../../logic/arena.ts';
import { conquestsUntilRank, masteryRankCap, newMasteryActions } from '../../logic/mastery.ts';
import { experienceForLevel, guildLevelCap, levelProgress } from '../../logic/growth.ts';
import { scoutMember } from '../../logic/guild/scout.ts';
import { memberStats } from '../../logic/memberStats.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { describeAction, describeCondition } from '../describe.ts';
import { skillActions } from '../parts/chips.ts';
import { emblemImage } from '../parts/emblems.ts';
import { equipmentBonusText, equipmentEffectText, equipmentMark, equipmentSlotName } from '../parts/equipment.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import {
  activeInheritanceOf,
  inheritanceActiveLineText,
  inheritanceWhatLabel,
  inheritanceProgressText,
  receivedInheritanceRows,
  type ReceivedInheritanceRow,
} from '../inheritance.ts';
import { memberNameText, memberPortraitUrl, portraitUrl } from '../members.ts';
import { makeCondition } from '../save.ts';
import { reasonNode, shortageDungeonLink, shortageReason, type ReasonLink } from '../reasons.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The member whose detail panel is open, the skill whose effect line it shows and the equipment slot whose picker is
// open. All drop when the panel closes.
let detailMemberId: string | null = null;
let detailSkill: ActionKind | null = null;
let detailEquipmentSlot: EquipmentSlot | null = null;

export type RosterMarkKind =
  | 'arena'
  | 'diveParty'
  | 'diving'
  | 'stranded'
  | 'downed'
  | 'retired'
  | 'teacher'
  | 'apprentice'
  | 'equipReady'
  | 'retireReady';

export interface RosterMarkModel {
  kind: RosterMarkKind;
  text: string;
}

export interface RosterActionModel {
  label: string;
  disabled: boolean;
  reason: string | null;
}

export interface RosterReviveModel {
  label: string;
  disabled: boolean;
  reason: string | null;
}

export interface RosterCardModel {
  id: string;
  level: number;
  cap: number;
  atPersonalCap: boolean;
  marks: RosterMarkModel[];
  inheritance: string | null;
  revive: RosterReviveModel | null;
  dismiss: RosterActionModel;
  retire: RosterActionModel | null;
  makeTeacher: { label: string } | null;
}

export interface RosterModel {
  cards: RosterCardModel[];
}

export interface RosterCardFlags {
  canEquip: boolean;
  canRetire: boolean;
}

export interface RosterStatModel {
  key: string;
  label: string;
  value: number;
  before: number | null; // the value without equipment when the equipped items change it
  hint: string;
}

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

export interface RosterSkillModel {
  action: ActionKind;
  name: string;
  effect: string;
}

export interface RosterConditionModel {
  kind: ConditionKind;
  name: string;
  hint: string;
}

export interface RosterFutureSkillModel {
  rank: number;
  conquests: number;
}

// One ability a member leans toward (▲) or away from (▼); the percentage itself stays on the mark's title.
export interface AptitudeMarkModel {
  stat: AptitudeStat;
  text: string;
  hint: string;
  direction: 'up' | 'down';
}

// The ability leans a member carries, in the order the numbers are listed. A stat with no lean gets no mark.
export function aptitudeMarkModels(aptitude: Partial<MemberAptitude> | undefined): AptitudeMarkModel[] {
  const marks: AptitudeMarkModel[] = [];
  for (const stat of APTITUDE_STATS) {
    const pct = aptitude?.[stat] ?? 0;
    if (pct === 0) continue;
    const direction = pct > 0 ? 'up' : 'down';
    marks.push({
      stat,
      text: `${t(`guild.stat.${stat}`)} ${pct > 0 ? '▲' : '▼'}`,
      hint: `${pct > 0 ? '+' : ''}${pct}%`,
      direction,
    });
  }
  return marks;
}

// The hire button a scout's detail carries before the guild takes the scout in.
export interface RosterHireModel {
  label: string;
  disabled: boolean;
  reason: string | null;
}

export interface RosterInheritanceModel {
  progress: string | null;
  what: string | null;
  received: ReceivedInheritanceRow[];
}

// The detail panel's content: the member's level against its caps, its growth, its experience band, its numbers, the
// skills it holds and the ones still to come, and the conditions it carries. A scout waiting at the desk has no
// experience band yet and carries the hire button instead.
export interface RosterDetailModel {
  id: string;
  name: string;
  face: string;
  faceColor: string;
  classKind: GuildMember['classKind'];
  level: number;
  cap: number;
  personalCap: number;
  atPersonalCap: boolean;
  growth: GrowthKind;
  growthName: string;
  aptitude: AptitudeMarkModel[];
  personalCapBelowGuild: boolean;
  expInto: number;
  expNeed: number;
  expAtCap: boolean;
  expRatio: number;
  stats: RosterStatModel[];
  equipment: RosterEquipmentSlotModel[] | null;
  skills: RosterSkillModel[];
  selected: ActionKind | null;
  effect: string | null;
  conditions: RosterConditionModel[];
  inheritance: RosterInheritanceModel;
  future: RosterFutureSkillModel[];
  preHire: boolean;
  hire: RosterHireModel | null;
}

// What the draw needs from the build screen: how many opponents the skills' effect lines name.
export interface RosterRenderOptions {
  opponentCount: number;
}

// The roster's cards in the guild's order. Every member the guild holds gets one, with the marks of the state it is in
// and the buttons it may use. The members in the arena's party wear its mark; a dive or a wipe adds its own.
export function rosterModel(arena: GuildProgress): RosterModel {
  return {
    cards: arena.roster.filter(id => memberDef(arena, id)).map(id => rosterCardModel(arena, id)),
  };
}

// The action marks a card carries: a warehouse item the member can put in a slot, or retirement at its own cap.
// A diving member cannot retire, and the tab's badge counts the same two flags.
export function rosterCardFlags(arena: GuildProgress, id: string): RosterCardFlags {
  const member = memberDef(arena, id);
  if (!member) return { canEquip: false, canRetire: false };
  const canEquip = EQUIPMENT_SLOTS.some(slot => warehouseItemsFor(arena, member, slot).length > 0);
  const canRetire =
    memberAtPersonalCap(arena, id) && !arena.retired.includes(id) && !divingMemberIds(arena).includes(id);
  return { canEquip, canRetire };
}

// One card's choices: the level against the cap, the state marks, and the revive, dismiss and retire buttons. The
// marks come in the order a member meets them: the arena's party, a dive, a wipe, retirement, the training hall, then
// the actions it can take.
export function rosterCardModel(arena: GuildProgress, id: string): RosterCardModel {
  const stranded = arena.stranded[id] ?? null;
  const downed = arena.downed.includes(id);
  const restLeft = arena.downedRest[id] ?? WIPE_TUNE.restAfter;
  const retired = arena.retired.includes(id);
  const diving = divingMemberIds(arena).includes(id);
  const inParty = arena.arenaParty.members.includes(id);
  const divePartyAt = arena.diveParties.findIndex(party => party.members.includes(id));
  const flags = rosterCardFlags(arena, id);
  const marks: RosterMarkModel[] = [];
  if (inParty) marks.push({ kind: 'arena', text: t('guild.arenaParty') });
  if (divePartyAt >= 0) marks.push({ kind: 'diveParty', text: t('guild.divePartyName', { n: divePartyAt + 1 }) });
  if (diving) marks.push({ kind: 'diving', text: t('guild.diving') });
  if (stranded) {
    marks.push({
      kind: 'stranded',
      text: t('guild.stranded', {
        floorText: dungeonFloorText(stranded.dungeon, stranded.floor),
        left: stranded.left,
      }),
    });
  }
  if (downed) marks.push({ kind: 'downed', text: t('guild.downedMark', { n: restLeft }) });
  if (retired) marks.push({ kind: 'retired', text: t('guild.retired') });
  if (arena.teachers.includes(id)) marks.push({ kind: 'teacher', text: t('guild.teacher') });
  else if (apprenticeOf(arena, id) !== null) marks.push({ kind: 'apprentice', text: t('guild.apprentice') });
  if (flags.canEquip) marks.push({ kind: 'equipReady', text: t('guild.equipReady') });
  if (flags.canRetire) marks.push({ kind: 'retireReady', text: t('guild.retireReady') });
  const path = memberLevelProgress(arena, id);
  const reviveReason =
    downed && arena.materials < WIPE_TUNE.reviveMaterials
      ? shortageReason({ materials: { have: arena.materials, need: WIPE_TUNE.reviveMaterials } })
      : null;
  const dismissDisabled =
    arena.roster.length <= 1 || diving || stranded !== null || (inParty && arena.arenaParty.members.length <= 1);
  const dismissReason = !dismissDisabled
    ? null
    : arena.roster.length <= 1
      ? t('reason.rosterLast')
      : diving
        ? t('reason.dismissDiving')
        : stranded !== null
          ? t('reason.dismissStranded')
          : t('reason.dismissPartyLast');
  const found = activeInheritanceOf(arena, id);
  return {
    id,
    level: path.level,
    cap: path.cap,
    atPersonalCap: memberAtPersonalCap(arena, id),
    marks,
    inheritance: found ? inheritanceActiveLineText(arena, found) : null,
    revive: downed
      ? {
          label: t('guild.revive', { n: WIPE_TUNE.reviveMaterials }),
          disabled: arena.materials < WIPE_TUNE.reviveMaterials,
          reason: reviveReason,
        }
      : null,
    dismiss: {
      label: t('guild.dismiss'),
      disabled: dismissDisabled,
      reason: dismissReason,
    },
    retire:
      memberAtPersonalCap(arena, id) && !retired
        ? {
            label: t('guild.retire'),
            disabled: diving,
            reason: diving ? t('reason.retireDiving') : null,
          }
        : null,
    makeTeacher:
      teacherEligible(arena, id) && !arena.teachers.includes(id) && apprenticeOf(arena, id) === null
        ? { label: t('guild.makeTeacher') }
        : null,
  };
}

// The detail panel's choices: the member's level against the guild's and its own cap, the pace it grows at, how far its
// experience has come, its numbers, the skills it holds and the ones still to come, and the conditions it carries. A
// learned skill keeps its one-line effect; a skill still to come keeps only its rank's conquest count. A scout waiting
// at the desk carries the same detail before hiring, with the hire button in place of the experience band.
export function rosterDetailModel(
  arena: GuildProgress,
  id: string,
  selectedSkill: ActionKind | null,
  opponentCount: number,
): RosterDetailModel | null {
  const member = memberDef(arena, id);
  if (member) {
    const path = memberLevelProgress(arena, id);
    const kind = memberGrowth(arena, id);
    const personalCap = memberPersonalCapOf(arena, id);
    return detailModelFrom(arena, {
      member,
      rank: memberRank(arena, id),
      level: path.level,
      cap: path.cap,
      guildCap: guildLevelCap(arena.conquered.length),
      personalCap,
      atPersonalCap: memberAtPersonalCap(arena, id),
      growth: kind,
      expInto: path.into,
      expNeed: path.need,
      expAtCap: path.atCap,
      expRatio: path.need > 0 ? Math.max(0, Math.min(1, path.into / path.need)) : 1,
      equipment: memberEquipmentSlots(arena, member),
      equipmentBonus: memberEquipmentBonus(arena, id),
      selectedSkill,
      opponentCount,
      preHire: false,
      hire: null,
    });
  }
  const candidate = arena.scouts.find(scout => scout.id === id);
  if (!candidate) return null;
  const scout = scoutMember(candidate);
  const rank = masteryRankCap(arena.conquered.length);
  const guildCap = guildLevelCap(arena.conquered.length);
  const personalCap = candidate.growthCap;
  const cap = Math.min(guildCap, personalCap);
  const path = levelProgress(experienceForLevel(candidate.level), cap);
  const full = rosterFull(arena);
  const hire: RosterHireModel = {
    label: t('guild.scoutHire'),
    disabled: full || arena.money < candidate.price,
    reason: shortageReason({
      money: { have: arena.money, need: candidate.price },
      roster: { count: arena.roster.length, cap: rosterCap(arena) },
    }),
  };
  return detailModelFrom(arena, {
    member: scout,
    rank,
    level: path.level,
    cap: path.cap,
    guildCap,
    personalCap,
    atPersonalCap: path.level >= personalCap,
    growth: candidate.growthKind,
    expInto: path.into,
    expNeed: path.need,
    expAtCap: path.atCap,
    expRatio: path.need > 0 ? Math.max(0, Math.min(1, path.into / path.need)) : 1,
    equipment: null,
    equipmentBonus: null,
    selectedSkill,
    opponentCount,
    preHire: true,
    hire,
  });
}

interface RosterDetailInput {
  member: GuildMember;
  rank: number;
  level: number;
  cap: number;
  guildCap: number;
  personalCap: number;
  atPersonalCap: boolean;
  growth: GrowthKind;
  expInto: number;
  expNeed: number;
  expAtCap: boolean;
  expRatio: number;
  equipment: RosterEquipmentSlotModel[] | null;
  equipmentBonus: EquipmentBonus | null;
  selectedSkill: ActionKind | null;
  opponentCount: number;
  preHire: boolean;
  hire: RosterHireModel | null;
}

// The warehouse items that fit one of the member's slots and its class, in warehouse order. The detail's slot list
// and the card's equip mark both read this.
function warehouseItemsFor(arena: GuildProgress, member: GuildMember, slot: EquipmentSlot): EquipmentItem[] {
  return [...new Set(arena.warehouse)].flatMap(id => {
    const item = equipmentItem(id);
    return item && item.slot === slot && itemUsableBy(item, member.classKind) ? [item] : [];
  });
}

// A member's three equipment slots: what each holds and the warehouse items that fit it.
function memberEquipmentSlots(arena: GuildProgress, member: GuildMember): RosterEquipmentSlotModel[] {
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

function detailModelFrom(arena: GuildProgress, input: RosterDetailInput): RosterDetailModel {
  const { member, rank, level, growth, opponentCount } = input;
  const skills = skillActions(memberActions(guildParts(arena), member, rank)).map(action => ({
    action,
    name: t(`action.${action}`),
    effect: describeAction(action, opponentCount || undefined),
  }));
  const chosen = skills.find(skill => skill.action === input.selectedSkill) ?? null;
  const found = activeInheritanceOf(arena, member.id);
  const future: RosterFutureSkillModel[] = [];
  const ranks = [...new Set((member.mastery ?? []).map(step => step.rank).filter(at => at > rank))].sort(
    (a, b) => a - b,
  );
  for (const rankAt of ranks) {
    const conquests = conquestsUntilRank(arena.conquered.length, rankAt);
    const count = newMasteryActions(member, rankAt - 1, rankAt).length;
    for (let index = 0; index < count; index++) future.push({ rank: rankAt, conquests });
  }
  return {
    id: member.id,
    name: memberNameText(member),
    face: member.face,
    faceColor: member.faceColor,
    classKind: member.classKind,
    level,
    cap: input.cap,
    personalCap: input.personalCap,
    atPersonalCap: input.atPersonalCap,
    growth,
    growthName: t(`growth.${growth}`),
    aptitude: aptitudeMarkModels(member.aptitude),
    personalCapBelowGuild: input.personalCap < input.guildCap,
    expInto: input.expInto,
    expNeed: input.expNeed,
    expAtCap: input.expAtCap,
    expRatio: input.expRatio,
    stats: memberStatRowsFor(
      member.classKind,
      level,
      rank,
      growth,
      member.aptitude ?? zeroAptitude(),
      input.equipmentBonus ?? undefined,
      member.inheritance?.ability,
    ),
    equipment: input.equipment,
    skills,
    selected: chosen?.action ?? null,
    effect: chosen?.effect ?? null,
    conditions: memberConditionKinds(member).map(condition => ({
      kind: condition,
      name: t(`condition.${condition}`),
      hint: describeCondition(makeCondition(condition, { kind: 'nearestEnemy' })),
    })),
    inheritance: {
      progress: found ? inheritanceProgressText(found.active) : null,
      what: found ? inheritanceWhatLabel(arena, found) : null,
      received: receivedInheritanceRows(member),
    },
    future,
    preHire: input.preHire,
    hire: input.hire,
  };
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

export function memberMeta(
  arena: GuildProgress,
  member: GuildMember,
  row: Row = member.row,
  withTemperament = true,
): string {
  const rank = memberRank(arena, member.id);
  const parts = [
    t(`class.${member.classKind}`),
    t(`row.${row}`),
    t('guild.slotCount', { n: memberSlotsFor(guildParts(arena), member, rank) }),
  ];
  if (withTemperament) parts.splice(2, 0, t(`temperament.${member.temperament}`));
  return parts.join(t('guild.metaSep'));
}

// The attributes a member may cast: only a mage names them.
export function memberElementChoices(member: GuildMember): readonly Element[] {
  return member.classKind === 'mage' ? memberElements(member) : [];
}

// The panel's numbers with their names and one-line hints, in the order the table draws them.
function memberStatRowsFor(
  classKind: GuildMember['classKind'],
  level: number,
  rank: number,
  growth: GrowthKind,
  aptitude: Partial<MemberAptitude>,
  equipmentBonus?: EquipmentBonus,
  inheritance?: Partial<MemberAptitude>,
): RosterStatModel[] {
  const base = statValuesFor(classKind, level, rank, growth, aptitude, undefined, inheritance);
  const values = equipmentBonus
    ? statValuesFor(classKind, level, rank, growth, aptitude, equipmentBonus, inheritance)
    : base;
  const changed = (before: number, after: number): number | null => (before === after ? null : before);
  const rows: RosterStatModel[] = [
    {
      key: 'hp',
      label: t('guild.stat.hp'),
      value: values.hp,
      before: changed(base.hp, values.hp),
      hint: t('guild.statHint.hp'),
    },
    {
      key: 'atk',
      label: t('guild.stat.atk'),
      value: values.atk,
      before: changed(base.atk, values.atk),
      hint: t('guild.statHint.atk'),
    },
    {
      key: 'def',
      label: t('guild.stat.def'),
      value: values.def,
      before: changed(base.def, values.def),
      hint: t('guild.statHint.def'),
    },
    {
      key: 'speed',
      label: t('guild.stat.speed'),
      value: values.speed,
      before: changed(base.speed, values.speed),
      hint: t('guild.statHint.speed'),
    },
  ];
  if (values.mp > 0)
    rows.push({
      key: 'mp',
      label: t('guild.stat.mp'),
      value: values.mp,
      before: null,
      hint: t('guild.statHint.mp'),
    });
  else
    rows.push({
      key: 'spirit',
      label: t('guild.stat.spirit'),
      value: values.spirit,
      before: null,
      hint: t('guild.statHint.spirit'),
    });
  return rows;
}

function statValuesFor(
  classKind: GuildMember['classKind'],
  level: number,
  rank: number,
  growth: GrowthKind,
  aptitude: Partial<MemberAptitude>,
  equipment?: Partial<EquipmentBonus>,
  inheritance?: Partial<MemberAptitude>,
): {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  spirit: number;
} {
  const stats = memberStats(classKind, level, rank, undefined, growth, equipment, aptitude, inheritance);
  return {
    hp: Math.round(stats.maxHp),
    atk: Math.round(stats.atk),
    def: Math.round(stats.def),
    speed: Math.round(stats.speed),
    mp: stats.maxMp,
    spirit: stats.maxSpirit,
  };
}

// A member's values with its class growth at the member's own level and pace and its own mastery gain, as a match sends
// them. The panel shows them as whole numbers; the battle keeps the raw attack and defence they round from.
export function memberStatValues(
  arena: GuildProgress,
  member: GuildMember,
): {
  hp: number;
  atk: number;
  def: number;
  speed: number;
  mp: number;
  spirit: number;
} {
  return statValuesFor(
    member.classKind,
    memberLevel(arena, member.id),
    memberRank(arena, member.id),
    memberGrowth(arena, member.id),
    member.aptitude ?? zeroAptitude(),
    memberEquipmentBonus(arena, member.id),
    member.inheritance?.ability,
  );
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
