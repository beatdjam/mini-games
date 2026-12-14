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

// A member's own growth: how its class values spread over its levels, and the level it can never pass, however many
// leagues are conquered. The personal cap is for the scout that is not built yet; the eight members all grow to the
// deepest guild cap. Everything here is provisional (仮).
export interface MemberGrowth {
  kind: GrowthKind;
  cap: number;
}

export const MEMBER_GROWTH: Readonly<Record<string, MemberGrowth>> = {
  'swordsman-1': { kind: 'early', cap: 30 },
  'swordsman-2': { kind: 'late', cap: 30 },
  'archer-1': { kind: 'normal', cap: 30 },
  'mage-1': { kind: 'early', cap: 30 },
  'cleric-1': { kind: 'normal', cap: 30 },
  'archer-2': { kind: 'late', cap: 30 },
  'mage-2': { kind: 'late', cap: 30 },
  'swordsman-3': { kind: 'normal', cap: 30 },
};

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
  horde: { start: 13, step: 0, max: 13 },
  crypt: { start: 14, step: 0, max: 14 },
  deep: { start: 13, step: 1.7, max: 18 },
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
