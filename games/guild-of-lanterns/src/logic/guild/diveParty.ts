// The parties the guild remembers for its dungeons: one per dungeon for now, held as a list so a later party can be
// added without changing the shape. A remembered member who cannot go out is left out and its seat stays empty.
import { INITIAL_RETREAT, type RetreatRule } from '../../data/gambits.ts';
import { ROSTER } from '../../data/roster.ts';
import type { DungeonId, Seat } from '../../data/types.ts';
import type { DiveParty, GuildDiveMember } from '../dive.ts';
import { cloneRetreat } from '../retreat.ts';
import { deployedMembers, readyMemberIds, type GuildProgress } from './progress.ts';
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

// The party the guild remembers for a dungeon, or null when it has not sent one yet.
export function divePartyFor(progress: GuildProgress, dungeon: DungeonId): DiveParty | null {
  return progress.diveParties.find(party => party.dungeon === dungeon) ?? null;
}

// Keep the party that just set out for a dungeon. A dungeon keeps one party for now, so the remembered party takes the
// new members, seats and retreat rows.
export function rememberDiveParty(
  progress: GuildProgress,
  dungeon: DungeonId,
  members: readonly GuildDiveMember[],
  retreat: readonly RetreatRule[],
): void {
  const ordered = [...members].sort((a, b) => a.seat - b.seat);
  const party: DiveParty = {
    id: divePartyFor(progress, dungeon)?.id ?? nextDivePartyId(progress),
    dungeon,
    members: ordered.map(member => member.id),
    seats: Object.fromEntries(ordered.map(member => [member.id, member.seat])),
    retreat: retreat.map(cloneRetreat),
  };
  const at = progress.diveParties.findIndex(item => item.dungeon === dungeon);
  if (at >= 0) progress.diveParties[at] = party;
  else progress.diveParties.push(party);
}

export function diveDeparture(progress: GuildProgress, dungeon: DungeonId): DiveDeparture {
  const saved = divePartyFor(progress, dungeon);
  if (saved) {
    const ready = new Set(readyMemberIds(progress));
    const picks = saved.members.filter((id, at) => ROSTER[id] && ready.has(id) && saved.members.indexOf(id) === at);
    const seats: Record<string, Seat> = {};
    for (const id of picks) {
      const seat = saved.seats[id];
      if (seat !== undefined) seats[id] = seat;
    }
    picks.sort((a, b) => (seats[a] ?? 1) - (seats[b] ?? 1));
    return {
      picks,
      seats,
      retreat: saved.retreat.length > 0 ? saved.retreat.map(cloneRetreat) : [cloneRetreat(INITIAL_RETREAT)],
      remembered: true,
    };
  }
  const picks = deployedMembers(progress)
    .map(member => member.id)
    .filter(id => ROSTER[id])
    .slice(0, partySeats(progress.cleared));
  const seats: Record<string, Seat> = {};
  for (const id of picks) {
    const seat = progress.seats[id];
    if (seat !== undefined) seats[id] = seat;
  }
  return { picks, seats, retreat: [cloneRetreat(INITIAL_RETREAT)], remembered: false };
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
