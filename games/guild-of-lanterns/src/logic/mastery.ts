// A companion's mastery: the rank the conquered leagues open and what the rank opens. It reads the data tables only
// and draws nothing.
import { actionAllowed, type ActionKind } from '../data/gambits.ts';
import { MASTERY_TUNE } from '../data/tune.ts';
import { memberElementAllowed, memberMasteryActions, temperamentAllows, type GuildMember } from '../data/roster.ts';
import { elementOfAction } from './elements.ts';

// The point tables are no longer read by the arena: its rank comes from the conquered leagues alone. They stay for
// the dungeon, which may grow a member by points.

// The rank thresholds the member reads: its own table, or the game's.
export function masteryThresholds(member: GuildMember): readonly number[] {
  return member.masteryThresholds ?? MASTERY_TUNE.thresholds;
}

// The rank the points reach inside the member's table. The arena does not call this now.
export function masteryRankForPoints(member: GuildMember, points: number): number {
  const thresholds = masteryThresholds(member);
  let rank = 1;
  for (let i = 1; i < thresholds.length; i++) {
    if (points >= thresholds[i]!) rank = i + 1;
  }
  return Math.min(rank, thresholds.length);
}

// The rank a conquest count opens: one rank plus the conquests. This is the member's whole rank in the arena.
export function masteryRankCap(conquered: number): number {
  const cap = Math.max(0, conquered) * MASTERY_TUNE.capPerLeague + 1;
  return Math.min(cap, MASTERY_TUNE.thresholds.length);
}

// The conquests the guild still needs before a rank opens: the rank asks that many steps up the cap, and the guild keeps
// the conquests it has. A rank already open needs none.
export function conquestsUntilRank(conquered: number, rank: number): number {
  const needed = Math.ceil((rank - 1) / MASTERY_TUNE.capPerLeague);
  return Math.max(0, needed - Math.max(0, Math.floor(conquered)));
}

// How many rule slots the rank adds.
export function masterySlotBonus(rank: number): number {
  return MASTERY_TUNE.slotRanks.filter(at => rank >= at).length;
}

// The share a rank adds to HP and attack.
export function masteryStatMul(rank: number): number {
  return 1 + Math.max(0, rank - 1) * MASTERY_TUNE.statPerRank;
}

// The actions a rank newly opens, kept to what the member's class, temperament and attributes allow.
export function newMasteryActions(member: GuildMember, before: number, after: number): ActionKind[] {
  const held = memberMasteryActions(member, before);
  return memberMasteryActions(member, after).filter(
    action =>
      !held.includes(action) &&
      actionAllowed(member.classKind, action) &&
      temperamentAllows(member.temperament, action) &&
      masteryActionElementAllowed(member, action),
  );
}

function masteryActionElementAllowed(member: GuildMember, action: ActionKind): boolean {
  const element = elementOfAction(action);
  return element === null || memberElementAllowed(member, element);
}
