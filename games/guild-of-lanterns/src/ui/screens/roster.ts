// The guild's roster tab: the deployed members in their seats, the bench below them, and each card's deploy or revive
// button. The choices are pure models; the draw functions below make the DOM from them.
import { el, t } from '@engine/core/index.ts';
import { WIPE_TUNE } from '../../data/dive.ts';
import { ELEMENTS } from '../../data/elements.ts';
import type { GambitRule } from '../../data/gambits.ts';
import { BACK_SEATS, FRONT_SEATS, memberElements, type GuildMember } from '../../data/roster.ts';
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
  memberRank,
  memberRow,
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
import { memberStats } from '../../logic/memberStats.ts';
import { guildArena } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { elementChip } from '../elementHints.ts';
import { skillActions, skillChips } from '../parts/chips.ts';
import { emblemImage } from '../parts/emblems.ts';
import { faceImage } from '../parts/faces.ts';
import { heading } from '../parts/headings.ts';
import { levelRow } from '../parts/levels.ts';
import { memberNameText, memberPortraitUrl } from '../members.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The seat the roster is moving from, or null when nothing is chosen. A member's card starts the choice; a second seat
// ends it with the board's move or swap.
let selectedRosterSeat: number | null = null;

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

// What the draw needs from the build screen: how many opponents the skills' effect lines name, and the builder's words
// for a card's first rule.
export interface RosterRenderOptions {
  opponentCount: number;
  ruleSentence: (rule: GambitRule) => string;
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
  return {
    id,
    state,
    inParty,
    dimmed: !inParty && !canDeploy && role === null,
    role,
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
  const box = $('glRoster');
  box.replaceChildren();
  box.append(rosterSeats(model, arena, options));
  const bench = rosterBench(model.bench, arena, options);
  if (bench) box.append(bench);
}

// The deployed members in the shape the board uses: front seats 1-3 and back seats 4-6, with an empty seat left as a
// dotted slot. A press on a card selects its member; a press on another seat makes the board's move or swap.
function rosterSeats(model: RosterModel, arena: GuildProgress, options: RosterRenderOptions): HTMLElement {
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
        cell.append(rosterCard(arena, seat.card, member, options));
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
function rosterBench(
  bench: readonly RosterCardModel[],
  arena: GuildProgress,
  options: RosterRenderOptions,
): HTMLElement | null {
  const list = document.createElement('div');
  list.className = 'roster-bench-list';
  list.dataset.rosterBench = '';
  for (const card of bench) {
    const member = memberDef(arena, card.id);
    if (member) list.append(rosterCard(arena, card, member, options));
  }
  if (list.childElementCount === 0) return null;
  const section = document.createElement('section');
  section.className = 'roster-bench';
  section.append(heading(t('guild.bench'), 'roster-bench-title', 'h3'), list);
  return section;
}

// One roster card: the member's portrait, name, class, row, slots, temperament and attributes, with the deploy
// toggle. A member who can go out keeps the deployed card's brightness and a main button. A deployed card also names
// its first rule in the builder's own words.
function rosterCard(
  arena: GuildProgress,
  card: RosterCardModel,
  member: GuildMember,
  options: RosterRenderOptions,
): HTMLElement {
  const item = document.createElement('div');
  item.className = 'roster-member gl-panel';
  item.dataset.rosterMember = member.id;
  if (card.state === 'deployed') item.classList.add('deployed');
  else if (card.dimmed) item.classList.add('benched');
  if (card.state === 'stranded') item.classList.add('stranded');
  if (card.state === 'downed') item.classList.add('downed');
  // The member's portrait, so the roster reads like the member cards in a fight.
  const portrait = faceImage({
    className: 'roster-emblem',
    src: memberPortraitUrl(member.id) ?? emblemImage(member.classKind),
    hidden: true,
  });
  const body = document.createElement('div');
  body.className = 'roster-body';
  const head = document.createElement('div');
  head.className = 'roster-head';
  const name = document.createElement('span');
  name.className = 'roster-name';
  name.textContent = memberNameText(member);
  head.append(name);
  const meta = document.createElement('div');
  meta.className = 'roster-meta';
  // A bench card keeps only the class in its face; its row and slots wait in the members' own screen.
  meta.textContent =
    card.state === 'deployed'
      ? memberMeta(arena, member, memberRow(arena, member.id), false)
      : t(`class.${member.classKind}`);
  const temperament = document.createElement('span');
  temperament.className = 'roster-temperament';
  temperament.textContent = t(`temperament.${member.temperament}`);
  const tags = document.createElement('div');
  tags.className = 'roster-tags';
  tags.append(levelRow(arena, member.id, 'roster-level'), temperament);
  if (card.role) {
    const role = document.createElement('span');
    role.className = `roster-role roster-role-${card.role}`;
    role.dataset.role = card.role;
    role.textContent = t(card.role === 'teacher' ? 'guild.teacher' : 'guild.apprentice');
    tags.append(role);
  }
  const elements = memberElementChips(member, 'roster-elements');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'roster-toggle';
  button.dataset.member = member.id;
  button.textContent = card.toggle.label;
  button.disabled = card.toggle.disabled;
  if (card.toggle.primary) button.classList.add('primary');
  body.append(head, meta, tags, rosterStats(arena, member));
  if (elements) body.append(elements);
  if (card.stateLine) {
    const state = document.createElement('span');
    state.className = card.stateLine.downed ? 'roster-state downed' : 'roster-state';
    state.textContent = card.stateLine.text;
    body.append(state);
  }
  const controls = document.createElement('div');
  controls.className = 'roster-controls';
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
  if (card.fullReason) {
    const reason = document.createElement('span');
    reason.className = 'roster-full-reason';
    reason.textContent = card.fullReason;
    body.append(reason);
  }
  item.append(portrait, body);
  const skills = skillChips(
    memberActions(guildParts(arena), member, memberRank(arena, member.id)),
    'roster-skills',
    options.opponentCount,
  );
  if (skills) {
    const label = document.createElement('span');
    label.className = 'roster-skills-label';
    label.textContent = t('guild.skills');
    skills.prepend(label);
    // One line on every card: the chips that do not fit are cut, and the row's title names them all.
    skills.title = skillActions(memberActions(guildParts(arena), member, memberRank(arena, member.id)))
      .map(action => t(`action.${action}`))
      .join(' · ');
    item.append(skills);
  }
  if (card.state === 'deployed') {
    const rule = arena.rules[member.id]?.[0];
    if (rule) {
      const line = document.createElement('div');
      line.className = 'roster-rule';
      line.dataset.line = '1';
      line.dataset.ruleSentence = options.ruleSentence(rule);
      line.textContent = line.dataset.ruleSentence;
      item.append(line);
    }
  }
  // A bench card is small: its numbers, skills and the bench's reason wait in its title instead of on its face.
  if (card.state !== 'deployed') {
    const title = benchCardTitle(arena, member);
    item.title = card.fullReason ? `${title}${t('guild.metaSep')}${card.fullReason}` : title;
  }
  return item;
}

// The numbers and learned skills a bench card keeps off its face, so the small card still tells them on a hover.
function benchCardTitle(arena: GuildProgress, member: GuildMember): string {
  const stats = memberStatValues(arena, member);
  const numbers = [
    `${t('guild.stat.hp')} ${stats.hp}`,
    `${t('guild.stat.atk')} ${stats.atk}`,
    `${t('guild.stat.def')} ${stats.def}`,
    `${t('guild.stat.speed')} ${stats.speed}`,
    stats.mp > 0 ? `${t('guild.stat.mp')} ${stats.mp}` : `${t('guild.stat.spirit')} ${stats.spirit}`,
  ].join(' ');
  const skills = skillActions(memberActions(guildParts(arena), member, memberRank(arena, member.id)))
    .map(action => t(`action.${action}`))
    .join(t('guild.metaSep'));
  return skills ? `${numbers}${t('guild.metaSep')}${t('guild.skills')}${t('guild.metaSep')}${skills}` : numbers;
}

// The member's numbers in a small table: HP, attack, defence and speed, then the pool its class spends (MP or spirit).
// Each number keeps its one-line explanation in its title, so the card stays names and numbers.
function rosterStats(arena: GuildProgress, member: GuildMember): HTMLElement {
  const stats = memberStatValues(arena, member);
  const box = document.createElement('dl');
  box.className = 'roster-stats';
  const hints: Record<string, string> = {
    hp: t('guild.statHint.hp'),
    atk: t('guild.statHint.atk'),
    def: t('guild.statHint.def'),
    speed: t('guild.statHint.speed'),
    mp: t('guild.statHint.mp'),
    spirit: t('guild.statHint.spirit'),
  };
  const rows: [string, string, number][] = [
    ['hp', t('guild.stat.hp'), stats.hp],
    ['atk', t('guild.stat.atk'), stats.atk],
    ['def', t('guild.stat.def'), stats.def],
    ['speed', t('guild.stat.speed'), stats.speed],
  ];
  if (stats.mp > 0) rows.push(['mp', t('guild.stat.mp'), stats.mp]);
  else rows.push(['spirit', t('guild.stat.spirit'), stats.spirit]);
  for (const [key, label, value] of rows) {
    const cell = document.createElement('div');
    cell.className = 'roster-stat';
    cell.dataset.stat = key;
    const term = document.createElement('dt');
    term.textContent = label;
    const amount = document.createElement('dd');
    amount.textContent = String(value);
    amount.title = hints[key] ?? '';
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

// The member's attributes as colored marks. A class without attributes shows none.
function memberElementChips(member: GuildMember, className: string): HTMLElement | null {
  const elements = memberElementChoices(member);
  if (elements.length === 0) return null;
  const box = document.createElement('span');
  box.className = className;
  box.title = t('guild.elements');
  for (const element of elements) box.append(elementChip(element, 'element-mark'));
  return box;
}

// A member's values with its class growth at the member's own level and pace and its own mastery gain, as a match sends
// them. The card shows them as whole numbers; the battle keeps the raw attack and defence they round from.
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
