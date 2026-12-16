// The arena's matches are grouped into leagues, each with a theme and the one member its conquest brings. Everything
// here is provisional (仮). A league's matches keep the arena's own order.
import { ARENA_MATCHES, type ArenaPart } from './arena.ts';
import type { BossId } from './types.ts';

export type LeagueId = 'novice' | 'horde' | 'crypt' | 'deep';

export interface League {
  id: LeagueId;
  matchIds: readonly string[];
  recruit: string | null; // a member id from ROSTER, or null for a league that adds no one
  bossGate?: BossId; // the dungeon boss the guild must have defeated before the league opens
}

export const LEAGUES: readonly League[] = [
  // The first matches: soldiers, a golem and the hall of healers.
  { id: 'novice', matchIds: ['yard', 'sky', 'healers'], recruit: 'cleric-1' },
  // The wolves, the storm and the stone wall.
  { id: 'horde', matchIds: ['swarm', 'horde', 'gale', 'wall'], recruit: 'archer-2', bossGate: 'forestLord' },
  // The crypt and the storm below it.
  { id: 'crypt', matchIds: ['crypt', 'cryptDeep', 'stormDeep'], recruit: 'mage-2' },
  // The deepest matches, ending at the flood.
  { id: 'deep', matchIds: ['mixedDeep', 'last', 'wornDown', 'wingWall', 'flood'], recruit: 'swordsman-3' },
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

// Only the first league still rewards a match win. Later matches' parts become the conquest reward of the league
// before them, so a match there adds nothing by itself.
export function matchGrantsReward(index: number): boolean {
  const id = ARENA_MATCHES[index]?.id;
  const first = LEAGUES[0];
  return id !== undefined && first !== undefined && first.matchIds.includes(id);
}

// The parts the next league's matches carry: the previous league's conquest grants them.
export function leagueRewardParts(league: League): readonly ArenaPart[] {
  const next = LEAGUES[LEAGUES.indexOf(league) + 1];
  if (!next) return [];
  const parts: ArenaPart[] = [];
  for (const id of next.matchIds) {
    const match = ARENA_MATCHES.find(item => item.id === id);
    if (match) parts.push(...match.reward);
  }
  return parts;
}

export function leagueAlwaysParts(league: League): ArenaPart[] {
  return leagueRewardParts(league).filter(part => part.kind === 'slots' || part.kind === 'seats');
}
