// The arena's matches are grouped into leagues, each with a theme and the one member its conquest brings. Everything
// here is provisional (仮). A league's matches keep the arena's own order.
import { ARENA_MATCHES, type ArenaPart } from './arena.ts';

// A conquest offers this many of its candidates, and the player keeps this many.
export const REWARD_OFFER_COUNT = 3; // 仮
export const REWARD_PICK_COUNT = 2; // 仮

export interface League {
  id: string;
  matchIds: readonly string[];
  recruit: string | null; // a member id from ROSTER, or null for a league that adds no one
}

export const LEAGUES: readonly League[] = [
  // The first matches: soldiers, a golem and the hall of healers.
  { id: 'novice', matchIds: ['yard', 'sky', 'healers'], recruit: 'cleric-1' },
  // The wolves, the storm and the stone wall.
  { id: 'horde', matchIds: ['swarm', 'horde', 'gale', 'wall'], recruit: 'archer-2' },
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

// Only the first league still rewards a match win. Later matches' parts become the conquest candidates of the
// league before them, so a match there adds nothing by itself.
export function matchGrantsReward(index: number): boolean {
  const id = ARENA_MATCHES[index]?.id;
  const first = LEAGUES[0];
  return id !== undefined && first !== undefined && first.matchIds.includes(id);
}

// The parts the next league's matches carry: they are what this league's conquest offers. A rule slot is not a
// choice, so the conquest always grants it.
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

// The order the conquest shows its candidates in. The first three are the ones a conquest can offer, so the parts
// every match of the next league needs come first. A key missing from a league's list keeps the match's own order.
const CANDIDATE_ORDER: Record<string, readonly string[]> = {
  novice: [
    'condition:enemyWeakTo',
    'action:fireAttack',
    'condition:alwaysSelf',
    'action:lightAttack',
    'action:heavyBlow',
    'condition:toughEnemy',
    'action:taunt',
  ],
};

export function leagueCandidateParts(league: League): ArenaPart[] {
  return leagueRewardParts(league).filter(part => part.kind === 'condition' || part.kind === 'action');
}

export function leagueAlwaysParts(league: League): ArenaPart[] {
  return leagueRewardParts(league).filter(part => part.kind === 'slots' || part.kind === 'seats');
}

// The key the save and the archive use for a condition or an action. A part that is not a skill has no key.
export function rewardPartKey(part: ArenaPart): string | null {
  if (part.kind === 'condition') return `condition:${part.condition}`;
  if (part.kind === 'action') return `action:${part.action}`;
  return null;
}

export function leagueCandidateKeys(league: League): string[] {
  const keys: string[] = [];
  for (const part of leagueCandidateParts(league)) {
    const key = rewardPartKey(part);
    if (key && !keys.includes(key)) keys.push(key);
  }
  const order = CANDIDATE_ORDER[league.id] ?? [];
  return [...order.filter(key => keys.includes(key)), ...keys.filter(key => !order.includes(key))];
}

// The part a saved key names, looked up among every league's candidates.
export function rewardPartByKey(key: string): ArenaPart | null {
  for (const league of LEAGUES) {
    for (const part of leagueCandidateParts(league)) {
      if (rewardPartKey(part) === key) return part;
    }
  }
  return null;
}

// Every candidate key in the same order the tables hold them.
export function allCandidateKeys(): string[] {
  const keys: string[] = [];
  for (const league of LEAGUES) {
    for (const key of leagueCandidateKeys(league)) {
      if (!keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}
