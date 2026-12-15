// The departure screen: the dungeon's floor chips, the members who can go out, and the retreat rows. The choices are
// pure models; the draw functions below make the DOM from them.
import { closeRulePart, openRulePart } from '../parts/rulePart.ts';
import { el, t } from '@engine/core/index.ts';
import { BOSSES, bossOnEncounter } from '../../data/bosses.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import {
  DEFAULT_RETREAT,
  RETREAT_KINDS,
  type RetreatCondition,
  type RetreatConditionKind,
} from '../../data/gambits.ts';
import { BACK_SEATS, FORMATION_TUNE, FRONT_SEATS, SEATS, formationFrontMax, seatRow } from '../../data/roster.ts';
import type { DungeonId, PartySlot, Seat } from '../../data/types.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import {
  diveDeparture,
  divePartyDeparture,
  memberDef,
  memberSeat,
  partySeats,
  readyMemberIds,
  seatedMembers,
  setArenaParty,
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
  setReachMemberIndex,
  setSelectedMemberIndex,
} from '../app/state.ts';
import { memberNameById } from '../members.ts';
import { makeRetreatCondition } from '../save.ts';
import { writeGuildProgress } from '../arenaSave.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export interface DepartureMemberModel {
  id: string;
  name: string;
  picked: boolean;
}

export interface DepartureModel {
  label: string;
  members: DepartureMemberModel[];
  full: boolean;
}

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

// The members who can go out now, in the guild's order, marked when picked.
export function departureModel(arena: GuildProgress, picks: readonly string[], label: string): DepartureModel {
  const picked = new Set(picks);
  return {
    label,
    members: readyMemberIds(arena)
      .filter(id => memberDef(arena, id) !== undefined)
      .map(id => ({ id, name: memberNameById(arena, id), picked: picked.has(id) })),
    full: picks.length >= partySeats(arena.cleared),
  };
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
    const next = chooseDepartureMember(arena, arenaDeparture(arena), id, options.selectedId);
    if (!next) return;
    setArenaParty(arena, { members: next.picks, seats: next.seats });
    writeGuildProgress(arena);
    setDivePicks(next.picks);
    setDivePickSeats(next.seats);
    options.refresh();
    return;
  }
  if (pageMode() !== 'dungeon') return;
  const next = chooseDepartureMember(arena, { picks: divePicks(), seats: divePickSeats() }, id, options.selectedId);
  if (!next) return;
  setDivePicks(next.picks);
  setDivePickSeats(next.seats);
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
    dungeon: t(`dungeon.${diveDungeon()}`),
    floor: diveRescueFloor(),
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
  const model = departureModel(guildArena(), divePicks(), t(arena ? 'guild.arenaParty' : 'guild.diveParty'));
  const label = document.createElement('span');
  label.className = 'dive-picks-label';
  label.textContent = model.label;
  box.append(label);
  for (const member of model.members) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dive-pick gl-chip';
    button.dataset.divePick = member.id;
    button.textContent = member.name;
    button.setAttribute('aria-pressed', String(member.picked));
    if (member.picked) button.classList.add('picked');
    box.append(button);
  }
}

export function renderDungeonFloors(diving: boolean): void {
  const box = $('glDungeonFloors');
  box.replaceChildren();
  const dungeon = DUNGEONS[activeDungeonId()];
  const active = pageMode() === 'dungeon' && !diving;
  const defeated = guildArena().bosses;
  dungeon.floors.forEach((encounter, index) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'floor-chip gl-chip';
    chip.dataset.diveFloor = String(index);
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
  box.append(line);
  if (guildArena().bosses.includes(boss)) {
    const mark = document.createElement('span');
    mark.className = 'dive-boss-mark';
    mark.textContent = t('boss.cleared');
    box.append(mark);
  }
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
    else if (condition.kind === 'allyHpBelow' || condition.kind === 'mageMpBelow')
      pageData().retreat.when = { kind: condition.kind, pct: Number(value.value) };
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
    case 'mageMpBelow':
      return t('dive.retreatMp', { pct: condition.pct });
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
      renderRetreat(onChange);
    });
    value.addEventListener('change', () => {
      const condition = diveRetreat()[index]?.when;
      if (!condition) return;
      if (condition.kind === 'reachedFloor')
        diveRetreat()[index] = { when: { kind: condition.kind, floor: Number(value.value) } };
      else if (condition.kind === 'allyHpBelow' || condition.kind === 'mageMpBelow')
        diveRetreat()[index] = { when: { kind: condition.kind, pct: Number(value.value) } };
      else return;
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
  if (condition.kind === 'allyHpBelow' || condition.kind === 'mageMpBelow') {
    const steps: number[] = [...VIEW_TUNE.hpPctSteps];
    if (!steps.includes(condition.pct)) steps.push(condition.pct);
    steps.sort((a, b) => a - b);
    for (const step of steps) select.append(option(String(step), `${step}%`));
    select.value = String(condition.pct);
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
