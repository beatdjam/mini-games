// The guild's save: the arena's cleared count, the conquered leagues, the archive, the roster, who goes out and the
// rules each member keeps. It uses the engine's store, so an older arena save opens by rebuilding the leagues and the
// archive from the matches it had won.
import { loadStore, saveStore } from '@engine/core/index.ts';
import type { GambitRule } from '../data/gambits.ts';
import { ARENA_MATCHES } from '../data/arena.ts';
import { LEAGUES, REWARD_OFFER_COUNT, rewardPartKey } from '../data/leagues.ts';
import { INITIAL_MEMBERS, ROSTER, ROSTER_ORDER, isSeat } from '../data/roster.ts';
import {
  arenaParts,
  conqueredLeagues,
  createGuildProgress,
  dropUsedFresh,
  normalizeFormation,
  normalizeGuildRules,
  normalizeMemberRules,
  partySeats,
  rosterFor,
  type GuildProgress,
  type RewardOffer,
} from '../logic/arena.ts';
import { masteryRankCap, masteryRankForPoints } from '../logic/mastery.ts';
import { MASTERY_TUNE } from '../data/tune.ts';
import type { Seat } from '../data/types.ts';
import { ACTION_KINDS, CONDITION_KINDS, parseGambitRule } from './save.ts';

export const ARENA_SAVE_KEY = 'guild-of-lanterns/arena';
const ARENA_SAVE_VERSION = 4;

// The parts the older builder earned, read as the part that fills the same role now. A part with no new name is
// dropped.
const LEGACY_SKILL_KEYS: Record<string, string | null> = {
  'condition:enemyExists': 'condition:nearestEnemy',
  'condition:flyingExists': 'condition:flyingEnemy',
  'action:attackFlying': 'condition:flyingEnemy',
  'condition:healerExists': 'condition:healerEnemy',
  'action:attackHealer': 'condition:healerEnemy',
  'condition:toughExists': 'condition:toughEnemy',
  'action:attackTough': 'condition:toughEnemy',
  'action:attackLowestHp': 'condition:lowestHpEnemy',
  'condition:castingExists': 'condition:castingEnemy',
  'condition:allyTargeted': 'condition:enemyTargetingAlly',
  'condition:hordeExists': null,
  'condition:selfResourceAtLeast': null,
  'condition:frontAlliesAtMost': null,
  'condition:selfInFront': null,
  'condition:noReachableEnemy': null,
  'action:attackNearest': null,
};

interface RawSave {
  v?: unknown;
  cleared?: unknown;
  conquered?: unknown;
  roster?: unknown;
  party?: unknown;
  seats?: unknown;
  rows?: unknown;
  rules?: unknown;
  fresh?: unknown;
  chosen?: unknown;
  rewardPool?: unknown;
  offer?: unknown;
  mastery?: unknown;
  introClosed?: unknown;
  clearSeen?: unknown;
}

function defaultGuildSave(): GuildProgress {
  return createGuildProgress();
}

export function loadGuildProgress(): GuildProgress {
  const { data, raw } = loadStore<RawSave>(ARENA_SAVE_KEY, defaultGuildSave);
  const cleared = clampCleared(data.cleared);
  const conquered = readConquered(data.conquered, cleared);
  const roster = readRoster(data.roster, cleared, conquered);
  const mastery = readMastery(data, cleared, roster);
  const chosen = readChosen(data, cleared);
  const rewardPool = readRewardPool(data.rewardPool, chosen);
  const offer = readOffer(data.offer, rewardPool);
  const rules = readRules(data.rules, cleared, chosen, roster, mastery, conquered.length);
  // A save from before the party choice has no party of its own, so it sends the members it used to send. Using the
  // merged default here would make an old save look like a new one and leave the last of its four on the bench. A new
  // game has no saved object at all and starts from the default party.
  const savedParty = raw === null ? data.party : 'party' in raw ? data.party : undefined;
  const savedSeats = raw === null ? data.seats : 'seats' in raw ? data.seats : undefined;
  const party = readParty(savedParty, roster, partySeats(cleared));
  const progress: GuildProgress = {
    cleared,
    conquered,
    roster,
    party,
    seats: readSeats(savedSeats, data.rows, party),
    rules,
    mastery,
    fresh: migrateFresh(Array.isArray(data.fresh) ? data.fresh.filter(isString) : []),
    chosen,
    rewardPool,
    offer,
    introClosed: data.introClosed === true,
    clearSeen: data.clearSeen === true,
  };
  normalizeFormation(progress);
  normalizeGuildRules(progress);
  dropUsedFresh(progress.rules, progress.fresh);
  return progress;
}

// An older save kept its whole archive in the matches it had won. Those parts move to the chosen list so the
// archive stays as it was; a league already conquered is not offered again.
function readChosen(data: RawSave, cleared: number): string[] {
  if (data.v === ARENA_SAVE_VERSION) {
    return Array.isArray(data.chosen) ? data.chosen.filter(isString).filter(isSkillKey).filter(unique) : [];
  }
  const keys: string[] = [];
  const limit = Math.max(0, Math.min(ARENA_MATCHES.length, cleared));
  for (let i = 0; i < limit; i++) {
    for (const part of ARENA_MATCHES[i].reward) {
      const key = rewardPartKey(part);
      if (key && !keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

function readRewardPool(raw: unknown, chosen: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const keys: string[] = [];
  for (const key of raw) {
    if (!isString(key) || !isSkillKey(key) || chosen.includes(key) || keys.includes(key)) continue;
    keys.push(key);
  }
  return keys;
}

function readOffer(raw: unknown, rewardPool: readonly string[]): RewardOffer | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as { league?: unknown; keys?: unknown };
  if (!isString(value.league) || !LEAGUES.some(league => league.id === value.league)) return null;
  if (!Array.isArray(value.keys)) return null;
  const keys = value.keys.filter(isString).filter(unique);
  if (keys.length !== REWARD_OFFER_COUNT) return null;
  if (!keys.every(key => rewardPool.includes(key))) return null;
  return { league: value.league, keys };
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

// The mastery points. A save from before mastery reads its won matches as the same points for every member; a save
// from this version keeps each member's own value.
function readMastery(data: RawSave, cleared: number, roster: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  const raw = data.v === ARENA_SAVE_VERSION && data.mastery && typeof data.mastery === 'object' ? data.mastery : null;
  const fallback = data.v === ARENA_SAVE_VERSION ? 0 : cleared * MASTERY_TUNE.winGain;
  for (const id of roster) {
    const value = raw ? (raw as Record<string, unknown>)[id] : undefined;
    out[id] = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : fallback;
  }
  return out;
}

// The rules are kept per member. An older save kept one list per party slot, so its lists go to the first member of
// the same class. A list with a part the archive no longer holds falls back in normalize.
function readRules(
  raw: unknown,
  cleared: number,
  chosen: readonly string[],
  roster: readonly string[],
  mastery: Readonly<Record<string, number>>,
  conquered: number,
): Record<string, GambitRule[]> {
  const parts = arenaParts(cleared, chosen);
  const out: Record<string, GambitRule[]> = {};
  const lists = new Map<string, readonly unknown[]>();
  if (Array.isArray(raw)) {
    const oldAllies = parts.allies;
    const used = new Set<string>();
    for (let i = 0; i < raw.length; i++) {
      const list = raw[i];
      if (!Array.isArray(list)) continue;
      const classKind = oldAllies[i]?.classKind;
      if (!classKind) continue;
      const id = roster.find(memberId => !used.has(memberId) && ROSTER[memberId]?.classKind === classKind);
      if (!id) continue;
      used.add(id);
      lists.set(id, list);
    }
  } else if (raw && typeof raw === 'object') {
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
    const rank = Math.min(masteryRankForPoints(member, mastery[id] ?? 0), masteryRankCap(conquered));
    out[id] = normalizeMemberRules(parsed, parts, member, rank);
  }
  return out;
}

// The members who go out: the saved ones that are in the guild, up to the seats, at least one, kept in the saved order
// so the formation's line survives. A save without a usable party sends the first members. An older save that sent more
// than the seats allow loses its last members to the bench.
function readParty(raw: unknown, roster: readonly string[], seats: number): string[] {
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

// The older names are read as the new part; the ones with no new name are dropped. A key that still names a part is
// kept, so a save from this version opens as it was.
function migrateFresh(keys: readonly string[]): string[] {
  const out: string[] = [];
  for (const key of keys) {
    const mapped = key in LEGACY_SKILL_KEYS ? LEGACY_SKILL_KEYS[key] : key;
    if (!mapped || !isSkillKey(mapped)) continue;
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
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

export function writeGuildProgress(progress: GuildProgress): void {
  saveStore(ARENA_SAVE_KEY, {
    v: ARENA_SAVE_VERSION,
    cleared: progress.cleared,
    conquered: progress.conquered,
    roster: progress.roster,
    party: progress.party,
    seats: progress.seats,
    rules: progress.rules,
    mastery: progress.mastery,
    fresh: progress.fresh,
    chosen: progress.chosen,
    rewardPool: progress.rewardPool,
    offer: progress.offer,
    introClosed: progress.introClosed,
    clearSeen: progress.clearSeen,
  });
}

export function resetGuildProgress(): GuildProgress {
  const progress = createGuildProgress();
  writeGuildProgress(progress);
  return progress;
}

function clampCleared(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(ARENA_MATCHES.length, Math.round(value)));
}
