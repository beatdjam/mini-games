// The guild's growth: the experience a level asks, the level it reaches, the guild's cap and each member's, the pace
// the class growth is spread over, and the level and values the enemies fight with. It reads the tables and never
// draws. Everything here is provisional (仮).
import { ARENA_MATCHES } from '../data/arena.ts';
import {
  ARENA_ENEMY_LEVELS,
  ARENA_MATCH_ENEMY_LEVELS,
  ENEMY_GROWTH,
  GROWTH_DEEP,
  GROWTH_PACE,
  GROWTH_TUNE,
  type GrowthKind,
} from '../data/growth.ts';
import { leagueMatchIndexes, leagueOfMatch } from '../data/leagues.ts';
import { ROSTER } from '../data/roster.ts';
import type { EnemyDef } from '../data/types.ts';

// The experience one level asks, from that level to the next.
export function experienceStep(level: number): number {
  return Math.round(GROWTH_TUNE.expBase * Math.pow(Math.max(1, level), GROWTH_TUNE.expPower));
}

// The experience a member has gathered on reaching this level: level 1 starts at 0.
export function experienceForLevel(level: number): number {
  let total = 0;
  for (let at = 1; at < Math.max(1, Math.floor(level)); at++) total += experienceStep(at);
  return total;
}

// The level a member's gathered experience reaches.
export function levelForExperience(experience: number): number {
  let total = 0;
  for (let level = 1; level < GROWTH_TUNE.maxLevel; level++) {
    total += experienceStep(level);
    if (experience < total) return level;
  }
  return GROWTH_TUNE.maxLevel;
}

// The guild's level cap: the first value for a new guild, and each conquered league raises it to the next.
export function guildLevelCap(conquered: number): number {
  const caps = GROWTH_TUNE.guildLevelCap;
  const at = Math.max(0, Math.min(caps.length - 1, Math.floor(conquered)));
  return caps[at]!;
}

// The pace and the personal cap a member brings. A drawn or scouted member carries its own pair in its profile; a slot
// the tables name falls back to its fixed row, and a member the tables do not name grows normally to the deepest level.
export interface GrowthProfile {
  growthKind?: GrowthKind;
  growthCap?: number;
}

// The member's pace. A member with no profile reads the fixed slot's own pace, or the normal one.
export function memberGrowthKind(id: string, profile?: GrowthProfile): GrowthKind {
  return profile?.growthKind ?? ROSTER[id]?.growthKind ?? 'normal';
}

// The level the member can never pass on its own, however many leagues are conquered.
export function memberPersonalCap(id: string, profile?: GrowthProfile): number {
  return profile?.growthCap ?? ROSTER[id]?.growthCap ?? GROWTH_TUNE.maxLevel;
}

// The level the member can never pass: the smaller of the guild's cap and its own.
export function memberLevelCap(conquered: number, id: string, profile?: GrowthProfile): number {
  return Math.min(guildLevelCap(conquered), memberPersonalCap(id, profile));
}

// The experience a member keeps at this cap: the rest does not go in.
export function clampExperience(experience: number, cap: number): number {
  return Math.min(Math.max(0, Math.floor(experience)), experienceForLevel(cap));
}

// Where a member stands on its way to the next level: the level it reached, the experience it has gathered since,
// and what the next level asks. A member at its cap has no next level.
export interface LevelProgress {
  level: number;
  cap: number;
  atCap: boolean;
  into: number;
  need: number;
}

export function levelProgress(experience: number, cap: number): LevelProgress {
  const top = Math.max(1, Math.min(GROWTH_TUNE.maxLevel, Math.floor(cap)));
  const level = Math.min(levelForExperience(experience), top);
  const need = experienceStep(level);
  const atCap = level >= top;
  const into = atCap ? need : Math.max(0, Math.min(need, Math.floor(experience) - experienceForLevel(level)));
  return { level, cap: top, atCap, into, need };
}

// The weight a level carries on the class growth: each level from 2 to this one is worth its pace's share, so early
// growth is heavy at low levels and late growth at high ones. Past the pace's turn the curve draws toward the normal
// growth so every pace meets it at the deepest level, where `growthDeepMul` keeps the deepest difference.
export function growthWeight(kind: GrowthKind, level: number): number {
  const pace = GROWTH_PACE[kind];
  const top = Math.max(1, Math.floor(level));
  let weight = 0;
  for (let at = 2; at <= top; at++) {
    weight += at <= pace.turnAt ? pace.first : pace.after;
  }
  if (kind === 'normal' || top <= pace.turnAt) return weight;
  const capped = Math.min(top, GROWTH_TUNE.maxLevel);
  const normal = Math.max(0, capped - 1);
  const span = Math.max(1, GROWTH_TUNE.maxLevel - pace.turnAt);
  const toward = Math.max(0, Math.min(1, (capped - pace.turnAt) / span));
  return weight + (normal - weight) * toward;
}

// The share of the deepest difference a level takes: zero to the pace's turn, ramping to the growth kind's
// `GROWTH_DEEP` percentage at the deepest level.
export function growthDeepMul(kind: GrowthKind, level: number): number {
  const pct = GROWTH_DEEP[kind];
  if (pct === 0) return 1;
  const from = GROWTH_PACE.normal.turnAt;
  const span = Math.max(1, GROWTH_TUNE.maxLevel - from);
  const capped = Math.min(Math.max(1, Math.floor(level)), GROWTH_TUNE.maxLevel);
  const toward = Math.max(0, Math.min(1, (capped - from) / span));
  return 1 + (pct / 100) * toward;
}

// The enemy's level for a match in the arena's order: the match's own override when it has one, otherwise the
// league's first match and a step for each next one.
export function arenaEnemyLevel(index: number): number {
  const override = ARENA_MATCH_ENEMY_LEVELS[ARENA_MATCHES[index]?.id ?? ''];
  if (override !== undefined) return override;
  const league = leagueOfMatch(index);
  if (!league) return ENEMY_GROWTH.tableLevel;
  const range = ARENA_ENEMY_LEVELS[league.id];
  const at = Math.max(0, leagueMatchIndexes(league).indexOf(index));
  return Math.min(range.max, Math.floor(range.start + at * range.step));
}

// The enemy's level for a match id. The tool tables name their matches, not their places.
export function arenaEnemyLevelForMatch(id: string): number {
  return arenaEnemyLevel(ARENA_MATCHES.findIndex(match => match.id === id));
}

export interface EnemyStats {
  hp: number;
  atk: number;
  def: number;
  speed: number;
}

// An enemy's values at a level: its table values are written for the table's own level, and each level past it adds
// the growth's share of them.
export function enemyStats(def: EnemyDef, level: number): EnemyStats {
  const grown = Math.max(0, Math.floor(level) - ENEMY_GROWTH.tableLevel);
  return {
    hp: Math.round(def.hp * (1 + ENEMY_GROWTH.hp * grown)),
    atk: def.atk * (1 + ENEMY_GROWTH.atk * grown),
    def: def.def * (1 + ENEMY_GROWTH.def * grown),
    speed: def.speed * (1 + ENEMY_GROWTH.speed * grown),
  };
}
