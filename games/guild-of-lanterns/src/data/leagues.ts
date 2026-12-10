// The arena's matches are grouped into leagues, each with a theme and the one member its conquest brings. Everything
// here is provisional (仮). A league's matches keep the arena's own order.
import { ARENA_MATCHES } from './arena.ts';

export interface League {
  id: string;
  matchIds: readonly string[];
  recruit: string | null; // a member id from ROSTER, or null for a league that adds no one
}

export const LEAGUES: readonly League[] = [
  // The first matches: soldiers, a golem and the hall of healers.
  { id: 'novice', matchIds: ['yard', 'sky', 'healers'], recruit: 'archer-2' },
  // The wolves, the storm and the stone wall.
  { id: 'horde', matchIds: ['swarm', 'horde', 'gale', 'wall'], recruit: 'mage-2' },
  // The crypt and the storm below it.
  { id: 'crypt', matchIds: ['crypt', 'cryptDeep', 'stormDeep'], recruit: 'swordsman-3' },
  // The deepest matches, ending at the flood.
  { id: 'deep', matchIds: ['mixedDeep', 'last', 'wornDown', 'wingWall', 'flood'], recruit: null },
];

// A match's place in the arena's fixed order. A missing id reads as -1.
export function matchIndexOf(id: string): number {
  return ARENA_MATCHES.findIndex(match => match.id === id);
}

// The arena indexes a league holds, in the arena's order.
export function leagueMatchIndexes(league: League): number[] {
  return league.matchIds
    .map(matchIndexOf)
    .filter(index => index >= 0)
    .sort((a, b) => a - b);
}

// The league a match belongs to, or null when the tables do not cover it.
export function leagueOfMatch(index: number): League | null {
  for (const league of LEAGUES) {
    if (leagueMatchIndexes(league).includes(index)) return league;
  }
  return null;
}
