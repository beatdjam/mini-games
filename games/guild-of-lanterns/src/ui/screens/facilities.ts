// The facilities tab: the barracks, the war room and the training hall with their stage, their numbers and the next
// stage's price, and the training hall's places for a teacher and an apprentice. The choices are pure models; the draw
// functions below make the DOM from them. Everything here is provisional (仮).
import { el, t } from '@engine/core/index.ts';
import {
  FACILITY_TUNE,
  INHERITANCE_TUNE,
  type FacilityKind,
  type FacilityStageCost,
  type InheritanceKind,
} from '../../data/guild.ts';
import type { ActionKind } from '../../data/gambits.ts';
import {
  apprenticeOf,
  appointTeacher,
  buildFacility,
  facilityCost,
  facilityStage,
  inheritanceAbilityPct,
  inheritanceBlock,
  inheritanceSkillChoices,
  memberDef,
  partyGroupCap,
  readyMemberIds,
  removeApprentice,
  removeTeacher,
  rosterCap,
  startInheritance,
  teacherCap,
  teacherEligible,
  trainingHallOpen,
  type GuildProgress,
  type InheritanceBlock,
} from '../../logic/arena.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { activeInheritanceOf, inheritanceAbilityValue, inheritanceActiveLineText } from '../inheritance.ts';
import { memberNameText } from '../members.ts';
import { reasonNode, shortageDungeonLink, shortageReason } from '../reasons.ts';
import { rosterDetailElement, type RosterRenderOptions } from './roster.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

const FACILITY_KINDS: readonly FacilityKind[] = ['barracks', 'warRoom', 'training'];

// The facility whose places the picker is choosing for, or null while every place stays closed. Once an apprentice is
// picked, the picker becomes the board that chooses what the teacher passes on.
type FacilityPicker =
  | { kind: 'teacher'; index: number }
  | { kind: 'apprentice'; index: number }
  | { kind: 'inheritance'; index: number; apprenticeId: string };
let facilityPicker: FacilityPicker | null = null;

const INHERITANCE_REASONS: Record<InheritanceBlock, string> = {
  teacherFull: 'reason.inheritanceTeacherFull',
  alreadyReceived: 'reason.inheritanceReceived',
  apprenticeFull: 'reason.inheritanceApprenticeFull',
  noSkill: 'reason.inheritanceNoSkill',
};

export interface FacilityCostModel {
  money: number;
  materials: number;
}

export interface FacilityCardModel {
  kind: FacilityKind;
  name: string;
  stage: string;
  effect: string;
  gain: string | null;
  cost: FacilityCostModel | null;
  button: string | null;
  buildable: boolean;
  reason: string | null;
}

export interface FacilitySlotModel {
  index: number;
  teacherId: string | null;
  teacherName: string;
  apprenticeId: string | null;
  apprenticeName: string;
  apprenticeDisabled: boolean;
}

// The cards' choices: how far each facility stands, what it holds now, and what the next stage asks. The training
// hall has no card until its unlock opens it.
export function facilityCards(progress: GuildProgress): FacilityCardModel[] {
  return FACILITY_KINDS.filter(kind => kind !== 'training' || trainingHallOpen(progress)).map(kind => {
    const stage = facilityStage(progress, kind);
    const cost = facilityCost(progress, kind);
    return {
      kind,
      name: t(`guild.facility.${kind}`),
      stage: t('guild.facilityStage', { n: stage, max: FACILITY_TUNE[kind].costs.length }),
      effect:
        kind === 'barracks'
          ? t('guild.facilityRoster', { n: rosterCap(progress) })
          : kind === 'warRoom'
            ? t('guild.facilityParties', { n: partyGroupCap(progress) })
            : t('guild.facilityTeachers', { n: teacherCap(progress) }),
      gain:
        kind === 'warRoom' && cost ? t('guild.facilityPartiesNext', { n: FACILITY_TUNE.warRoom.placesPerStage }) : null,
      cost: cost ? { money: cost.money, materials: cost.materials } : null,
      button: cost ? t(stage === 0 ? 'guild.facilityBuild' : 'guild.facilityExtend') : null,
      buildable: cost ? payable(progress, cost) : false,
      reason: cost
        ? shortageReason({
            money: { have: progress.money, need: cost.money },
            materials: { have: progress.materials, need: cost.materials },
          })
        : null,
    };
  });
}

// The training hall's places, one row for each teacher place at the current stage. A place without a teacher leaves
// its apprentice's place closed.
export function facilitySlots(progress: GuildProgress): FacilitySlotModel[] {
  const slots: FacilitySlotModel[] = [];
  for (let index = 0; index < teacherCap(progress); index++) {
    const teacherId = progress.teachers[index] ?? null;
    const apprenticeId = teacherId ? (progress.apprentices[teacherId] ?? null) : null;
    slots.push({
      index,
      teacherId,
      teacherName: teacherId ? memberName(progress, teacherId) : t('guild.facilityEmpty'),
      apprenticeId,
      apprenticeName: apprenticeId ? memberName(progress, apprenticeId) : t('guild.facilityEmpty'),
      apprenticeDisabled: teacherId === null,
    });
  }
  return slots;
}

// The members a teacher place may take: at their own cap or retired, not already teaching, and not apprenticed.
export function facilityTeacherChoices(progress: GuildProgress): string[] {
  return progress.roster.filter(
    id => teacherEligible(progress, id) && !progress.teachers.includes(id) && apprenticeOf(progress, id) === null,
  );
}

// The members a teacher's apprentice place may take: the members ready to go out.
export function facilityApprenticeChoices(progress: GuildProgress, teacherId: string | null): string[] {
  if (!teacherId) return [];
  return readyMemberIds(progress).filter(id => id !== teacherId);
}

export function renderFacilities(options: RosterRenderOptions = { opponentCount: 0 }): void {
  const arena = guildArena();
  const box = $('glFacilityCards');
  box.replaceChildren();
  const notice = facilityBuiltNotice;
  facilityBuiltNotice = null;
  for (const card of facilityCards(arena)) {
    box.append(facilityCard(card, arena, notice?.kind === card.kind ? notice.text : null));
  }
  const panel = $('glFacilities');
  panel.querySelector('.roster-detail')?.remove();
  const detail = rosterDetailElement(options.opponentCount);
  if (detail) panel.append(detail);
}

function facilityCard(card: FacilityCardModel, arena: GuildProgress, builtNotice: string | null): HTMLElement {
  const item = document.createElement('article');
  item.className = 'facility-card gl-panel';
  item.dataset.facility = card.kind;
  const head = document.createElement('div');
  head.className = 'facility-head';
  const name = document.createElement('h3');
  name.className = 'facility-name';
  name.textContent = card.name;
  const stage = document.createElement('span');
  stage.className = 'facility-stage';
  stage.textContent = card.stage;
  head.append(name, stage);
  const effect = document.createElement('span');
  effect.className = 'facility-effect';
  effect.textContent = card.effect;
  item.append(head, effect);
  if (builtNotice) {
    const notice = document.createElement('span');
    notice.className = 'facility-built';
    notice.dataset.role = 'built-notice';
    notice.setAttribute('role', 'status');
    notice.textContent = builtNotice;
    item.append(notice);
  }
  if (card.gain) {
    const gain = document.createElement('span');
    gain.className = 'facility-gain';
    gain.textContent = card.gain;
    item.append(gain);
  }
  const foot = document.createElement('div');
  foot.className = 'facility-foot';
  if (card.cost) {
    const cost = document.createElement('span');
    cost.className = 'facility-cost';
    const money = document.createElement('span');
    money.className = 'facility-cost-money';
    money.textContent = t('dive.money', { n: card.cost.money });
    const materials = document.createElement('span');
    materials.className = 'facility-cost-materials';
    materials.textContent = t('dive.materials', { n: card.cost.materials });
    cost.append(money, materials);
    foot.append(cost);
  } else {
    const top = document.createElement('span');
    top.className = 'facility-max';
    top.textContent = t('guild.facilityMax');
    foot.append(top);
  }
  if (card.button) {
    const action = document.createElement('div');
    action.className = 'facility-action';
    const build = document.createElement('button');
    build.type = 'button';
    build.className = 'facility-build gl-btn';
    build.dataset.facilityBuild = card.kind;
    build.textContent = card.button;
    build.disabled = !card.buildable;
    action.append(build);
    const link = card.cost
      ? shortageDungeonLink(arena, {
          money: { have: arena.money, need: card.cost.money },
          materials: { have: arena.materials, need: card.cost.materials },
        })
      : null;
    const reason = reasonNode(card.reason, link);
    if (reason) action.append(reason);
    foot.append(action);
  }
  item.append(foot);
  if (card.kind === 'training') item.append(facilityPlaces(arena));
  return item;
}

// The training hall's rows: the teacher's place and the apprentice's, and the picker under the place just pressed.
function facilityPlaces(arena: GuildProgress): HTMLElement {
  const box = document.createElement('div');
  box.className = 'facility-places';
  for (const slot of facilitySlots(arena)) {
    const row = document.createElement('div');
    row.className = 'facility-place';
    row.dataset.facilitySlot = String(slot.index);
    row.append(
      placeButton('teacher', slot.index, slot.teacherId, slot.teacherName, false, null),
      placeButton(
        'apprentice',
        slot.index,
        slot.apprenticeId,
        slot.apprenticeName,
        slot.apprenticeDisabled,
        slot.apprenticeDisabled ? t('reason.noTeacher') : null,
      ),
    );
    const found = slot.teacherId ? activeInheritanceOf(arena, slot.teacherId) : null;
    if (found) {
      const line = document.createElement('span');
      line.className = 'facility-place-inheritance';
      line.dataset.facilityInheritance = String(slot.index);
      line.textContent = inheritanceActiveLineText(arena, found);
      row.append(line);
    }
    if (facilityPicker?.index === slot.index) {
      row.append(
        facilityPicker.kind === 'inheritance'
          ? inheritanceBoard(arena, facilityPicker)
          : placePicker(arena, facilityPicker),
      );
    }
    box.append(row);
  }
  return box;
}

function placeButton(
  kind: 'teacher' | 'apprentice',
  index: number,
  id: string | null,
  name: string,
  disabled: boolean,
  reasonText: string | null,
): HTMLElement {
  const cell = document.createElement('div');
  cell.className = 'facility-place-cell';
  const place = document.createElement('div');
  place.className = `facility-place-button facility-place-${kind}`;
  place.dataset[`facility${kind === 'teacher' ? 'Teacher' : 'Apprentice'}`] = String(index);
  if (id) place.classList.add('filled');
  if (disabled) place.classList.add('disabled');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'facility-place-toggle';
  toggle.disabled = disabled;
  const label = document.createElement('span');
  label.className = 'facility-place-label';
  label.textContent = t(kind === 'teacher' ? 'guild.teacher' : 'guild.apprentice');
  toggle.append(label);
  if (id) {
    const value = document.createElement('button');
    value.type = 'button';
    value.className = 'facility-place-name';
    value.dataset.facilityOpenMember = id;
    value.textContent = name;
    place.append(toggle, value);
  } else {
    const value = document.createElement('span');
    value.className = 'facility-place-name';
    value.textContent = name;
    place.append(toggle, value);
  }
  cell.append(place);
  const reason = reasonNode(
    reasonText,
    reasonText && kind === 'apprentice' ? { kind: 'teacherSlot', slot: index } : null,
  );
  if (reason) cell.append(reason);
  return cell;
}

// The picker for one place: the members who may take it, and the way to empty it when it holds someone.
function placePicker(arena: GuildProgress, picker: { kind: 'teacher' | 'apprentice'; index: number }): HTMLElement {
  const box = document.createElement('div');
  box.className = 'facility-picker';
  const teacherId = arena.teachers[picker.index] ?? null;
  const choices =
    picker.kind === 'teacher' ? facilityTeacherChoices(arena) : facilityApprenticeChoices(arena, teacherId);
  for (const id of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'facility-pick';
    button.dataset[`facilityPick${picker.kind === 'teacher' ? 'Teacher' : 'Apprentice'}`] = id;
    button.dataset.facilitySlot = String(picker.index);
    button.textContent = memberName(arena, id);
    box.append(button);
  }
  const held = picker.kind === 'teacher' ? teacherId : teacherId ? arena.apprentices[teacherId] : null;
  if (held) {
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'facility-clear';
    clear.dataset[`facilityClear${picker.kind === 'teacher' ? 'Teacher' : 'Apprentice'}`] = '';
    clear.dataset.facilitySlot = String(picker.index);
    clear.textContent = t('guild.facilityRemove');
    box.append(clear);
  }
  return box;
}

// The board that chooses what a teacher passes to the picked apprentice: the ability and its percentages, each skill
// the teacher knows, and the teacher's condition. Offers that cannot be chosen stay visible with their reason.
function inheritanceBoard(
  arena: GuildProgress,
  picker: { kind: 'inheritance'; index: number; apprenticeId: string },
): HTMLElement {
  const box = document.createElement('div');
  box.className = 'facility-picker facility-inheritance-board';
  box.dataset.facilitySlot = String(picker.index);
  box.dataset.facilityInheritApprentice = picker.apprenticeId;
  const teacherId = arena.teachers[picker.index] ?? null;
  const teacher = teacherId ? memberDef(arena, teacherId) : undefined;
  if (!teacherId || !teacher) return box;
  const title = document.createElement('span');
  title.className = 'facility-inheritance-title';
  title.textContent = t('guild.inheritance.choose');
  box.append(title);
  for (const kind of INHERITANCE_TUNE.kinds) {
    const block = inheritanceBlock(arena, teacherId, picker.apprenticeId, kind);
    if (kind === 'skill' && !block) {
      for (const action of inheritanceSkillChoices(arena, teacherId, picker.apprenticeId)) {
        const button = inheritanceButton(
          picker.index,
          kind,
          action,
          t('guild.inheritance.kind.skill'),
          t(`action.${action}`),
        );
        box.append(button);
      }
      continue;
    }
    const option = document.createElement('div');
    option.className = 'facility-inherit-option';
    const value =
      kind === 'ability'
        ? inheritanceAbilityValue(inheritanceAbilityPct(arena, teacherId))
        : kind === 'skill'
          ? (() => {
              const first = inheritanceSkillChoices(arena, teacherId, picker.apprenticeId)[0];
              return first ? t(`action.${first}`) : '';
            })()
          : t(`condition.${teacher.condition}`);
    const label = t(`guild.inheritance.kind.${kind}`);
    const button = inheritanceButton(picker.index, kind, undefined, label, value, block !== null);
    option.append(button);
    const reason = reasonNode(block ? t(INHERITANCE_REASONS[block]) : null);
    if (reason) option.append(reason);
    box.append(option);
  }
  return box;
}

function inheritanceButton(
  index: number,
  kind: InheritanceKind,
  action: ActionKind | undefined,
  kindLabel: string,
  value: string,
  disabled = false,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'facility-inherit-button';
  button.dataset.facilityInheritKind = kind;
  button.dataset.facilitySlot = String(index);
  if (action) button.dataset.facilityInheritSkill = action;
  if (value) {
    button.textContent = t('guild.inheritance.boardOption', { kind: kindLabel, value });
  } else {
    button.textContent = kindLabel;
  }
  button.disabled = disabled;
  return button;
}

function memberName(progress: GuildProgress, id: string): string {
  const member = memberDef(progress, id);
  return member ? memberNameText(member) : '';
}

function payable(progress: GuildProgress, cost: FacilityStageCost): boolean {
  return progress.money >= cost.money && progress.materials >= cost.materials;
}

// The line on the card just built or extended, shown until the facilities tab draws again.
let facilityBuiltNotice: { kind: FacilityKind; text: string } | null = null;

// Build or extend a facility, then draw the cards and the purse again.
export function buildGuildFacility(kind: FacilityKind, refresh: () => void): void {
  const arena = guildArena();
  if (!buildFacility(arena, kind)) return;
  if (kind === 'training') arena.trainingNoticeSeen = true;
  const card = facilityCards(arena).find(entry => entry.kind === kind);
  if (card) {
    facilityBuiltNotice = {
      kind,
      text: t('guild.facilityBuilt', { name: card.name, effect: card.effect }),
    };
  } else {
    facilityBuiltNotice = null;
  }
  writeGuildProgress(arena);
  facilityPicker = null;
  refresh();
}

// Open or close the picker of one place.
export function toggleFacilityPicker(kind: 'teacher' | 'apprentice', index: number, refresh: () => void): void {
  const same = facilityPicker?.kind === kind && facilityPicker.index === index;
  facilityPicker = same ? null : { kind, index };
  refresh();
}

// Open one teacher place's picker from the reason beside its apprentice place.
export function openFacilityTeacherPicker(index: number, refresh: () => void): void {
  if (facilityPicker?.kind === 'teacher' && facilityPicker.index === index) return;
  facilityPicker = { kind: 'teacher', index };
  refresh();
}

// Make a member from a roster card a teacher when the training hall stands and holds an open place; otherwise the
// caller shows the training hall's card on the facilities tab.
export function makeTeacherFromRoster(id: string, refresh: () => void): 'teacher' | 'training' | null {
  const arena = guildArena();
  if (!teacherEligible(arena, id) || arena.teachers.includes(id) || apprenticeOf(arena, id) !== null) return null;
  if (arena.trainingStage > 0 && arena.teachers.length < teacherCap(arena)) {
    chooseFacilityTeacher(arena.teachers.length, id, refresh);
    return 'teacher';
  }
  facilityPicker = null;
  return 'training';
}

// Put a member at a teacher place, replacing the teacher already there.
export function chooseFacilityTeacher(index: number, id: string, refresh: () => void): void {
  const arena = guildArena();
  const current = arena.teachers[index] ?? null;
  if (!teacherEligible(arena, id)) return;
  if (arena.teachers.includes(id) || apprenticeOf(arena, id) !== null) return;
  if (!current && arena.teachers.length >= teacherCap(arena)) return;
  if (current) removeTeacher(arena, current);
  if (!appointTeacher(arena, id)) return;
  writeGuildProgress(arena);
  facilityPicker = null;
  refresh();
}

// Pick a member for the teacher's apprentice place, then open the board that chooses what the teacher passes on.
export function chooseFacilityApprentice(index: number, id: string, refresh: () => void): void {
  const arena = guildArena();
  const teacherId = arena.teachers[index] ?? null;
  if (!teacherId) return;
  if (!readyMemberIds(arena).includes(id)) return;
  facilityPicker = { kind: 'inheritance', index, apprenticeId: id };
  refresh();
}

// Start the inheritance with the picked apprentice and the chosen kind (and skill): the teacher takes the member as
// its apprentice and the progress starts at no stage and no rounds.
export function chooseFacilityInheritance(
  index: number,
  apprenticeId: string,
  kind: InheritanceKind,
  action: ActionKind | undefined,
  refresh: () => void,
): void {
  const arena = guildArena();
  const teacherId = arena.teachers[index] ?? null;
  if (!teacherId) return;
  if (inheritanceBlock(arena, teacherId, apprenticeId, kind) !== null) return;
  if (kind === 'skill') {
    if (!action || !inheritanceSkillChoices(arena, teacherId, apprenticeId).includes(action)) return;
  }
  const current = arena.apprentices[teacherId] ?? null;
  if (current && current !== apprenticeId) removeApprentice(arena, teacherId);
  if (!startInheritance(arena, teacherId, apprenticeId, kind, action)) return;
  writeGuildProgress(arena);
  facilityPicker = null;
  refresh();
}

// Empty a teacher place; its apprentice leaves with it.
export function clearFacilityTeacher(index: number, refresh: () => void): void {
  const arena = guildArena();
  const id = arena.teachers[index] ?? null;
  if (!id || !removeTeacher(arena, id)) return;
  writeGuildProgress(arena);
  facilityPicker = null;
  refresh();
}

// Empty a teacher's apprentice place.
export function clearFacilityApprentice(index: number, refresh: () => void): void {
  const arena = guildArena();
  const teacherId = arena.teachers[index] ?? null;
  if (!teacherId || !removeApprentice(arena, teacherId)) return;
  writeGuildProgress(arena);
  facilityPicker = null;
  refresh();
}
