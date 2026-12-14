// The guild's roster tab: the deployed members in their seats, the bench below them, and each card's deploy or revive
// button. A card keeps only the face, name, class, level and state; a press on its face or name opens the detail panel
// with the numbers, growth, experience, skills and conditions. The choices are pure models; the draw functions below
// make the DOM from them.
import { el, t } from '@engine/core/index.ts';
import { WIPE_TUNE } from '../../data/dive.ts';
import { ELEMENTS } from '../../data/elements.ts';
import type { ActionKind, ConditionKind } from '../../data/gambits.ts';
import type { GrowthKind } from '../../data/growth.ts';
import { BACK_SEATS, FRONT_SEATS, memberConditionKinds, memberElements, type GuildMember } from '../../data/roster.ts';
import type { Element, Row, Seat } from '../../data/types.ts';
import {
  apprenticeOf,
  deployedMembers,
  dismissMember,
  divingMemberIds,
  guildParts,
  memberActions,
  memberAtPersonalCap,
  memberDef,
  memberGrowth,
  memberLevel,
  memberLevelProgress,
  memberPersonalCapOf,
  memberRank,
  memberSeat,
  memberSlotsFor,
  normalizeFormation,
  partySeats,
  retireMember,
  reviveMember,
  seatMoveAllowed,
  seatedMembers,
  setMemberSeat,
  type GuildProgress,
} from '../../logic/arena.ts';
import { elementOfAction } from '../../logic/elements.ts';
import { conquestsUntilRank, newMasteryActions } from '../../logic/mastery.ts';
import { memberStats } from '../../logic/memberStats.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { describeAction, describeCondition } from '../describe.ts';
import { elementChip } from '../elementHints.ts';
import { skillActions } from '../parts/chips.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import { memberNameText, memberPortraitUrl } from '../members.ts';
import { makeCondition } from '../save.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The seat the roster is moving from, or null when nothing is chosen. A member's card starts the choice; a second seat
// ends it with the board's move or swap.
let selectedRosterSeat: number | null = null;

// The member whose detail panel is open, and the skill whose effect line it shows. Both drop when the panel closes.
let detailMemberId: string | null = null;
let detailSkill: ActionKind | null = null;

export type RosterCardState = 'deployed' | 'bench' | 'stranded' | 'downed' | 'retired';
export type RosterRole = 'teacher' | 'apprentice';

export interface RosterToggleModel {
  label: string;
  disabled: boolean;
  primary: boolean;
}

export interface RosterActionModel {
  label: string;
  disabled: boolean;
}

export interface RosterReviveModel {
  label: string;
  disabled: boolean;
}

export interface RosterStateLineModel {
  text: string;
  downed: boolean;
}

export interface RosterCardModel {
  id: string;
  state: RosterCardState;
  inParty: boolean;
  dimmed: boolean;
  role: RosterRole | null;
  level: number;
  cap: number;
  atPersonalCap: boolean;
  toggle: RosterToggleModel;
  revive: RosterReviveModel | null;
  dismiss: RosterActionModel;
  retire: RosterActionModel | null;
  fullReason: string | null;
  stateLine: RosterStateLineModel | null;
}

// What a seat's cell does on a press: select its member, keep as the selected seat, take the selected member, or refuse.
export type RosterSeatPick = 'select' | 'own' | 'open' | 'blocked' | 'idle';

export interface RosterSeatModel {
  seat: number;
  card: RosterCardModel | null;
  selected: boolean;
  pick: RosterSeatPick;
}

export interface RosterSeatRowModel {
  row: Row;
  label: string;
  seats: RosterSeatModel[];
}

export interface RosterModel {
  rows: RosterSeatRowModel[];
  bench: RosterCardModel[];
}

export interface RosterStatModel {
  key: string;
  label: string;
  value: number;
  hint: string;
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

// The detail panel's content: the member's level against its caps, its growth, its experience band, its numbers, the
// skills it holds and the ones still to come, and the conditions it carries.
export interface RosterDetailModel {
  id: string;
  name: string;
  classKind: GuildMember['classKind'];
  level: number;
  cap: number;
  personalCap: number;
  atPersonalCap: boolean;
  growth: GrowthKind;
  growthName: string;
  expInto: number;
  expNeed: number;
  expAtCap: boolean;
  expRatio: number;
  stats: RosterStatModel[];
  skills: RosterSkillModel[];
  selected: ActionKind | null;
  effect: string | null;
  conditions: RosterConditionModel[];
  future: RosterFutureSkillModel[];
}

// What the draw needs from the build screen: how many opponents the skills' effect lines name.
export interface RosterRenderOptions {
  opponentCount: number;
}

// The roster's choices: who sits in each front and back seat, the bench in the guild's order, and each card's state and
// buttons. A selected seat marks the move it would make from there: an open seat, a swap, or a refused one.
export function rosterModel(arena: GuildProgress, selectedSeat: number | null = null): RosterModel {
  const seated = seatedMembers(arena);
  const moving = seated.find(item => memberSeat(arena, item.id) === selectedSeat) ?? null;
  const rows = (['front', 'back'] as const).map(row => ({
    row,
    label: t(`row.${row}`),
    seats: (row === 'front' ? FRONT_SEATS : BACK_SEATS).map(seat => {
      const member = seated.find(item => memberSeat(arena, item.id) === seat);
      const pick: RosterSeatPick = !moving
        ? member
          ? 'select'
          : 'idle'
        : seat === selectedSeat
          ? 'own'
          : seatMoveAllowed(arena, moving.id, seat)
            ? 'open'
            : 'blocked';
      return {
        seat,
        card: member ? rosterCardModel(arena, member.id, true) : null,
        selected: moving !== null && seat === selectedSeat,
        pick,
      };
    }),
  }));
  const inParty = new Set(arena.party);
  const bench = arena.roster
    .filter(id => !inParty.has(id) && memberDef(arena, id))
    .map(id => rosterCardModel(arena, id, false));
  return { rows, bench };
}

// One card's choices: whether it is out, stranded, downed, retired or away, whether it dims, and which buttons it
// carries. A stranded or downed member keeps its seat and shows the mark there.
export function rosterCardModel(arena: GuildProgress, id: string, seated: boolean): RosterCardModel {
  const stranded = arena.stranded[id] ?? null;
  const downed = arena.downed.includes(id);
  const retired = arena.retired.includes(id);
  const role: RosterRole | null = arena.teachers.includes(id)
    ? 'teacher'
    : apprenticeOf(arena, id) !== null
      ? 'apprentice'
      : null;
  const inParty = arena.party.includes(id);
  const partyFull = arena.party.length >= partySeats(arena.cleared);
  const diving = divingMemberIds(arena).includes(id);
  const unavailable = stranded !== null || downed || retired || diving;
  const canDeploy = !inParty && !partyFull && !unavailable && role === null;
  const state: RosterCardState = stranded
    ? 'stranded'
    : downed
      ? 'downed'
      : retired
        ? 'retired'
        : seated
          ? 'deployed'
          : 'bench';
  const label = retired
    ? t('guild.retired')
    : unavailable && inParty
      ? t('guild.undeploy')
      : diving
        ? t('guild.diving')
        : stranded
          ? t('guild.strandedShort')
          : downed
            ? t('guild.downed')
            : inParty
              ? t('guild.undeploy')
              : t('guild.deploy');
  const disabled = role !== null || (!inParty && (partyFull || unavailable));
  const path = memberLevelProgress(arena, id);
  return {
    id,
    state,
    inParty,
    dimmed: !inParty && !canDeploy && role === null,
    role,
    level: path.level,
    cap: path.cap,
    atPersonalCap: memberAtPersonalCap(arena, id),
    toggle: { label, disabled, primary: canDeploy },
    revive: downed
      ? {
          label: t('guild.revive', { n: WIPE_TUNE.reviveMaterials }),
          disabled: arena.materials < WIPE_TUNE.reviveMaterials,
        }
      : null,
    dismiss: {
      label: t('guild.dismiss'),
      disabled: arena.roster.length <= 1 || diving || stranded !== null || (inParty && arena.party.length <= 1),
    },
    retire: memberAtPersonalCap(arena, id) && !retired ? { label: t('guild.retire'), disabled: diving } : null,
    fullReason:
      disabled && !unavailable && role === null ? t('guild.rosterFull', { max: partySeats(arena.cleared) }) : null,
    stateLine: stranded
      ? {
          text: t('guild.stranded', {
            dungeon: t(`dungeon.${stranded.dungeon}`),
            floor: stranded.floor,
            left: stranded.left,
          }),
          downed: false,
        }
      : downed
        ? { text: t('guild.downed'), downed: true }
        : retired
          ? { text: t('guild.retired'), downed: false }
          : diving
            ? { text: t('guild.diving'), downed: false }
            : null,
  };
}

// The detail panel's choices: the member's level against the guild's and its own cap, the pace it grows at, how far its
// experience has come, its numbers, the skills it holds and the ones still to come, and the conditions it carries. A
// learned skill keeps its one-line effect; a skill still to come keeps only its rank's conquest count.
export function rosterDetailModel(
  arena: GuildProgress,
  id: string,
  selectedSkill: ActionKind | null,
  opponentCount: number,
): RosterDetailModel | null {
  const member = memberDef(arena, id);
  if (!member) return null;
  const path = memberLevelProgress(arena, id);
  const kind = memberGrowth(arena, id);
  const rank = memberRank(arena, id);
  const skills = skillActions(memberActions(guildParts(arena), member, rank)).map(action => ({
    action,
    name: t(`action.${action}`),
    effect: describeAction(action, opponentCount || undefined),
  }));
  const chosen = skills.find(skill => skill.action === selectedSkill) ?? null;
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
    id,
    name: memberNameText(member),
    classKind: member.classKind,
    level: path.level,
    cap: path.cap,
    personalCap: memberPersonalCapOf(arena, id),
    atPersonalCap: memberAtPersonalCap(arena, id),
    growth: kind,
    growthName: t(`growth.${kind}`),
    expInto: path.into,
    expNeed: path.need,
    expAtCap: path.atCap,
    expRatio: path.need > 0 ? Math.max(0, Math.min(1, path.into / path.need)) : 1,
    stats: memberStatRows(arena, member),
    skills,
    selected: chosen?.action ?? null,
    effect: chosen?.effect ?? null,
    conditions: memberConditionKinds(member).map(condition => ({
      kind: condition,
      name: t(`condition.${condition}`),
      hint: describeCondition(makeCondition(condition, { kind: 'nearestEnemy' })),
    })),
    future,
  };
}

export function renderRoster(options: RosterRenderOptions): void {
  renderRosterSummary();
  const arena = guildArena();
  // A selection that no longer names a deployed member drops away, as when the member went back to the bench.
  if (
    selectedRosterSeat !== null &&
    !seatedMembers(arena).some(item => memberSeat(arena, item.id) === selectedRosterSeat)
  ) {
    selectedRosterSeat = null;
  }
  const model = rosterModel(arena, selectedRosterSeat);
  // A detail panel whose member has left the guild closes itself.
  if (detailMemberId !== null && !memberDef(arena, detailMemberId)) closeRosterDetail();
  const box = $('glRoster');
  box.replaceChildren();
  box.append(rosterSeats(model, arena));
  const bench = rosterBench(model.bench, arena);
  if (bench) box.append(bench);
  if (detailMemberId !== null) {
    const detail = rosterDetail(arena, detailMemberId, options);
    if (detail) box.append(detail);
  }
}

// The deployed members in the shape the board uses: front seats 1-3 and back seats 4-6, with an empty seat left as a
// dotted slot. A press on a card selects its member; a press on another seat makes the board's move or swap.
function rosterSeats(model: RosterModel, arena: GuildProgress): HTMLElement {
  const area = document.createElement('div');
  area.className = 'roster-seats';
  for (const row of model.rows) {
    const line = document.createElement('div');
    line.className = `roster-seat-row roster-seat-row-${row.row}`;
    const label = document.createElement('span');
    label.className = 'roster-seat-row-label';
    label.textContent = row.label;
    const grid = document.createElement('div');
    grid.className = 'roster-seat-grid';
    for (const seat of row.seats) {
      const cell = document.createElement('div');
      cell.className = 'roster-seat';
      cell.dataset.rosterSeat = String(seat.seat);
      cell.dataset.rosterPick = seat.pick;
      if (seat.selected) cell.classList.add('selected');
      if (seat.pick === 'open') cell.classList.add('open-target');
      if (seat.pick === 'blocked') cell.classList.add('blocked');
      const member = seat.card ? memberDef(arena, seat.card.id) : undefined;
      if (seat.card && member) {
        cell.append(rosterCard(seat.card, member));
      } else {
        cell.classList.add('empty');
        cell.textContent = `${seat.seat} ${t('guild.formation.empty')}`;
      }
      grid.append(cell);
    }
    line.append(label, grid);
    area.append(line);
  }
  return area;
}

// The members left behind below the seats. Only a full party dims them; a member with room to go out stays bright.
// Their cards keep the same toggle.
function rosterBench(bench: readonly RosterCardModel[], arena: GuildProgress): HTMLElement | null {
  const list = document.createElement('div');
  list.className = 'roster-bench-list';
  list.dataset.rosterBench = '';
  for (const card of bench) {
    const member = memberDef(arena, card.id);
    if (member) list.append(rosterCard(card, member));
  }
  if (list.childElementCount === 0) return null;
  const section = document.createElement('section');
  section.className = 'roster-bench';
  section.append(heading(t('guild.bench'), 'roster-bench-title', 'h3'), list);
  return section;
}

// One roster card: the face, name, class and level against the cap, then the member's state and buttons. The face and
// the name open the detail panel; the numbers, skills and conditions wait there. A member at its own growth cap wears
// the cap's hint on its level.
function rosterCard(card: RosterCardModel, member: GuildMember): HTMLElement {
  const item = document.createElement('div');
  item.className = 'roster-member gl-panel';
  item.dataset.rosterMember = member.id;
  if (card.state === 'deployed') item.classList.add('deployed');
  else if (card.dimmed) item.classList.add('benched');
  if (card.state === 'stranded') item.classList.add('stranded');
  if (card.state === 'downed') item.classList.add('downed');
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
      src: memberPortraitUrl(member.id) ?? emblemImage(member.classKind),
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
  if (card.role) {
    const role = document.createElement('span');
    role.className = `roster-role roster-role-${card.role}`;
    role.dataset.role = card.role;
    role.textContent = t(card.role === 'teacher' ? 'guild.teacher' : 'guild.apprentice');
    tags.append(role);
  }
  body.append(head, meta, tags);
  if (card.stateLine) {
    const state = document.createElement('span');
    state.className = card.stateLine.downed ? 'roster-state downed' : 'roster-state';
    state.textContent = card.stateLine.text;
    body.append(state);
  }
  const controls = document.createElement('div');
  controls.className = 'roster-controls';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'roster-toggle';
  button.dataset.member = member.id;
  button.textContent = card.toggle.label;
  button.disabled = card.toggle.disabled;
  if (card.toggle.primary) button.classList.add('primary');
  controls.append(button);
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'roster-dismiss';
  dismiss.dataset.dismiss = member.id;
  dismiss.textContent = card.dismiss.label;
  dismiss.disabled = card.dismiss.disabled;
  controls.append(dismiss);
  if (card.retire) {
    const retire = document.createElement('button');
    retire.type = 'button';
    retire.className = 'roster-retire';
    retire.dataset.retire = member.id;
    retire.textContent = card.retire.label;
    retire.disabled = card.retire.disabled;
    controls.append(retire);
  }
  body.append(controls);
  if (card.revive) {
    const revive = document.createElement('button');
    revive.type = 'button';
    revive.className = 'roster-revive gl-btn';
    revive.dataset.revive = member.id;
    revive.textContent = card.revive.label;
    revive.disabled = card.revive.disabled;
    body.append(revive);
  }
  item.append(portrait, body);
  // The bench still says why its button cannot be pressed, on a hover only.
  if (card.fullReason) item.title = card.fullReason;
  return item;
}

// The detail panel: the member's face, name and class, then the numbers, growth, experience band, learned skills (each
// with its one-line effect on a press), conditions, and the skills still to come with their conquest count. A close
// button puts it away. The draw keeps the labels and numbers only.
function rosterDetail(arena: GuildProgress, id: string, options: RosterRenderOptions): HTMLElement | null {
  const member = memberDef(arena, id);
  const model = rosterDetailModel(arena, id, detailSkill, options.opponentCount);
  if (!member || !model) return null;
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
      src: memberPortraitUrl(member.id) ?? emblemImage(member.classKind),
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
  blocks.append(detailLevel(model));
  blocks.append(detailSkills(model));
  blocks.append(detailConditions(model));
  const future = detailFuture(model);
  if (future) blocks.append(future);
  card.append(blocks);
  panel.append(card);
  return panel;
}

function detailStats(model: RosterDetailModel): HTMLElement {
  const section = document.createElement('section');
  section.className = 'roster-detail-block';
  section.append(heading(t('guild.detail.stats'), 'roster-detail-heading', 'h3'), rosterStats(model.stats));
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
  const cap = document.createElement('div');
  cap.className = 'roster-detail-row';
  const capLabel = document.createElement('span');
  capLabel.className = 'roster-detail-label';
  capLabel.textContent = t('guild.personalCapHint');
  const capValue = document.createElement('span');
  capValue.className = 'roster-detail-cap';
  capValue.dataset.personalCap = String(model.personalCap);
  capValue.textContent = t('guild.level', { n: model.personalCap });
  if (model.atPersonalCap) capValue.classList.add('at-personal-cap');
  cap.append(capLabel, capValue);
  const exp = document.createElement('div');
  exp.className = 'roster-detail-exp';
  exp.dataset.level = String(model.level);
  const level = document.createElement('span');
  level.className = 'level-tag';
  level.textContent = t('guild.levelOfCap', { n: model.level, cap: model.cap });
  exp.append(level);
  if (model.expAtCap) {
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
  section.append(growth, cap, exp);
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
    amount.textContent = String(row.value);
    amount.title = row.hint;
    cell.append(term, amount);
    box.append(cell);
  }
  return box;
}

// The deployed members' attributes: each mage's own set plus the attribute of any skill the member has learned. The
// cleric's plain attack carries light as the class's own attribute. The count says how many members carry it.
function deployedElementCounts(arena: GuildProgress): Map<Element, number> {
  const counts = new Map<Element, number>();
  const parts = guildParts(arena);
  for (const member of deployedMembers(arena)) {
    const elements = new Set<Element>(memberElements(member));
    if (member.classKind === 'cleric') elements.add('light');
    for (const action of memberActions(parts, member, memberRank(arena, member.id))) {
      const element = elementOfAction(action);
      if (element) elements.add(element);
    }
    for (const element of elements) counts.set(element, (counts.get(element) ?? 0) + 1);
  }
  return counts;
}

function renderRosterSummary(): void {
  const box = $('glRosterSummary');
  box.replaceChildren();
  const label = document.createElement('span');
  label.className = 'roster-summary-label';
  label.textContent = t('guild.elementSummary');
  box.append(label);
  const counts = deployedElementCounts(guildArena());
  if (counts.size === 0) {
    const none = document.createElement('span');
    none.className = 'roster-summary-none';
    none.textContent = t('guild.elementNone');
    box.append(none);
    return;
  }
  for (const element of ELEMENTS) {
    const count = counts.get(element);
    if (!count) continue;
    const total = document.createElement('span');
    total.className = 'roster-element-total';
    total.dataset.element = element;
    total.dataset.elementCount = String(count);
    const amount = document.createElement('span');
    amount.className = 'roster-element-count';
    amount.textContent = t('guild.elementCount', { n: count });
    total.append(elementChip(element, 'element-mark'), amount);
    box.append(total);
  }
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
function memberStatRows(arena: GuildProgress, member: GuildMember): RosterStatModel[] {
  const values = memberStatValues(arena, member);
  const rows: RosterStatModel[] = [
    { key: 'hp', label: t('guild.stat.hp'), value: values.hp, hint: t('guild.statHint.hp') },
    { key: 'atk', label: t('guild.stat.atk'), value: values.atk, hint: t('guild.statHint.atk') },
    { key: 'def', label: t('guild.stat.def'), value: values.def, hint: t('guild.statHint.def') },
    { key: 'speed', label: t('guild.stat.speed'), value: values.speed, hint: t('guild.statHint.speed') },
  ];
  if (values.mp > 0)
    rows.push({ key: 'mp', label: t('guild.stat.mp'), value: values.mp, hint: t('guild.statHint.mp') });
  else
    rows.push({
      key: 'spirit',
      label: t('guild.stat.spirit'),
      value: values.spirit,
      hint: t('guild.statHint.spirit'),
    });
  return rows;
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
  const stats = memberStats(
    member.classKind,
    memberLevel(arena, member.id),
    memberRank(arena, member.id),
    undefined,
    memberGrowth(arena, member.id),
  );
  return {
    hp: Math.round(stats.maxHp),
    atk: Math.round(stats.atk),
    def: Math.round(stats.def),
    speed: Math.round(stats.speed),
    mp: stats.maxMp,
    spirit: stats.maxSpirit,
  };
}

// A press on a roster seat. A member's card chooses it; with a member chosen, another seat takes it the way the board
// does. A refused move keeps the choice, and the seat already chosen puts it away.
export function chooseRosterSeat(seat: number, refresh: () => void): void {
  const arena = guildArena();
  const seated = seatedMembers(arena);
  const picked = seated.find(item => memberSeat(arena, item.id) === seat) ?? null;
  if (selectedRosterSeat === null) {
    if (!picked) return;
    selectedRosterSeat = seat;
    refresh();
    return;
  }
  const moving = seated.find(item => memberSeat(arena, item.id) === selectedRosterSeat) ?? null;
  if (!moving) {
    selectedRosterSeat = null;
    refresh();
    return;
  }
  if (seat === selectedRosterSeat) {
    selectedRosterSeat = null;
    refresh();
    return;
  }
  if (!setMemberSeat(arena, moving.id, seat as Seat)) return;
  writeGuildProgress(arena);
  selectedRosterSeat = null;
  refresh();
}

// Put a member in or out of the party. The guild keeps at most four out at a time and always one; a new member joins
// at the end of its class's row, and the front row is pulled back into its bounds.
export function toggleDeploy(id: string, refresh: () => void): void {
  const arena = guildArena();
  if (!arena.roster.includes(id)) return;
  if (arena.teachers.includes(id) || apprenticeOf(arena, id) !== null) return;
  selectedRosterSeat = null;
  const at = arena.party.indexOf(id);
  if (at >= 0) {
    if (arena.party.length <= 1) return;
    arena.party.splice(at, 1);
  } else {
    if (arena.stranded[id] || arena.downed.includes(id) || divingMemberIds(arena).includes(id)) return;
    if (arena.party.length >= partySeats(arena.cleared)) return;
    arena.party.push(id);
  }
  normalizeFormation(arena);
  writeGuildProgress(arena);
  refresh();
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

// Open a member's detail panel. A member who has left the guild opens nothing.
export function openRosterDetail(id: string): void {
  if (!memberDef(guildArena(), id)) return;
  detailMemberId = id;
  detailSkill = null;
}

export function closeRosterDetail(): void {
  detailMemberId = null;
  detailSkill = null;
}

// Choose the skill whose one-line effect the detail panel shows; a second press puts the line away.
export function chooseRosterSkill(action: ActionKind): void {
  detailSkill = detailSkill === action ? null : action;
}
