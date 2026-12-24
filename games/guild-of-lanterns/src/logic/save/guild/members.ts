// Reads the people a save holds: the members with their look, growth and inheritance, the scout candidates, the roster
// and who left or retired.
import { CLASSES } from '../../../data/classes.ts';
import { ALLY_ELEMENTS } from '../../../data/elements.ts';
import type { ActionKind, ConditionKind } from '../../../data/gambits.ts';
import {
  APTITUDE_STATS,
  GROWTH_PACE,
  GROWTH_TUNE,
  zeroAptitude,
  type GrowthKind,
  type MemberAptitude,
} from '../../../data/growth.ts';
import { INHERITANCE_TUNE, SCOUT_TUNE, type InheritanceKind, type MemberInheritance } from '../../../data/guild.ts';
import { LEAGUES } from '../../../data/leagues.ts';
import { MEMBER_GROWTH_POOL } from '../../../data/memberPool.ts';
import {
  CLASS_MASTERY_STEPS,
  INITIAL_MEMBERS,
  ORIGINAL_FACE_COLOR,
  ROSTER,
  ROSTER_ORDER,
  TEMPERAMENTS,
  type GuildMember,
  type Temperament,
} from '../../../data/roster.ts';
import type { ClassKind, Element } from '../../../data/types.ts';
import { clampExperience, memberLevelCap } from '../../growth.ts';
import { guildMembers, takenFor } from '../../guild/memberPool.ts';
import { scoutCandidates, scoutPrice, type ScoutCandidate } from '../../guild/scout.ts';
import { ACTION_KINDS, CONDITION_KINDS } from '../page.ts';
import { clampCount, isString, readCount, readNumber, unique } from './values.ts';

// The members the guild can name: the eight slots, filled from the save or from the guild's seed when a row is
// missing, and every scout it hired. A row whose shape or slot class no longer fits is dropped.
export function readMembers(raw: unknown, seed: number): Record<string, GuildMember> {
  const drawn = guildMembers(seed);
  const members: Record<string, GuildMember> = {};
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const id of ROSTER_ORDER) {
    const member = readMember(id, saved[id]) ?? drawn[id];
    if (member) members[id] = member;
  }
  for (const [id, value] of Object.entries(saved)) {
    if (ROSTER_ORDER.includes(id)) continue;
    const member = readMember(id, value);
    if (member) members[id] = member;
  }
  return members;
}

function readMember(id: string, raw: unknown): GuildMember | null {
  if (!isMemberId(id) || !raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const slot = ROSTER[id];
  if (slot && value.classKind !== slot.classKind) return null;
  if (typeof value.classKind !== 'string' || !(value.classKind in CLASSES)) return null;
  if (value.row !== 'front' && value.row !== 'back') return null;
  if (typeof value.temperament !== 'string' || !(value.temperament in TEMPERAMENTS)) return null;
  if (typeof value.growthKind !== 'string' || !(value.growthKind in GROWTH_PACE)) return null;
  if (typeof value.condition !== 'string' || !(CONDITION_KINDS as readonly string[]).includes(value.condition)) {
    return null;
  }
  const growthCap = readNumber(value.growthCap);
  const name = typeof value.name === 'string' ? value.name : '';
  const face = typeof value.face === 'string' ? value.face : '';
  if (growthCap === null || name === '' || face === '') return null;
  const elements = readScoutElements(value.elements);
  const inheritance = readMemberInheritance(value.inheritance);
  return {
    id,
    classKind: value.classKind as ClassKind,
    row: value.row,
    temperament: value.temperament as Temperament,
    ...(value.classKind === 'mage' && elements.length > 0 ? { elements } : {}),
    mastery: slot?.mastery ?? CLASS_MASTERY_STEPS[value.classKind as ClassKind],
    name,
    face,
    faceColor: readFaceColor(value.faceColor),
    growthKind: value.growthKind as GrowthKind,
    growthCap: clampCount(growthCap, 1, MEMBER_GROWTH_POOL.capMax),
    aptitude: readAptitude(value.aptitude),
    ...(Object.keys(inheritance).length > 0 ? { inheritance } : {}),
    condition: value.condition as ConditionKind,
  };
}

function isMemberId(id: string): boolean {
  return ROSTER_ORDER.includes(id) || isScoutId(id);
}

function isScoutId(id: string): boolean {
  return /^scout-\d+-\d+$/.test(id);
}

// The candidates the desk holds: an absent list rebuilds the seed's three, and an empty list stays empty after a hire.
// A rebuilt desk keeps away from the names and faces the guild already shows.
export function readScouts(
  raw: unknown,
  conquered: number,
  seed: number,
  members: Readonly<Record<string, GuildMember>>,
): ScoutCandidate[] {
  if (!Array.isArray(raw)) return scoutCandidates(seed, conquered, takenFor(members));
  const scouts: ScoutCandidate[] = [];
  for (const item of raw) {
    const candidate = readScoutCandidate(item);
    if (candidate) scouts.push(candidate);
  }
  return scouts;
}

function readScoutCandidate(raw: unknown): ScoutCandidate | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== 'string' || !isScoutId(value.id)) return null;
  if (typeof value.name !== 'string' || value.name === '') return null;
  if (typeof value.face !== 'string' || value.face === '') return null;
  if (typeof value.classKind !== 'string' || !(value.classKind in CLASSES)) return null;
  if (typeof value.temperament !== 'string' || !(value.temperament in TEMPERAMENTS)) return null;
  if (typeof value.growthKind !== 'string' || !(value.growthKind in GROWTH_PACE)) return null;
  if (typeof value.condition !== 'string' || !(CONDITION_KINDS as readonly string[]).includes(value.condition)) {
    return null;
  }
  const level = readNumber(value.level);
  const growthCap = readNumber(value.growthCap);
  if (level === null || growthCap === null) return null;
  const cappedLevel = clampCount(level, 1, GROWTH_TUNE.maxLevel);
  const cappedGrowth = clampCount(growthCap, cappedLevel, MEMBER_GROWTH_POOL.capMax);
  const aptitude = readAptitude(value.aptitude);
  const elements = readScoutElements(value.elements);
  return {
    id: value.id,
    name: value.name,
    face: value.face,
    faceColor: readFaceColor(value.faceColor),
    classKind: value.classKind as ClassKind,
    temperament: value.temperament as Temperament,
    ...(value.classKind === 'mage' && elements.length > 0 ? { elements } : {}),
    level: cappedLevel,
    growthKind: value.growthKind as GrowthKind,
    growthCap: cappedGrowth,
    aptitude,
    condition: value.condition as ConditionKind,
    price: scoutPrice(cappedLevel, cappedGrowth, aptitude),
  };
}

function readFaceColor(value: unknown): string {
  return typeof value === 'string' && value !== '' ? value : ORIGINAL_FACE_COLOR;
}

// A saved aptitude: each stat's percentage, held between the pool's least and most, and zero when absent or broken.
function readAptitude(raw: unknown): MemberAptitude {
  const aptitude = zeroAptitude();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return aptitude;
  const saved = raw as Record<string, unknown>;
  const pool = MEMBER_GROWTH_POOL.aptitude;
  for (const stat of pool.stats) {
    const value = readNumber(saved[stat]);
    aptitude[stat] = value === null ? 0 : clampCount(value, pool.minPct, pool.maxPct);
  }
  return aptitude;
}

// A saved inheritance: the ability percentages, the chosen skill and the inherited condition, each held to what the
// game knows.
function readMemberInheritance(raw: unknown): MemberInheritance {
  const inheritance: MemberInheritance = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return inheritance;
  const saved = raw as Record<string, unknown>;
  if (saved.ability && typeof saved.ability === 'object' && !Array.isArray(saved.ability)) {
    const ability = zeroAptitude();
    const values = saved.ability as Record<string, unknown>;
    for (const stat of APTITUDE_STATS) {
      const value = readNumber(values[stat]);
      ability[stat] = value === null ? 0 : Math.max(-100, Math.min(100, value));
    }
    if (Object.values(ability).some(pct => pct !== 0)) inheritance.ability = ability;
  }
  if (typeof saved.skill === 'string' && (ACTION_KINDS as readonly string[]).includes(saved.skill)) {
    inheritance.skill = saved.skill as ActionKind;
  }
  if (typeof saved.condition === 'string' && (CONDITION_KINDS as readonly string[]).includes(saved.condition)) {
    inheritance.condition = saved.condition as ConditionKind;
  }
  if (saved.from && typeof saved.from === 'object' && !Array.isArray(saved.from)) {
    const values = saved.from as Record<string, unknown>;
    const from: Partial<Record<InheritanceKind, string>> = {};
    for (const kind of INHERITANCE_TUNE.kinds) {
      const name = values[kind];
      if (typeof name === 'string' && name !== '') from[kind] = name;
    }
    if (Object.keys(from).length > 0) inheritance.from = from;
  }
  return inheritance;
}

function readScoutElements(raw: unknown): Element[] {
  if (!Array.isArray(raw)) return [];
  const elements: Element[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !(ALLY_ELEMENTS as readonly string[]).includes(item)) continue;
    if (!elements.includes(item as Element)) elements.push(item as Element);
  }
  return elements;
}

export function readScoutSeed(raw: unknown): number {
  const seed = readNumber(raw);
  return seed === null ? SCOUT_TUNE.seed : seed >>> 0;
}

// The guild always has its first members; a conquered league adds the member its slot names. A member the save names
// that the guild holds joins too, and a member that left for good stays out.
export function readRoster(
  raw: unknown,
  conquered: readonly string[],
  departed: readonly string[],
  members: Readonly<Record<string, GuildMember>>,
): string[] {
  const ids = new Set<string>(INITIAL_MEMBERS);
  for (const league of LEAGUES) {
    if (conquered.includes(league.id) && league.recruit) ids.add(league.recruit);
  }
  if (Array.isArray(raw)) {
    for (const id of raw) if (isString(id) && members[id]) ids.add(id);
  }
  for (const id of departed) ids.delete(id);
  return [...ROSTER_ORDER, ...Object.keys(members).filter(id => !ROSTER_ORDER.includes(id))].filter(id => ids.has(id));
}

// The members who left the guild for good. A member the game still knows stays out of the roster.
export function readDeparted(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isString).filter(unique);
}

// The retired members still in the roster, once each.
export function readRetired(raw: unknown, roster: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isString)
    .filter(id => roster.includes(id))
    .filter(unique);
}

export function readMemberExp(
  raw: unknown,
  conquered: number,
  members: Readonly<Record<string, GuildMember>>,
): Record<string, number> {
  const exp: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return exp;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const def = members[id];
    if (!def) continue;
    exp[id] = clampExperience(readCount(value), memberLevelCap(conquered, id, def));
  }
  return exp;
}
