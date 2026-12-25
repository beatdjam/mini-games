// The parties the guild remembers for its dungeons: one per group, held as a list so several groups can go out at once.
// A remembered member who cannot go out is left out at departure and its seat stays empty; the list itself keeps the
// member while it is stranded or out, so a returning party comes back to its own place.
import { INITIAL_RETREAT, type RetreatRule } from '../../data/gambits.ts';
import { PARTY_GROUP_TUNE } from '../../data/guild.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { SEATS } from '../../data/roster.ts';
import type { DungeonId, Seat } from '../../data/types.ts';
import type { DiveParty, GuildDiveMember } from '../dive.ts';
import { cloneRetreat } from '../retreat.ts';
import { deployedMembers, memberDef, readyMemberIds, type GuildProgress } from './progress.ts';
import { normalizeFormation } from './party.ts';
import { partySeats } from './rewards.ts';

const DIVE_PARTY_ID = 'dive-party-';

// The choice the departure screen opens with: the remembered party with the members who cannot go out left in place,
// or the arena's party and the first retreat row for a dungeon the guild has not sent a party to.
export interface DiveDeparture {
  picks: string[];
  seats: Record<string, Seat>;
  retreat: RetreatRule[];
  remembered: boolean;
}

// A party the guild remembers or the page is about to keep: the dungeon, the members in seat order, their seats and the
// retreat rows. The id is left out for a new party.
export interface DivePartyInput {
  id?: string;
  destination: DungeonId;
  members: readonly string[];
  seats?: Readonly<Record<string, Seat>>;
  retreat?: readonly RetreatRule[];
}

// The parties the guild may keep at once: two before the war room, one more for each stage of it.
export function partyGroupCap(progress: GuildProgress): number {
  return PARTY_GROUP_TUNE.base + progress.warRoomStage;
}

// The party the guild remembers for a dungeon, or null when it has not sent one yet.
export function divePartyFor(progress: GuildProgress, dungeon: DungeonId): DiveParty | null {
  return progress.diveParties.find(party => party.destination === dungeon) ?? null;
}

// Keep a party for a dungeon, or change the one the input names. A new party beyond the war room's places, or a
// party for a dungeon the guild has not opened, is refused. A member may sit in only one party: a later party loses
// the member an earlier one already holds.
export function setDiveParty(progress: GuildProgress, input: DivePartyInput): DiveParty | null {
  if (!(input.destination in DUNGEONS)) return null;
  const at = input.id ? progress.diveParties.findIndex(party => party.id === input.id) : -1;
  if (!input.id && progress.diveParties.length >= partyGroupCap(progress)) return null;
  const id = input.id ?? nextDivePartyId(progress);
  const party: DiveParty = {
    id,
    destination: input.destination,
    members: input.members.filter(
      (member, index) => progress.roster.includes(member) && input.members.indexOf(member) === index,
    ),
    seats: readPartySeats(input.seats),
    retreat:
      input.retreat && input.retreat.length > 0 ? input.retreat.map(cloneRetreat) : [cloneRetreat(INITIAL_RETREAT)],
  };
  if (at >= 0) progress.diveParties[at] = party;
  else progress.diveParties.push(party);
  normalizeDiveParties(progress);
  return progress.diveParties.find(item => item.id === id) ?? null;
}

// Drop a party the guild remembers. A party id the guild does not hold is refused.
export function removeDiveParty(progress: GuildProgress, id: string): boolean {
  const at = progress.diveParties.findIndex(party => party.id === id);
  if (at < 0) return false;
  progress.diveParties.splice(at, 1);
  return true;
}

// Take a member out of every remembered dive party except the one named: the guild gives each member to one party.
// The result is the index of the first party the member left, or -1 when the member was in none.
export function detachDivePartyMember(
  progress: GuildProgress,
  memberId: string,
  keepPartyId: string | null = null,
): number {
  let left = -1;
  progress.diveParties.forEach((party, index) => {
    if (party.id === keepPartyId || !party.members.includes(memberId)) return;
    party.members = party.members.filter(id => id !== memberId);
    delete party.seats[memberId];
    if (left < 0) left = index;
  });
  return left;
}

// Keep the named party in step with the departure's draft: its destination, ready members, seats and retreat rows are
// the ones on screen, and a member who cannot go out now keeps its place and seat in the list.
export interface DivePartyDraft {
  destination: DungeonId;
  picks: readonly string[];
  seats: Readonly<Record<string, Seat>>;
  retreat: readonly RetreatRule[];
}

export function syncDivePartyDraft(progress: GuildProgress, partyId: string, draft: DivePartyDraft): void {
  const party = progress.diveParties.find(item => item.id === partyId);
  if (!party) return;
  const ready = new Set(readyMemberIds(progress));
  const kept = party.members.filter(
    id => !draft.picks.includes(id) && !ready.has(id) && memberDef(progress, id) !== undefined,
  );
  const line = lineUp(progress, draft.picks, draft.seats, kept, party.seats);
  party.destination = draft.destination;
  party.members = line.members;
  party.seats = line.seats;
  if (draft.retreat.length > 0) party.retreat = draft.retreat.map(cloneRetreat);
}

// The party's members and seats: the chosen ones first, then the members kept while they cannot go out, for as long as
// the party has places. A kept member whose seat a chosen one took gets the lowest open seat, so the party never grows
// past what the guild may send and no two members share a seat once everyone is back.
function lineUp(
  progress: GuildProgress,
  chosen: readonly string[],
  chosenSeats: Readonly<Record<string, Seat>>,
  kept: readonly string[],
  keptSeats: Readonly<Record<string, Seat>>,
): { members: string[]; seats: Record<string, Seat> } {
  const members = [...chosen, ...kept.slice(0, Math.max(0, partySeats(progress.cleared) - chosen.length))];
  const seats: Record<string, Seat> = {};
  const used = new Set<Seat>();
  for (const id of members) {
    const seat = chosen.includes(id) ? chosenSeats[id] : keptSeats[id];
    if (seat === undefined || used.has(seat)) continue;
    seats[id] = seat;
    used.add(seat);
  }
  for (const id of members) {
    if (seats[id] !== undefined) continue;
    const seat = SEATS.find(item => !used.has(item));
    if (seat === undefined) break;
    seats[id] = seat;
    used.add(seat);
  }
  const order = new Map(members.map((id, index) => [id, index]));
  members.sort((a, b) => (seats[a] ?? 100 + order.get(a)!) - (seats[b] ?? 100 + order.get(b)!));
  return { members, seats };
}

// Keep the list inside the war room's places and give each member to one party only. A party id the list holds
// twice keeps its first, and a member the guild no longer has leaves its party.
export function normalizeDiveParties(progress: GuildProgress): void {
  const cap = partyGroupCap(progress);
  const ids = new Set<string>();
  const members = new Set<string>();
  const parties: DiveParty[] = [];
  for (const party of progress.diveParties) {
    if (parties.length >= cap || ids.has(party.id)) continue;
    ids.add(party.id);
    const kept = party.members.filter(id => {
      if (!progress.roster.includes(id) || members.has(id)) return false;
      members.add(id);
      return true;
    });
    const seats: Record<string, Seat> = {};
    for (const id of kept) {
      const seat = party.seats[id];
      if (seat !== undefined) seats[id] = seat;
    }
    parties.push({ id: party.id, destination: party.destination, members: kept, seats, retreat: party.retreat });
  }
  progress.diveParties = parties;
}

// Keep the party that just set out for a dungeon. A party id names the list entry it came from; without one, a dungeon
// keeps one party and the new members, seats and retreat rows take it. A member already in the party who cannot go out
// keeps its place, so being out, stranded or downed does not take it off the list.
export function rememberDiveParty(
  progress: GuildProgress,
  dungeon: DungeonId,
  members: readonly GuildDiveMember[],
  retreat: readonly RetreatRule[],
  partyId?: string,
): DiveParty | null {
  const ordered = [...members].sort((a, b) => a.seat - b.seat);
  const at = partyId
    ? progress.diveParties.findIndex(party => party.id === partyId)
    : progress.diveParties.findIndex(party => party.destination === dungeon);
  const existing = at >= 0 ? progress.diveParties[at] : undefined;
  const sent = ordered.map(member => member.id);
  const ready = new Set(readyMemberIds(progress));
  const kept = (existing?.members ?? []).filter(
    id => !sent.includes(id) && progress.roster.includes(id) && !ready.has(id),
  );
  const sentSeats = Object.fromEntries(ordered.map(member => [member.id, member.seat]));
  const line = lineUp(progress, sent, sentSeats, kept, existing?.seats ?? {});
  const party: DiveParty = {
    id: partyId ?? progress.diveParties[at]?.id ?? nextDivePartyId(progress),
    destination: dungeon,
    members: line.members,
    seats: line.seats,
    retreat: retreat.map(cloneRetreat),
  };
  if (at >= 0) progress.diveParties[at] = party;
  else progress.diveParties.push(party);
  normalizeDiveParties(progress);
  return progress.diveParties.find(item => item.id === party.id) ?? null;
}

export function diveDeparture(progress: GuildProgress, dungeon: DungeonId): DiveDeparture {
  const saved = divePartyFor(progress, dungeon);
  if (saved && saved.members.length > 0) return divePartyDeparture(progress, saved);
  const capacity = partySeats(progress.cleared);
  const arena = deployedMembers(progress)
    .map(member => member.id)
    .filter(id => memberDef(progress, id) !== undefined)
    .slice(0, capacity);
  let picks: string[];
  let seats: Record<string, Seat>;
  if (arena.length > 0) {
    picks = arena;
    seats = {};
    for (const id of picks) {
      const seat = progress.arenaParty.seats[id];
      if (seat !== undefined) seats[id] = seat;
    }
  } else {
    picks = readyMemberIds(progress)
      .filter(id => memberDef(progress, id) !== undefined)
      .slice(0, capacity);
    seats = draftSeats(progress, picks);
    picks.sort((a, b) => (seats[a] ?? 1) - (seats[b] ?? 1));
  }
  const retreat = saved && saved.retreat.length > 0 ? saved.retreat.map(cloneRetreat) : [cloneRetreat(INITIAL_RETREAT)];
  return { picks, seats, retreat, remembered: saved !== null };
}

// Seats for a draft of ready members who do not all sit in the arena party: the same formation rules as the arena.
function draftSeats(progress: GuildProgress, picks: readonly string[]): Record<string, Seat> {
  const draft: GuildProgress = {
    ...progress,
    arenaParty: { id: 'dive-draft', destination: 'arena', members: [...picks], seats: {}, retreat: [] },
  };
  normalizeFormation(draft);
  const seats: Record<string, Seat> = {};
  for (const id of picks) {
    const seat = draft.arenaParty.seats[id];
    if (seat !== undefined) seats[id] = seat;
  }
  return seats;
}

// The departure screen's choice for one remembered party: its own members who can go out now, in their seats, and its
// retreat rows. A member who cannot go out leaves an empty seat behind.
export function divePartyDeparture(progress: GuildProgress, party: DiveParty): DiveDeparture {
  const ready = new Set(readyMemberIds(progress));
  const picks = party.members.filter(
    (id, at) => memberDef(progress, id) !== undefined && ready.has(id) && party.members.indexOf(id) === at,
  );
  // A saved party may still name more members than the guild can send at once.
  picks.splice(partySeats(progress.cleared));
  const seats: Record<string, Seat> = {};
  for (const id of picks) {
    const seat = party.seats[id];
    if (seat !== undefined) seats[id] = seat;
  }
  picks.sort((a, b) => (seats[a] ?? 1) - (seats[b] ?? 1));
  return {
    picks,
    seats,
    retreat: party.retreat.length > 0 ? party.retreat.map(cloneRetreat) : [cloneRetreat(INITIAL_RETREAT)],
    remembered: true,
  };
}

function readPartySeats(raw: Readonly<Record<string, Seat>> | undefined): Record<string, Seat> {
  const seats: Record<string, Seat> = {};
  if (!raw) return seats;
  for (const [id, seat] of Object.entries(raw)) seats[id] = seat;
  return seats;
}

function nextDivePartyId(progress: GuildProgress): string {
  let most = 0;
  for (const party of progress.diveParties) {
    if (!party.id.startsWith(DIVE_PARTY_ID)) continue;
    const number = Number(party.id.slice(DIVE_PARTY_ID.length));
    if (Number.isFinite(number)) most = Math.max(most, number);
  }
  return `${DIVE_PARTY_ID}${most + 1}`;
}
