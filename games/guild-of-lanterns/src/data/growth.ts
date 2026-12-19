// Growth: the experience a level asks, the guild's level cap, each member's pace of growth and personal cap, and the
// level the arena's enemies fight at. Everything here is provisional (仮). The functions that read them live in
// src/logic/growth.ts.
import type { LeagueId } from './leagues.ts';

// How a member's growth is spread over its levels: the share each level carries up to `turnAt`, and the share after it.
// A share of 1 adds the class growth's value for that level. Everything here is provisional (仮).
export interface GrowthPace {
  first: number;
  after: number;
  turnAt: number;
}

// Early growth is large to `turnAt` and small after it; late growth is the other way round; normal keeps the same share
// at every level. Everything here is provisional (仮).
export type GrowthKind = 'early' | 'normal' | 'late';

export const GROWTH_PACE: Readonly<Record<GrowthKind, GrowthPace>> = {
  early: { first: 1.4, after: 0.6, turnAt: 10 },
  normal: { first: 1, after: 1, turnAt: 10 },
  late: { first: 0.6, after: 1.4, turnAt: 10 },
};

// The share the growth kind keeps at the deepest level, in percent of the member's ability: past `turnAt`, the pace
// curves draw together at the normal growth and this share ramps up to the deepest level. Everything here is
// provisional (仮).
export const GROWTH_DEEP: Readonly<Record<GrowthKind, number>> = {
  early: -10,
  normal: 0,
  late: 10,
};

// A member's own lean on its abilities: each of the four stats carries a percentage from the aptitude draw. A member
// with no lean has zero in every stat. Everything here is provisional (仮).
export const APTITUDE_STATS = ['hp', 'atk', 'def', 'speed'] as const;
export type AptitudeStat = (typeof APTITUDE_STATS)[number];
export type MemberAptitude = Record<AptitudeStat, number>;

// A member with no aptitude lean, as a fresh record.
export function zeroAptitude(): MemberAptitude {
  return { hp: 0, atk: 0, def: 0, speed: 0 };
}

// The sum of a member's aptitude percentages, for the scout's price.
export function aptitudeSum(aptitude: Partial<MemberAptitude> | undefined): number {
  return APTITUDE_STATS.reduce((sum, stat) => sum + (aptitude?.[stat] ?? 0), 0);
}

// The experience the next level asks is `expBase × level ^ expPower`, rounded. The guild's level cap starts at the
// first value and each conquered league raises it to the next. Everything here is provisional (仮).
export const GROWTH_TUNE = {
  expBase: 20,
  expPower: 1.5,
  maxLevel: 30,
  guildLevelCap: [5, 10, 15, 20, 30] as const,
} as const;

// The enemy's level by league: its first match fights at `start`, each next match adds `step`, and no match passes
// `max`. Everything here is provisional (仮).
export interface EnemyLevelRange {
  start: number;
  step: number;
  max: number;
}

export const ARENA_ENEMY_LEVELS: Readonly<Record<LeagueId, EnemyLevelRange>> = {
  novice: { start: 3, step: 1, max: 5 },
  horde: { start: 8, step: 1, max: 10 },
  crypt: { start: 14, step: 0, max: 14 },
  deep: { start: 13, step: 1.7, max: 18 },
};

// Matches whose enemy level is set apart from the league's range. Everything here is provisional (仮).
export const ARENA_MATCH_ENEMY_LEVELS: Readonly<Record<string, number>> = {
  cryptDeep: 17,
  last: 19,
  wornDown: 17,
  flood: 20,
};

// An enemy's table values are written for `tableLevel`; each level past it adds the shares below of its own table
// value. A lower level keeps the table values. Everything here is provisional (仮).
export const ENEMY_GROWTH = {
  tableLevel: 3,
  hp: 0.19,
  atk: 0.13,
  def: 0.05,
  speed: 0.005,
} as const;
