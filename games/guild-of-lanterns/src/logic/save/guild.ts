// The guild's save shape: the arena's cleared count, the conquered leagues, the archive, the roster, who goes out and
// the rules each member keeps. The shape and the reading of an older save stay here, without a page, so a test can read
// one without localStorage. ui/app/storage.ts writes it. A save from an older version starts from the beginning.
import { RETREAT_KINDS, type GambitRule, type RetreatRule } from '../../data/gambits.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { WIPE_TUNE } from '../../data/dive.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { LEAGUES } from '../../data/leagues.ts';
import { INITIAL_MEMBERS, ROSTER, ROSTER_ORDER, isSeat } from '../../data/roster.ts';
import {
  arenaParts,
  conqueredLeagues,
  createGuildProgress,
  dropUsedFresh,
  normalizeFormation,
  normalizeGuildRules,
  normalizeMemberRules,
  partySeats,
  refreshOpenDungeons,
  rosterFor,
  type GuildProgress,
  type StrandedMember,
} from '../arena.ts';
import type { GuildDive, GuildDiveMember } from '../dive.ts';
import { clampExperience, memberLevelCap } from '../growth.ts';
import { masteryRankCap } from '../mastery.ts';
import type { DungeonId, Seat } from '../../data/types.ts';
import { ACTION_KINDS, CONDITION_KINDS, parseGambitRule } from './page.ts';

export const ARENA_SAVE_KEY = 'guild-of-lanterns/arena';
export const ARENA_SAVE_VERSION = 9;

export interface RawGuildSave {
  v?: unknown;
  cleared?: unknown;
  conquered?: unknown;
  roster?: unknown;
  party?: unknown;
  seats?: unknown;
  rows?: unknown;
  rules?: unknown;
  fresh?: unknown;
  dungeons?: unknown;
  dives?: unknown;
  stranded?: unknown;
  downed?: unknown;
  memberExp?: unknown;
  materials?: unknown;
  introClosed?: unknown;
  clearSeen?: unknown;
}

export function defaultGuildSave(): GuildProgress {
  return createGuildProgress();
}

// The guild as the page reads it: the saved values converted to the current shape, or a new guild for an older save.
export function readGuildSave(data: RawGuildSave, raw: RawGuildSave | null): GuildProgress {
  // The conditions a member may use no longer come from the saved archive, so a save from an older version starts from
  // the beginning.
  if (raw !== null && raw.v !== ARENA_SAVE_VERSION) return createGuildProgress();
  const cleared = clampCleared(data.cleared);
  const conquered = readConquered(data.conquered, cleared);
  const roster = readRoster(data.roster, cleared, conquered);
  const rules = readRules(data.rules, cleared, roster, conquered.length);
  // A save from before the party choice has no party of its own, so it sends the members it used to send. Using the
  // merged default here would make an old save look like a new one and leave the last of its four on the bench. A new
  // game has no saved object at all and starts from the default party.
  const savedParty = raw === null ? data.party : 'party' in raw ? data.party : undefined;
  const savedSeats = raw === null ? data.seats : 'seats' in raw ? data.seats : undefined;
  const party = readParty(savedParty, roster, partySeats(cleared));
  const downed = readDowned(data.downed, roster);
  const progress: GuildProgress = {
    cleared,
    conquered,
    roster,
    party,
    seats: readSeats(savedSeats, data.rows, party),
    rules,
    fresh: Array.isArray(data.fresh) ? data.fresh.filter(isString).filter(isSkillKey).filter(unique) : [],
    dungeons: [],
    dives: readDives(data.dives, rules),
    stranded: readStranded(data.stranded, roster, downed),
    downed,
    memberExp: readMemberExp(data.memberExp, conquered.length),
    materials: readCount(data.materials),
    introClosed: data.introClosed === true,
    clearSeen: data.clearSeen === true,
  };
  refreshOpenDungeons(progress);
  normalizeFormation(progress);
  normalizeGuildRules(progress);
  dropUsedFresh(progress.rules, progress.fresh);
  return progress;
}

// The shape written to the store: the current version and the fields a later read needs.
export function guildSaveShape(progress: GuildProgress): Record<string, unknown> {
  return {
    v: ARENA_SAVE_VERSION,
    cleared: progress.cleared,
    conquered: progress.conquered,
    roster: progress.roster,
    party: progress.party,
    seats: progress.seats,
    rules: progress.rules,
    fresh: progress.fresh,
    dungeons: progress.dungeons,
    dives: progress.dives.map(dive => ({
      dungeon: dive.dungeon,
      floorIndex: dive.floorIndex,
      seed: dive.seed,
      members: dive.members,
      rules: dive.rules,
      retreat: dive.retreat,
      depth: dive.depth,
    })),
    stranded: progress.stranded,
    downed: progress.downed,
    memberExp: progress.memberExp,
    materials: progress.materials,
    introClosed: progress.introClosed,
    clearSeen: progress.clearSeen,
  };
}

// The leagues whose matches are all won. The save also names them, but the cleared count is what the matches read, so
// a league the count does not reach is never trusted.
function readConquered(_raw: unknown, cleared: number): string[] {
  const ids = new Set(conqueredLeagues(cleared).map(league => league.id));
  return LEAGUES.map(league => league.id).filter(id => ids.has(id));
}

// The guild always has its first members; a conquered league adds the member it names.
function readRoster(raw: unknown, cleared: number, conquered: readonly string[]): string[] {
  const ids = new Set<string>([...INITIAL_MEMBERS, ...rosterFor(cleared)]);
  for (const league of LEAGUES) {
    if (conquered.includes(league.id) && league.recruit) ids.add(league.recruit);
  }
  if (Array.isArray(raw)) {
    for (const id of raw) if (isString(id) && ROSTER[id]) ids.add(id);
  }
  return ROSTER_ORDER.filter(id => ids.has(id));
}

// The rules are kept per member. An older save kept one list per party slot, but an older save now starts fresh, so
// only the per-member lists are read here. A list with a part the archive no longer holds falls back in normalize.
function readRules(
  raw: unknown,
  cleared: number,
  roster: readonly string[],
  conquered: number,
): Record<string, GambitRule[]> {
  const parts = arenaParts(cleared, roster);
  const out: Record<string, GambitRule[]> = {};
  const lists = new Map<string, readonly unknown[]>();
  if (raw && typeof raw === 'object') {
    for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
      if (Array.isArray(list)) lists.set(id, list);
    }
  }
  for (const id of roster) {
    const member = ROSTER[id];
    if (!member) continue;
    const parsed: GambitRule[] = [];
    for (const item of lists.get(id) ?? []) {
      const rule = parseGambitRule(item, member.classKind);
      if (rule) parsed.push(rule);
    }
    const rank = masteryRankCap(conquered);
    out[id] = normalizeMemberRules(parsed, parts, member, rank);
  }
  return out;
}

// The members who go out: the saved ones that are in the guild, up to the seats, at least one, kept in the saved order
// so the formation's line survives. A save without a usable party sends the first members, but an explicitly empty
// party stays empty. An older save that sent more than the seats allow loses its last members to the bench.
function readParty(raw: unknown, roster: readonly string[], seats: number): string[] {
  // An empty party is a choice: every member who was out is stranded or downed, and nobody has been sent yet.
  if (Array.isArray(raw) && raw.length === 0) return [];
  const ids: string[] = [];
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (isString(id) && roster.includes(id) && !ids.includes(id)) ids.push(id);
      if (ids.length >= seats) break;
    }
  }
  if (ids.length === 0) return roster.slice(0, seats);
  return ids;
}

// The seat each member sits in. A save from before the seat grid has rows and a line order instead, so its front members
// take seats from 1 and its back members from 4, in that order.
function readSeats(rawSeats: unknown, rawRows: unknown, party: readonly string[]): Record<string, Seat> {
  const seats: Record<string, Seat> = {};
  if (rawSeats && typeof rawSeats === 'object') {
    const used = new Set<Seat>();
    for (const id of party) {
      const value = (rawSeats as Record<string, unknown>)[id];
      if (!isSeat(value) || used.has(value)) continue;
      seats[id] = value;
      used.add(value);
    }
    return seats;
  }
  const rows = rawRows && typeof rawRows === 'object' ? (rawRows as Record<string, unknown>) : {};
  let front = 1;
  let back = 4;
  for (const id of party) {
    const raw = rows[id];
    const row = raw === 'front' || raw === 'back' ? raw : (ROSTER[id]?.row ?? 'front');
    if (row === 'front') {
      seats[id] = Math.min(3, front++) as Seat;
    } else {
      seats[id] = Math.min(6, back++) as Seat;
    }
  }
  return seats;
}

// The dives in progress. A dive names the dungeon, the next floor, the seed, the members in their seats, the rules they
// took into it and the retreat rows. A dive that no longer fits the dungeon table is dropped.
function readDives(raw: unknown, guildRules: Readonly<Record<string, readonly GambitRule[]>>): GuildDive[] {
  if (!Array.isArray(raw)) return [];
  const dives: GuildDive[] = [];
  for (const item of raw) {
    const dive = readDive(item, guildRules);
    if (dive) dives.push(dive);
  }
  return dives;
}

function readDive(raw: unknown, guildRules: Readonly<Record<string, readonly GambitRule[]>>): GuildDive | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.dungeon !== 'string' || !(value.dungeon in DUNGEONS)) return null;
  const dungeon = value.dungeon as DungeonId;
  const floors = DUNGEONS[dungeon].floors.length;
  if (!Array.isArray(value.members)) return null;
  const members: GuildDiveMember[] = [];
  for (const entry of value.members) {
    const member = readDiveMember(entry);
    if (!member) return null;
    members.push(member);
  }
  if (members.length === 0) return null;
  return {
    dungeon,
    floorIndex: clampCount(value.floorIndex, 0, floors - 1),
    seed: readSeed(value.seed),
    members,
    rules: readDiveRules(value.rules, members, guildRules),
    retreat: readRetreatRules(value.retreat, floors),
    records: [],
    depth: clampCount(value.depth, 0, floors),
    end: null,
    exp: 0,
    money: 0,
  };
}

// The rules a saved dive carries. A dive from an older save has none, so it takes the guild's rules for its members
// once when it is read. Either way the dive keeps its own copy.
function readDiveRules(
  raw: unknown,
  members: readonly GuildDiveMember[],
  guildRules: Readonly<Record<string, readonly GambitRule[]>>,
): Record<string, GambitRule[]> {
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const rules: Record<string, GambitRule[]> = {};
  for (const member of members) {
    const def = ROSTER[member.id];
    if (!def) continue;
    const rawList = saved ? saved[member.id] : undefined;
    const list: readonly unknown[] = Array.isArray(rawList) ? rawList : (guildRules[member.id] ?? []);
    const kept: GambitRule[] = [];
    for (const item of list) {
      const rule = parseGambitRule(item, def.classKind);
      if (rule) kept.push(rule);
    }
    rules[member.id] = kept;
  }
  return rules;
}

function readDiveMember(raw: unknown): GuildDiveMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== 'string' || !ROSTER[value.id] || !isSeat(value.seat)) return null;
  const hp = readNumber(value.hp);
  const mp = readNumber(value.mp);
  const spirit = readNumber(value.spirit);
  if (hp === null || mp === null || spirit === null) return null;
  return {
    id: value.id,
    seat: value.seat,
    hp: Math.max(0, Math.round(hp)),
    mp: Math.max(0, Math.round(mp)),
    spirit: Math.max(0, Math.round(spirit)),
    alive: value.alive === true,
  };
}

function readRetreatRules(raw: unknown, floors: number): RetreatRule[] {
  if (!Array.isArray(raw)) return [{ when: { kind: 'never' } }];
  const rules: RetreatRule[] = [];
  for (const item of raw) {
    const rule = readRetreatRule(item, floors);
    if (rule) rules.push(rule);
  }
  return rules.length > 0 ? rules : [{ when: { kind: 'never' } }];
}

function readRetreatRule(raw: unknown, floors: number): RetreatRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const when = (raw as { when?: unknown }).when;
  if (!when || typeof when !== 'object') return null;
  const value = when as { kind?: unknown; floor?: unknown; pct?: unknown };
  if (typeof value.kind !== 'string' || !(RETREAT_KINDS as readonly string[]).includes(value.kind)) return null;
  if (value.kind === 'reachedFloor') {
    const floor = readNumber(value.floor);
    if (floor === null) return null;
    return { when: { kind: 'reachedFloor', floor: clampCount(floor, 1, floors) } };
  }
  if (value.kind === 'allyHpBelow' || value.kind === 'mageMpBelow') {
    const pct = readNumber(value.pct);
    if (pct === null) return null;
    return { when: { kind: value.kind, pct: clampCount(pct, 1, 100) } };
  }
  if (value.kind === 'allyFell' || value.kind === 'never') return { when: { kind: value.kind } };
  return null;
}

// The rescued members waiting for a revive: names still in the guild, once each.
function readDowned(raw: unknown, roster: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isString)
    .filter(id => roster.includes(id))
    .filter(unique);
}

// The stranded members: each names a floor of a dungeon the game knows and the waits it has left.
function readStranded(
  raw: unknown,
  roster: readonly string[],
  downed: readonly string[],
): Record<string, StrandedMember> {
  const stranded: Record<string, StrandedMember> = {};
  if (!raw || typeof raw !== 'object') return stranded;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!roster.includes(id) || downed.includes(id) || !value || typeof value !== 'object') continue;
    const entry = value as { dungeon?: unknown; floor?: unknown; left?: unknown };
    if (typeof entry.dungeon !== 'string' || !(entry.dungeon in DUNGEONS)) continue;
    const dungeon = entry.dungeon as DungeonId;
    const floor = readNumber(entry.floor);
    const left = readNumber(entry.left);
    if (floor === null || left === null) continue;
    const floors = DUNGEONS[dungeon].floors.length;
    stranded[id] = {
      dungeon,
      floor: clampCount(floor, 1, floors),
      left: clampCount(left, 1, WIPE_TUNE.lostAfter),
    };
  }
  return stranded;
}

function readMemberExp(raw: unknown, conquered: number): Record<string, number> {
  const exp: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return exp;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!ROSTER[id]) continue;
    exp[id] = clampExperience(readCount(value), memberLevelCap(conquered, id));
  }
  return exp;
}

function readCount(value: unknown): number {
  const number = readNumber(value);
  return number === null ? 0 : Math.max(0, Math.floor(number));
}

function clampCount(value: unknown, min: number, max: number): number {
  const number = readNumber(value);
  if (number === null) return min;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function readSeed(value: unknown): number {
  const number = readNumber(value);
  return number === null ? 0 : number >>> 0;
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isSkillKey(key: string): boolean {
  const [kind, value] = key.split(':');
  if (!value) return false;
  if (kind === 'condition') return (CONDITION_KINDS as readonly string[]).includes(value);
  if (kind === 'action') return (ACTION_KINDS as readonly string[]).includes(value);
  return false;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function unique(value: string, at: number, list: readonly string[]): boolean {
  return list.indexOf(value) === at;
}

function clampCleared(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(ARENA_MATCHES.length, Math.round(value)));
}
