// Reads the arena's side of a save: the cleared matches, the conquered leagues, the defeated bosses and the party the
// arena sends.
import { ARENA_MATCHES } from '../../../data/arena.ts';
import { BOSSES } from '../../../data/bosses.ts';
import { LEAGUES } from '../../../data/leagues.ts';
import { isSeat } from '../../../data/roster.ts';
import type { BossId, Seat } from '../../../data/types.ts';
import { conqueredLeagues, partySeats } from '../../arena.ts';
import type { DiveParty } from '../../dive.ts';
import { isString } from './values.ts';

export function clampCleared(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(ARENA_MATCHES.length, Math.round(value)));
}

// The leagues whose matches are all won. The save also names them, but the cleared count is what the matches read, so
// a league the count does not reach is never trusted.
export function readConquered(_raw: unknown, cleared: number): string[] {
  const ids = new Set(conqueredLeagues(cleared).map(league => league.id));
  return LEAGUES.map(league => league.id).filter(id => ids.has(id));
}

// The bosses the guild has defeated, once each and in the table's order. A boss the game no longer knows is dropped.
export function readBosses(raw: unknown): BossId[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(raw.filter(isString));
  return (Object.keys(BOSSES) as BossId[]).filter(id => ids.has(id));
}

// The arena's party: the saved members that are in the guild, in the saved order, with the seats they took. An
// explicitly empty party stays empty, since every member may be stranded or downed with nobody sent yet. The seats'
// count comes from the conquests, so normalizeFormation later drops the members past it.
export function readArenaParty(raw: unknown, roster: readonly string[], cleared: number): DiveParty {
  const party: DiveParty = { id: 'arena-party', destination: 'arena', members: [], seats: {}, retreat: [] };
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  if (!Array.isArray(value.members)) {
    party.members = roster.slice(0, partySeats(cleared));
    return party;
  }
  const rawSeats = value.seats && typeof value.seats === 'object' ? (value.seats as Record<string, unknown>) : {};
  const used = new Set<Seat>();
  for (const id of value.members) {
    if (!isString(id) || !roster.includes(id) || party.members.includes(id)) continue;
    party.members.push(id);
    const seat = rawSeats[id];
    if (isSeat(seat) && !used.has(seat)) {
      party.seats[id] = seat;
      used.add(seat);
    }
  }
  return party;
}
