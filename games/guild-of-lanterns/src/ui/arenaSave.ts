// The guild's save: the arena's cleared count, the conquered leagues, the archive, the roster, who goes out and the
// rules each member keeps. It uses the engine's store, so an older arena save opens by rebuilding the leagues and the
// archive from the matches it had won.
import { loadStore, saveStore } from '@engine/core/index.ts';
import type { GambitRule } from '../data/gambits.ts';
import { ARENA_MATCHES } from '../data/arena.ts';
import { LEAGUES } from '../data/leagues.ts';
import { INITIAL_MEMBERS, ROSTER, ROSTER_ORDER } from '../data/roster.ts';
import {
  arenaParts,
  conqueredLeagues,
  createGuildProgress,
  dropUsedFresh,
  normalizeGuildRules,
  normalizeMemberRules,
  rosterFor,
  type GuildProgress,
} from '../logic/arena.ts';
import { ACTION_KINDS, CONDITION_KINDS, parseGambitRule } from './save.ts';

export const ARENA_SAVE_KEY = 'guild-of-lanterns/arena';
const ARENA_SAVE_VERSION = 2;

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
  rules?: unknown;
  fresh?: unknown;
}

function defaultGuildSave(): GuildProgress {
  return createGuildProgress();
}

export function loadGuildProgress(): GuildProgress {
  const { data } = loadStore<RawSave>(ARENA_SAVE_KEY, defaultGuildSave);
  const cleared = clampCleared(data.cleared);
  const conquered = readConquered(data.conquered, cleared);
  const roster = readRoster(data.roster, cleared, conquered);
  const rules = readRules(data.rules, cleared, roster);
  const progress: GuildProgress = {
    cleared,
    conquered,
    roster,
    party: readParty(data.party, roster),
    rules,
    fresh: migrateFresh(Array.isArray(data.fresh) ? data.fresh.filter(isString) : []),
  };
  normalizeGuildRules(progress);
  dropUsedFresh(progress.rules, progress.fresh);
  return progress;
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

// The rules are kept per member. An older save kept one list per party slot, so its lists go to the first member of
// the same class. A list with a part the archive no longer holds falls back in normalize.
function readRules(raw: unknown, cleared: number, roster: readonly string[]): Record<string, GambitRule[]> {
  const parts = arenaParts(cleared);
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
    out[id] = normalizeMemberRules(parsed, parts, member);
  }
  return out;
}

// The members who go out: the saved ones that are in the guild, up to four, at least one. A save without a usable
// party sends the first four.
function readParty(raw: unknown, roster: readonly string[]): string[] {
  const ids: string[] = [];
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (isString(id) && roster.includes(id) && !ids.includes(id)) ids.push(id);
      if (ids.length >= 4) break;
    }
  }
  if (ids.length === 0) return roster.slice(0, 4);
  return ROSTER_ORDER.filter(id => ids.includes(id));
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

export function writeGuildProgress(progress: GuildProgress): void {
  saveStore(ARENA_SAVE_KEY, {
    v: ARENA_SAVE_VERSION,
    cleared: progress.cleared,
    conquered: progress.conquered,
    roster: progress.roster,
    party: progress.party,
    rules: progress.rules,
    fresh: progress.fresh,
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
