// The departure screen: the dungeon's floor chips, the members who can go out, and the retreat rows. The choices are
// pure models; the draw functions below make the DOM from them.
import { closeRulePart, openRulePart } from '../parts/rulePart.ts';
import { el, t } from '@engine/core/index.ts';
import { dungeonFloorText } from '../floorName.ts';
import { BOSSES, bossOnEncounter } from '../../data/bosses.ts';
import { PARTY } from '../../data/classes.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { DIVE_TUNE } from '../../data/dive.ts';
import type { EquipmentSlot } from '../../data/equipment.ts';
import {
  DEFAULT_RETREAT,
  RETREAT_KINDS,
  type RetreatCondition,
  type RetreatConditionKind,
} from '../../data/gambits.ts';
import { OMEN_KINDS } from '../../data/omen.ts';
import { BACK_SEATS, FORMATION_TUNE, FRONT_SEATS, SEATS, formationFrontMax, seatRow } from '../../data/roster.ts';
import type { DungeonId, OmenKind, PartySlot, Seat } from '../../data/types.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import { floorOmen, floorRevealed, partyHasArcher } from '../../logic/guild/floorOmen.ts';
import {
  detachDivePartyMember,
  diveDeparture,
  divePartyDeparture,
  divePartyFor,
  divingMemberIds,
  dungeonRecordOf,
  dungeonWearOf,
  dungeonWearRewardPct,
  dungeonWearStage,
  equippedSlots,
  memberDef,
  memberSeat,
  partySeats,
  readyMemberIds,
  seatedMembers,
  setArenaParty,
  syncDivePartyDraft,
  type GuildProgress,
} from '../../logic/arena.ts';
import {
  cloneRetreat,
  diveDungeon,
  diveFloorView,
  divePartyId,
  divePickSeats,
  divePicks,
  diveRescueFloor,
  diveRetreat,
  guildArena,
  pageData,
  pageMode,
  setDivePickSeats,
  setDivePicks,
  setDiveRetreat,
  setDiveFloorView,
  setReachMemberIndex,
  setSelectedMemberIndex,
} from '../app/state.ts';
import { memberNameById } from '../members.ts';
import { equipmentMarks } from '../parts/equipment.ts';
import { makeRetreatCondition } from '../save.ts';
import { writeGuildProgress } from '../arenaSave.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export interface DepartureMarkModel {
  kind: string;
  text: string;
}

export type DepartureMemberKind = 'picked' | 'free' | 'other' | 'unavailable';

export interface DepartureMemberModel {
  id: string;
  name: string;
  picked: boolean;
  available: boolean;
  kind: DepartureMemberKind;
  marks: DepartureMarkModel[];
  equipment: EquipmentSlot[];
}

export interface DepartureModel {
  label: string;
  members: DepartureMemberModel[];
  full: boolean;
}

// The build screen's own party: the arena's party, or the remembered dive party the dungeon builds (null while a new
// dungeon has no remembered party yet). A member in the party being built wears no party mark.
export interface DepartureModelOptions {
  arena?: boolean;
  currentPartyId?: string | null;
}

// The departure's one-line notice after a press, kept until the next press or another screen opens.
let diveNotice: string | null = null;

export interface DepartureChoice {
  picks: string[];
  seats: Record<string, Seat>;
}

export interface DeparturePickOptions {
  selectedId: string | null;
  // The dive already running keeps its own members; the screen then offers none.
  diving: boolean;
  refresh(): void;
}

// The guild's members as departure chips, in the order a party builder meets them: the party's own members, the free
// members, the members in another party, and the members who cannot go out. Each chip wears the marks of the other
// parties it sits in and of the states that keep it home.
export function departureModel(
  arena: GuildProgress,
  picks: readonly string[],
  label: string,
  options: DepartureModelOptions = {},
): DepartureModel {
  const picked = new Set(picks);
  const full = picks.length >= partySeats(arena.cleared);
  const ready = new Set(readyMemberIds(arena));
  const diving = new Set(divingMemberIds(arena));
  const isArena = options.arena ?? label === t('guild.arenaParty');
  let currentPartyId = options.currentPartyId ?? null;
  if (!isArena && options.currentPartyId === undefined) {
    currentPartyId = arena.diveParties.find(party => party.members.some(id => picked.has(id)))?.id ?? null;
  }
  const parties = arena.diveParties.map((party, index) => ({ party, index }));
  const members = arena.roster
    .filter(id => memberDef(arena, id) !== undefined)
    .map(id => {
      const available = ready.has(id);
      const own = available && picked.has(id);
      const marks: DepartureMarkModel[] = [];
      if (!isArena && arena.arenaParty.members.includes(id)) {
        marks.push({ kind: 'arena', text: t('guild.arenaPartyShort') });
      }
      const otherParty = parties.find(item => item.party.id !== currentPartyId && item.party.members.includes(id));
      if (otherParty) marks.push({ kind: 'party', text: t('guild.divePartyName', { n: otherParty.index + 1 }) });
      if (diving.has(id)) marks.push({ kind: 'diving', text: t('guild.diving') });
      if (arena.stranded[id]) marks.push({ kind: 'stranded', text: t('guild.strandedShort') });
      if (arena.downed.includes(id)) marks.push({ kind: 'downed', text: t('guild.downed') });
      if (arena.retired.includes(id)) marks.push({ kind: 'retired', text: t('guild.retired') });
      if (arena.teachers.includes(id)) marks.push({ kind: 'teacher', text: t('guild.teacher') });
      else if (Object.values(arena.apprentices).includes(id)) {
        marks.push({ kind: 'apprentice', text: t('guild.apprentice') });
      }
      const inOther = marks.some(mark => mark.kind === 'arena' || mark.kind === 'party');
      const kind: DepartureMemberKind = !available ? 'unavailable' : own ? 'picked' : inOther ? 'other' : 'free';
      if (isArena && full && kind === 'free') marks.push({ kind: 'bench', text: t('guild.bench') });
      return {
        id,
        name: memberNameById(arena, id),
        picked: own,
        available,
        kind,
        marks,
        equipment: equippedSlots(arena, id),
      };
    });
  const order: Record<DepartureMemberKind, number> = { picked: 0, free: 1, other: 2, unavailable: 3 };
  members.sort((a, b) => order[a.kind] - order[b.kind]);
  return { label, members, full };
}

// The dive party the dungeon build screen edits: the party the page names, or the dungeon's remembered party.
export function currentDivePartyId(arena: GuildProgress): string | null {
  const named = divePartyId();
  if (named !== null) return named;
  return divePartyFor(arena, diveDungeon())?.id ?? null;
}

// Keep the party the dungeon build screen edits: its destination, members, seats and retreat rows follow the screen as
// they change, so going back without diving still leaves the party in the list and the save.
export function saveCurrentDivePartyDraft(): void {
  if (pageMode() !== 'dungeon') return;
  const arena = guildArena();
  const partyId = currentDivePartyId(arena);
  if (partyId !== null) {
    syncDivePartyDraft(arena, partyId, {
      destination: diveDungeon(),
      picks: divePicks(),
      seats: divePickSeats(),
      retreat: diveRetreat(),
    });
  }
  writeGuildProgress(arena);
}

// The arena's party in the departure's shape: the members in seat order and their seats.
export function arenaDeparture(arena: GuildProgress): DepartureChoice {
  const picks = seatedMembers(arena).map(member => member.id);
  const seats: Record<string, Seat> = {};
  for (const id of picks) seats[id] = memberSeat(arena, id);
  return { picks, seats };
}

// The departure's starting party: the remembered party the screen builds when one is named, else the dungeon's own
// remembered party, with the members who cannot go out left in place. A dungeon the guild has not sent a party to starts
// from the arena's deployed members and the first retreat row.
export function resetDivePicks(): void {
  const arena = guildArena();
  diveNotice = null;
  if (pageMode() === 'league') {
    const choice = arenaDeparture(arena);
    setDivePicks(choice.picks);
    setDivePickSeats(choice.seats);
    return;
  }
  const party = divePartyId() === null ? null : (arena.diveParties.find(item => item.id === divePartyId()) ?? null);
  const choice = party ? divePartyDeparture(arena, party) : diveDeparture(arena, diveDungeon());
  setDivePicks(choice.picks);
  setDivePickSeats(choice.seats);
  setDiveRetreat(choice.retreat);
}

// Give every picked member a seat, keep the front row within its bounds, and put the picks in seat order. The same
// rules as the arena's formation, so the departure's board reads the same way.
export function normalizeDepartureChoice(
  arena: GuildProgress,
  picks: readonly string[],
  seats: Readonly<Record<string, Seat>>,
): DepartureChoice {
  const capacity = partySeats(arena.cleared);
  const nextPicks = picks
    .filter((id, at) => memberDef(arena, id) !== undefined && picks.indexOf(id) === at)
    .slice(0, capacity);
  const nextSeats: Record<string, Seat> = {};
  for (const id of nextPicks) {
    const seat = seats[id];
    if (seat !== undefined) nextSeats[id] = seat;
  }
  const used = new Set<Seat>();
  for (const id of nextPicks) {
    const seat = nextSeats[id];
    if (seat === undefined || used.has(seat)) {
      delete nextSeats[id];
      continue;
    }
    used.add(seat);
  }
  for (const id of nextPicks) {
    if (nextSeats[id] !== undefined) continue;
    const preferred = memberDef(arena, id)?.row === 'back' ? BACK_SEATS : FRONT_SEATS;
    const seat = preferred.find(item => !used.has(item)) ?? SEATS.find(item => !used.has(item));
    if (seat === undefined) break;
    nextSeats[id] = seat;
    used.add(seat);
  }
  let front = nextPicks.filter(id => seatRow(nextSeats[id] ?? 1) === 'front');
  if (front.length < FORMATION_TUNE.frontMin) {
    const free = FRONT_SEATS.filter(seat => !used.has(seat));
    const back = nextPicks.filter(id => seatRow(nextSeats[id] ?? 1) === 'back');
    for (let i = 0; i < FORMATION_TUNE.frontMin - front.length; i++) {
      const seat = free[i];
      const id = back[i];
      if (seat === undefined || id === undefined) break;
      nextSeats[id] = seat;
      used.add(seat);
    }
    front = nextPicks.filter(id => seatRow(nextSeats[id] ?? 1) === 'front');
  }
  const frontMax = formationFrontMax(capacity);
  if (front.length > frontMax) {
    const free = BACK_SEATS.filter(seat => !used.has(seat));
    const moving = front.slice().reverse();
    for (let i = 0; i < front.length - frontMax; i++) {
      const seat = free[i];
      const id = moving[i];
      if (seat === undefined || id === undefined) break;
      nextSeats[id] = seat;
      used.add(seat);
    }
  }
  nextPicks.sort((a, b) => (nextSeats[a] ?? 1) - (nextSeats[b] ?? 1));
  return { picks: nextPicks, seats: nextSeats };
}

// Add or remove a member in the departure's party. When the party is full, the picked member takes the selected
// member's place, so a bench member can be swapped in from the board.
export function chooseDepartureMember(
  arena: GuildProgress,
  choice: DepartureChoice,
  id: string,
  selectedId: string | null,
): DepartureChoice | null {
  if (!readyMemberIds(arena).includes(id)) return null;
  const picks = [...choice.picks];
  const seats = { ...choice.seats };
  const at = picks.indexOf(id);
  if (at >= 0) {
    picks.splice(at, 1);
    delete seats[id];
  } else if (picks.length >= partySeats(arena.cleared)) {
    if (selectedId === null) return null;
    const swapAt = picks.indexOf(selectedId);
    if (swapAt < 0) return null;
    const seat = seats[selectedId];
    picks[swapAt] = id;
    delete seats[selectedId];
    if (seat !== undefined) seats[id] = seat;
  } else {
    picks.push(id);
  }
  return normalizeDepartureChoice(arena, picks, seats);
}

// The departure's members read out as battle slots: each seated in the row its seat belongs to.
export function divePickSlots(): PartySlot[] {
  const arena = guildArena();
  return divePicks().flatMap(id => {
    const member = memberDef(arena, id);
    if (!member) return [];
    const seat = divePickSeats()[id] ?? 1;
    return [{ classKind: member.classKind, row: seatRow(seat), seat }];
  });
}

export function toggleDivePick(id: string, options: DeparturePickOptions): void {
  if (options.diving) return;
  const arena = guildArena();
  if (pageMode() === 'league') {
    const before = arenaDeparture(arena);
    const next = chooseDepartureMember(arena, before, id, options.selectedId);
    if (!next) return;
    diveNotice = null;
    if (!before.picks.includes(id)) {
      const left = detachDivePartyMember(arena, id, null);
      if (left >= 0) {
        diveNotice = t('guild.divePartyRemoved', { party: t('guild.divePartyName', { n: left + 1 }) });
      }
    }
    setArenaParty(arena, { members: next.picks, seats: next.seats });
    writeGuildProgress(arena);
    setDivePicks(next.picks);
    setDivePickSeats(next.seats);
    options.refresh();
    return;
  }
  if (pageMode() !== 'dungeon') return;
  const before = { picks: divePicks(), seats: divePickSeats() };
  const next = chooseDepartureMember(arena, before, id, options.selectedId);
  if (!next) return;
  diveNotice = null;
  const currentId = currentDivePartyId(arena);
  if (!before.picks.includes(id)) {
    const left = detachDivePartyMember(arena, id, currentId);
    if (left >= 0) {
      diveNotice = t('guild.divePartyRemoved', { party: t('guild.divePartyName', { n: left + 1 }) });
    }
  }
  setDivePicks(next.picks);
  setDivePickSeats(next.seats);
  saveCurrentDivePartyDraft();
  options.refresh();
}

// Move the selected member to one of the departure's seats; an occupied seat swaps the two. The front row keeps its
// bounds, as it does in the arena's formation.
export function moveDiveMemberTo(memberId: string, seat: Seat, refresh: () => void): void {
  const current = divePickSeats()[memberId];
  if (current === undefined || current === seat) return;
  const occupant = divePicks().find(other => other !== memberId && divePickSeats()[other] === seat);
  const next = new Map(Object.entries(divePickSeats()));
  next.set(memberId, seat);
  if (occupant) next.set(occupant, current);
  const front = divePicks().filter(id => seatRow(next.get(id) ?? 1) === 'front').length;
  if (front < FORMATION_TUNE.frontMin) return;
  if (front > formationFrontMax(partySeats(guildArena().cleared))) return;
  setDivePickSeats(Object.fromEntries(next) as Record<string, Seat>);
  setDivePicks([...divePicks()].sort((a, b) => (divePickSeats()[a] ?? 1) - (divePickSeats()[b] ?? 1)));
  saveCurrentDivePartyDraft();
  const at = divePicks().indexOf(memberId);
  if (at >= 0) {
    setSelectedMemberIndex(at);
    setReachMemberIndex(at);
  }
  refresh();
}

// The departure screen's one extra line: the floor a rescue party is going for.
export function renderDiveNote(): void {
  const box = $('glDiveNote');
  box.replaceChildren();
  if (pageMode() !== 'dungeon' || diveRescueFloor() === null) {
    box.hidden = true;
    return;
  }
  box.textContent = t('guild.dungeonRescueTarget', {
    floorText: dungeonFloorText(diveDungeon(), diveRescueFloor()!),
  });
  box.hidden = false;
}

// The departure's members as a compact row: every member who can go out now, marked when picked. A picked member is
// pressed to leave the party, and an unpicked one joins it (or swaps with the selected member when the party is full).
export function renderDivePicks(diving: boolean): void {
  const box = $('glDivePicks');
  const arena = pageMode() === 'league';
  if ((!arena && pageMode() !== 'dungeon') || diving) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  box.hidden = false;
  box.replaceChildren();
  const progress = guildArena();
  const model = departureModel(progress, divePicks(), t(arena ? 'guild.arenaParty' : 'guild.diveParty'), {
    arena,
    currentPartyId: arena ? null : currentDivePartyId(progress),
  });
  const label = document.createElement('span');
  label.className = 'dive-picks-label';
  label.textContent = model.label;
  box.append(label);
  for (const member of model.members) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dive-pick gl-chip';
    button.dataset.divePick = member.id;
    button.dataset.kind = member.kind;
    const name = document.createElement('span');
    name.className = 'dive-pick-name';
    name.textContent = member.name;
    button.append(name);
    const loadout = progress.equipment[member.id];
    const equipment = equipmentMarks(member.equipment.map(slot => ({ slot, itemId: loadout?.[slot] ?? null })));
    if (equipment) button.append(equipment);
    for (const mark of member.marks) {
      const node = document.createElement('span');
      node.className = `dive-pick-mark dive-pick-mark-${mark.kind}`;
      node.dataset.mark = mark.kind;
      node.textContent = mark.text;
      button.append(node);
    }
    button.setAttribute('aria-pressed', String(member.picked));
    if (member.picked) button.classList.add('picked');
    if (!member.available) {
      button.disabled = true;
      button.classList.add('unavailable');
      button.setAttribute('aria-disabled', 'true');
    }
    box.append(button);
  }
  if (diveNotice !== null) {
    const notice = document.createElement('span');
    notice.className = 'dive-picks-notice';
    notice.dataset.role = 'notice';
    notice.setAttribute('role', 'status');
    notice.textContent = diveNotice;
    box.append(notice);
  }
}

// Whether the departure's party has an archer, who sees one floor farther into a dungeon.
function departureHasArcher(): boolean {
  if (pageMode() === 'dungeon') return partyHasArcher(guildArena(), divePicks());
  return PARTY.some(slot => slot.classKind === 'archer');
}

// Keep the chosen floor inside the range the party can see: changing the party can hide the floor it was looking at.
export function clampDiveFloorView(): void {
  if (pageMode() !== 'dungeon') return;
  if (floorRevealed(guildArena(), diveDungeon(), diveFloorView(), departureHasArcher())) return;
  setDiveFloorView(0);
}

// The floor list: floors in reach of the entrance or already cleared show their encounter; the rest show one omen
// word and cannot open the board.
export function renderDungeonFloors(diving: boolean): void {
  const box = $('glDungeonFloors');
  box.replaceChildren();
  const arena = guildArena();
  const dungeonId = activeDungeonId();
  const dungeon = DUNGEONS[dungeonId];
  const active = pageMode() === 'dungeon' && !diving;
  const hasArcher = departureHasArcher();
  const defeated = arena.bosses;
  dungeon.floors.forEach((encounter, index) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'floor-chip gl-chip';
    chip.dataset.diveFloor = String(index);
    if (!floorRevealed(arena, dungeonId, index, hasArcher)) {
      const omen = floorOmen(encounter);
      chip.classList.add('omen-floor');
      chip.dataset.omen = omen;
      chip.textContent = t(`omen.${omen}`);
      chip.disabled = true;
      chip.setAttribute('aria-disabled', 'true');
      box.append(chip);
      return;
    }
    chip.textContent = t('dungeon.floor', { n: index + 1, name: t(`encounter.${encounter}`) });
    const boss = bossOnEncounter(encounter);
    if (boss) {
      chip.classList.add('boss-floor');
      chip.dataset.boss = boss;
      if (defeated.includes(boss)) {
        const mark = document.createElement('span');
        mark.className = 'floor-boss-mark';
        mark.textContent = t('boss.cleared');
        chip.append(' ', mark);
      }
    }
    if (active && index === diveFloorView()) chip.classList.add('active');
    box.append(chip);
  });
}

// The departure's one-line look at the boss on the dungeon's last floor: its name, its style of fight, and the mark
// that the guild has already defeated it. A dungeon without a boss leaves the line hidden.
export function renderDiveBoss(): void {
  const box = $('glDiveBoss');
  box.replaceChildren();
  if (pageMode() !== 'dungeon') {
    box.hidden = true;
    return;
  }
  const dungeon = DUNGEONS[activeDungeonId()];
  const encounter = dungeon.floors[dungeon.floors.length - 1];
  const boss = encounter ? bossOnEncounter(encounter) : null;
  if (!boss) {
    box.hidden = true;
    return;
  }
  const name = t(`enemy.${BOSSES[boss].enemy}`);
  const line = document.createElement('span');
  line.className = 'dive-boss-line';
  line.textContent = t('boss.line', { name, style: t(`boss.style.${boss}`) });
  line.title = line.textContent;
  box.append(line);
  if (guildArena().bosses.includes(boss)) {
    const mark = document.createElement('span');
    mark.className = 'dive-boss-mark';
    mark.textContent = t('boss.cleared');
    box.append(mark);
  }
  box.hidden = false;
}

// The departure's one-line read of the dungeon's depth record: its deepest cleared floor and clear count.
export function renderDiveRecord(): void {
  const box = $('glDiveRecord');
  box.replaceChildren();
  if (pageMode() !== 'dungeon') {
    box.hidden = true;
    return;
  }
  const id = activeDungeonId();
  const record = dungeonRecordOf(guildArena().dungeonRecords, id);
  box.textContent = t('dungeon.recordLine', { floor: record.deepest, clears: record.clears });
  box.hidden = false;
}

// The departure's one-line read of the dungeon's wear: how trodden it is and the share of reward it still pays.
export function renderDiveWear(): void {
  const box = $('glDiveWear');
  box.replaceChildren();
  if (pageMode() !== 'dungeon') {
    box.hidden = true;
    return;
  }
  const id = activeDungeonId();
  const wear = dungeonWearOf(guildArena().dungeonWear, id);
  const stage = dungeonWearStage(wear);
  box.dataset.stage = stage;
  box.textContent = t('dungeon.wearLine', {
    stage: t(`dungeon.wear.${stage}`),
    reward: t('dungeon.rewardPct', { pct: dungeonWearRewardPct(wear) }),
  });
  box.hidden = false;
}

export function renderRetreat(onChange: () => void): void {
  const box = $('glRetreat');
  box.replaceChildren();
  const head = document.createElement('div');
  head.className = 'member-head';
  const title = document.createElement('span');
  title.className = 'member-name';
  title.textContent = t('builder.retreat');
  head.append(title);
  box.append(head);
  if (pageMode() === 'dungeon') {
    renderDungeonRetreatRows(box, onChange);
    return;
  }

  const row = document.createElement('div');
  row.className = 'rule retreat-rule';
  const number = document.createElement('span');
  number.className = 'rule-num';
  number.textContent = '↩';

  const when = document.createElement('select');
  when.className = 'rule-when';
  when.dataset.role = 'when';
  for (const kind of RETREAT_KINDS) when.append(option(kind, t(`retreat.${kind}`)));
  when.value = pageData().retreat.when.kind;

  const value = document.createElement('select');
  value.className = 'rule-value';
  value.dataset.role = 'value';
  fillRetreatValue(value, pageData().retreat.when);

  when.addEventListener('change', () => {
    pageData().retreat.when = makeRetreatCondition(
      when.value as RetreatConditionKind,
      pageData().retreat.when,
      retreatFloorLimit(),
    );
    fillRetreatValue(value, pageData().retreat.when);
    onChange();
  });
  value.addEventListener('change', () => {
    const condition = pageData().retreat.when;
    if (condition.kind === 'reachedFloor')
      pageData().retreat.when = { kind: condition.kind, floor: Number(value.value) };
    else if (
      condition.kind === 'allyHpBelow' ||
      condition.kind === 'anyAllyHpBelow' ||
      condition.kind === 'mageMpBelow' ||
      condition.kind === 'carryAtLeast'
    )
      pageData().retreat.when = { kind: condition.kind, pct: Number(value.value) };
    else if (condition.kind === 'nextFloorOmen')
      pageData().retreat.when = { kind: condition.kind, omen: value.value as OmenKind };
    else return;
    onChange();
  });

  row.append(number, when, value);
  box.append(row);
}

// The retreat condition in words, for the chip and the dive log.
export function formatRetreat(condition: RetreatCondition): string {
  switch (condition.kind) {
    case 'never':
      return t('retreat.never');
    case 'reachedFloor':
      return t('dive.retreatReached', { n: condition.floor });
    case 'allyFell':
      return t('retreat.allyFell');
    case 'allyHpBelow':
      return t('dive.retreatHp', { pct: condition.pct });
    case 'anyAllyHpBelow':
      return t('dive.retreatAnyHp', { pct: condition.pct });
    case 'mageMpBelow':
      return t('dive.retreatMp', { pct: condition.pct });
    case 'carryAtLeast':
      return t('dive.retreatCarry', { pct: condition.pct });
    case 'nextFloorOmen':
      return t('dive.retreatOmen', { omen: t(`omen.${condition.omen}`) });
  }
}

// The guild dive's retreat rows, read from the top. A row holds one condition; the value picker follows the kind.
// Adding a row starts it at "never", and the last remaining row cannot be removed.
function renderDungeonRetreatRows(box: HTMLElement, onChange: () => void): void {
  diveRetreat().forEach((rule, index) => {
    const row = document.createElement('div');
    row.className = 'rule retreat-rule retreat-row';
    row.dataset.slot = String(index);
    const number = document.createElement('span');
    number.className = 'rule-num';
    number.textContent = String(index + 1);
    const when = document.createElement('select');
    when.className = 'rule-when';
    when.dataset.role = 'when';
    when.dataset.slot = String(index);
    when.dataset.sheetLabel = t('builder.retreat');
    for (const kind of RETREAT_KINDS) when.append(option(kind, t(`retreat.${kind}`)));
    when.value = rule.when.kind;
    const value = document.createElement('select');
    value.className = 'rule-value';
    value.dataset.role = 'value';
    value.dataset.slot = String(index);
    fillRetreatValue(value, rule.when);
    // The row reads as one chip, like a plan row; the chip opens the kind and value pickers in place.
    const whenPart = document.createElement('span');
    whenPart.className = 'rule-part retreat-when-part';
    const whenWord = document.createElement('button');
    whenWord.type = 'button';
    whenWord.className = 'rule-word gl-chip retreat-word';
    whenWord.dataset.role = 'when-word';
    whenWord.dataset.slot = String(index);
    whenWord.textContent = formatRetreat(rule.when);
    whenPart.append(whenWord, when, value);
    whenWord.addEventListener('click', () => openRulePart(whenPart, whenWord, when));
    whenPart.addEventListener('focusout', event => {
      if (!whenPart.contains(event.relatedTarget as Node | null)) closeRulePart(whenPart, whenWord);
    });
    when.addEventListener('change', () => {
      diveRetreat()[index] = {
        when: makeRetreatCondition(when.value as RetreatConditionKind, rule.when, retreatFloorLimit()),
      };
      saveCurrentDivePartyDraft();
      renderRetreat(onChange);
    });
    value.addEventListener('change', () => {
      const condition = diveRetreat()[index]?.when;
      if (!condition) return;
      if (condition.kind === 'reachedFloor')
        diveRetreat()[index] = { when: { kind: condition.kind, floor: Number(value.value) } };
      else if (
        condition.kind === 'allyHpBelow' ||
        condition.kind === 'anyAllyHpBelow' ||
        condition.kind === 'mageMpBelow' ||
        condition.kind === 'carryAtLeast'
      )
        diveRetreat()[index] = { when: { kind: condition.kind, pct: Number(value.value) } };
      else if (condition.kind === 'nextFloorOmen')
        diveRetreat()[index] = { when: { kind: condition.kind, omen: value.value as OmenKind } };
      else return;
      saveCurrentDivePartyDraft();
      renderRetreat(onChange);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'retreat-remove';
    remove.dataset.role = 'remove';
    remove.textContent = '×';
    remove.title = t('dive.removeRetreatRow');
    remove.disabled = diveRetreat().length <= 1;
    remove.addEventListener('click', () => {
      if (diveRetreat().length <= 1) return;
      diveRetreat().splice(index, 1);
      saveCurrentDivePartyDraft();
      renderRetreat(onChange);
    });
    row.append(number, whenPart, remove);
    box.append(row);
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'retreat-add gl-btn';
  add.dataset.role = 'add';
  add.textContent = '＋';
  add.title = t('dive.addRetreatRow');
  add.setAttribute('aria-label', t('dive.addRetreatRow'));
  add.addEventListener('click', () => {
    diveRetreat().push(cloneRetreat(DEFAULT_RETREAT));
    saveCurrentDivePartyDraft();
    renderRetreat(onChange);
  });
  box.append(add);
}

export function fillRetreatValue(select: HTMLSelectElement, condition: RetreatCondition): void {
  select.replaceChildren();
  if (condition.kind === 'reachedFloor') {
    const limit = retreatFloorLimit();
    for (let floor = 1; floor <= limit; floor++) select.append(option(String(floor), String(floor)));
    // A save that names the last floor keeps it: it reads the same as clearing the dungeon.
    if (condition.floor > limit) select.append(option(String(condition.floor), String(condition.floor)));
    select.value = String(condition.floor);
    select.hidden = false;
    return;
  }
  if (
    condition.kind === 'allyHpBelow' ||
    condition.kind === 'anyAllyHpBelow' ||
    condition.kind === 'mageMpBelow' ||
    condition.kind === 'carryAtLeast'
  ) {
    const steps: number[] =
      condition.kind === 'carryAtLeast'
        ? [...DIVE_TUNE.retreatCarryPctSteps]
        : condition.kind === 'anyAllyHpBelow'
          ? [...DIVE_TUNE.retreatAnyHpPctSteps]
          : [...VIEW_TUNE.hpPctSteps];
    if (!steps.includes(condition.pct)) steps.push(condition.pct);
    steps.sort((a, b) => a - b);
    for (const step of steps) select.append(option(String(step), `${step}%`));
    select.value = String(condition.pct);
    select.hidden = false;
    return;
  }
  if (condition.kind === 'nextFloorOmen') {
    for (const omen of OMEN_KINDS) select.append(option(omen, t(`omen.${omen}`)));
    select.value = condition.omen;
    select.hidden = false;
    return;
  }
  select.hidden = true;
}

function maxFloor(): number {
  return DUNGEONS[activeDungeonId()].floors.length;
}

// The last floor a retreat row offers: the dive ends on the last floor before the rows are read, so naming that floor
// would read the same as never turning back.
function retreatFloorLimit(): number {
  return Math.max(1, maxFloor() - 1);
}

// The dungeon the screen builds for: the guild's departure's dungeon, or the trial's chosen one.
function activeDungeonId(): DungeonId {
  if (pageMode() === 'dungeon') return diveDungeon();
  const location = pageData().dungeon;
  return location === 'single' || location === 'arena' ? 'forest' : location;
}

function option(value: string, text: string): HTMLOptionElement {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = text;
  return item;
}
