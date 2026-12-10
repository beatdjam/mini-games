// A companion's mastery: how many points it has, which rank those points reach, and what the rank opens. It reads the
// data tables only and draws nothing.
import { actionAllowed, type ActionKind } from '../data/gambits.ts';
import { MASTERY_TUNE } from '../data/tune.ts';
import { memberElementAllowed, memberMasteryActions, temperamentAllows, type GuildMember } from '../data/roster.ts';
import { elementOfAction } from './elements.ts';

export interface MasteryStatus {
  rank: number;
  points: number;
  cap: number; // the highest rank the leagues open now
  next: number | null; // the points the next rank needs, or null at the cap or the table's last rank
}

// The rank thresholds the member reads: its own table, or the game's.
export function masteryThresholds(member: GuildMember): readonly number[] {
  return member.masteryThresholds ?? MASTERY_TUNE.thresholds;
}

// The rank the points reach inside the member's table.
export function masteryRankForPoints(member: GuildMember, points: number): number {
  const thresholds = masteryThresholds(member);
  let rank = 1;
  for (let i = 1; i < thresholds.length; i++) {
    if (points >= thresholds[i]!) rank = i + 1;
  }
  return Math.min(rank, thresholds.length);
}

// The cap the conquered leagues open: one rank plus the conquests.
export function masteryRankCap(conquered: number): number {
  const cap = Math.max(0, conquered) * MASTERY_TUNE.capPerLeague + 1;
  return Math.min(cap, MASTERY_TUNE.thresholds.length);
}

// The rank a member shows now: its points, held under the league cap.
export function memberMasteryRank(member: GuildMember, points: number, conquered: number): number {
  return Math.min(masteryRankForPoints(member, points), masteryRankCap(conquered));
}

// The rank, the points and what the next rank needs, for the roster and the build screen.
export function masteryStatus(member: GuildMember, points: number, conquered: number): MasteryStatus {
  const thresholds = masteryThresholds(member);
  const cap = masteryRankCap(conquered);
  const rank = Math.min(masteryRankForPoints(member, points), cap);
  const next = rank < cap && rank < thresholds.length ? (thresholds[rank] ?? null) : null;
  return { rank, points, cap, next };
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
