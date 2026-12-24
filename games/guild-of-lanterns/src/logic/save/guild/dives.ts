// Reads the dungeons' side of a save: the dives in progress and settled, the parties the guild remembers, each
// dungeon's wear and depth record, and the members left behind or waiting for a revive.
import { WIPE_TUNE } from '../../../data/dive.ts';
import { DUNGEONS, DUNGEON_IDS } from '../../../data/dungeons.ts';
import type { GambitRule } from '../../../data/gambits.ts';
import { SEATS, isSeat, type GuildMember } from '../../../data/roster.ts';
import type { DungeonId, Seat } from '../../../data/types.ts';
import type { StrandedMember } from '../../arena.ts';
import type {
  CarryOverflow,
  DiveParty,
  GuildDive,
  GuildDiveMember,
  LeagueRescue,
  RescueOutcome,
  SettledDive,
  WearCut,
} from '../../dive.ts';
import { clampDungeonRecord, zeroDungeonRecords, type DungeonRecord } from '../../guild/depthRecord.ts';
import { clampDungeonWear, zeroDungeonWear } from '../../guild/diveWear.ts';
import { parseGambitRule } from '../page.ts';
import { readFallbacks, readRetreatRules } from './rules.ts';
import { clampCount, isKeyOf, isString, readCount, readNumber, readSeed, unique } from './values.ts';

// The dives in progress. A dive names the dungeon, the next floor, the seed, the members in their seats, the rules they
// took into it and the retreat rows. A dive that no longer fits the dungeon table is dropped, and so is one left without
// a member: a member who left the guild or is already out on an earlier dive is taken off.
export function readDives(
  raw: unknown,
  roster: readonly string[],
  guildRules: Readonly<Record<string, readonly GambitRule[]>>,
  members: Readonly<Record<string, GuildMember>>,
): GuildDive[] {
  if (!Array.isArray(raw)) return [];
  const dives: GuildDive[] = [];
  const free = new Set(roster);
  for (const item of raw) {
    const dive = readDive(item, free, guildRules, members);
    if (!dive) continue;
    dives.push(dive);
    for (const member of dive.members) free.delete(member.id);
  }
  return dives;
}

function readDive(
  raw: unknown,
  free: ReadonlySet<string>,
  guildRules: Readonly<Record<string, readonly GambitRule[]>>,
  members: Readonly<Record<string, GuildMember>>,
): GuildDive | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (!isKeyOf(DUNGEONS, value.dungeon)) return null;
  const dungeon = value.dungeon as DungeonId;
  const floors = DUNGEONS[dungeon].floors.length;
  if (!Array.isArray(value.members)) return null;
  const diveMembers: GuildDiveMember[] = [];
  for (const entry of value.members) {
    const member = readDiveMember(entry, members);
    if (!member) return null;
    if (!free.has(member.id) || diveMembers.some(other => other.id === member.id)) continue;
    const seat = [member.seat, ...SEATS].find(item => diveMembers.every(other => other.seat !== item));
    if (seat !== undefined) diveMembers.push({ ...member, seat });
  }
  if (diveMembers.length === 0) return null;
  const carryOverflow = readCarryOverflow(value.carryOverflow);
  const depthRecordBefore = readNumber(value.depthRecordBefore);
  const dive: GuildDive = {
    dungeon,
    floorIndex: clampCount(value.floorIndex, 0, floors - 1),
    seed: readSeed(value.seed),
    members: diveMembers,
    rules: readDiveRules(value.rules, diveMembers, guildRules, members),
    fallbacks: readFallbacks(
      value.fallbacks,
      diveMembers.map(member => member.id),
      members,
    ),
    retreat: readRetreatRules(value.retreat, floors),
    records: [],
    depth: clampCount(value.depth, 0, floors),
    end: null,
    exp: 0,
    money: readCount(value.money),
    materials: readCount(value.materials),
  };
  if (depthRecordBefore !== null) dive.depthRecordBefore = clampCount(depthRecordBefore, 0, floors);
  if (carryOverflow) dive.carryOverflow = carryOverflow;
  const rescued = readRescueOutcome(value.rescued);
  if (rescued) dive.rescued = rescued;
  if (isString(value.partyId) && value.partyId !== '') dive.partyId = value.partyId;
  return dive;
}

// The rules a saved dive carries. A dive from an older save has none, so it takes the guild's rules for its members
// once when it is read. Either way the dive keeps its own copy.
function readDiveRules(
  raw: unknown,
  members: readonly GuildDiveMember[],
  guildRules: Readonly<Record<string, readonly GambitRule[]>>,
  defs: Readonly<Record<string, GuildMember>>,
): Record<string, GambitRule[]> {
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const rules: Record<string, GambitRule[]> = {};
  for (const member of members) {
    const def = defs[member.id];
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

function readDiveMember(raw: unknown, members: Readonly<Record<string, GuildMember>>): GuildDiveMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (!isKeyOf(members, value.id) || !isSeat(value.seat)) return null;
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

// The results of the parties that came home while others were still out. A batch result waits for them; a row that no
// longer fits the dungeon table or the ends is dropped.
export function readSettledDives(raw: unknown): SettledDive[] {
  if (!Array.isArray(raw)) return [];
  const parties: SettledDive[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const value = item as Record<string, unknown>;
    if (!isKeyOf(DUNGEONS, value.dungeon)) continue;
    if (value.end !== 'return' && value.end !== 'clear' && value.end !== 'wipe') continue;
    const dungeon = value.dungeon as DungeonId;
    const stranded = readNumber(value.stranded);
    const wearCut = readWearCut(value.wearCut);
    const carryOverflow = readCarryOverflow(value.carryOverflow);
    const party: SettledDive = {
      dungeon,
      end: value.end,
      depth: clampCount(value.depth, 0, DUNGEONS[dungeon].floors.length),
      exp: readCount(value.exp),
      money: readCount(value.money),
      materials: readCount(value.materials),
      stranded: stranded === null ? null : Math.max(1, Math.floor(stranded)),
      rescue: readLeagueRescue(value.rescue),
    };
    if (wearCut) party.wearCut = wearCut;
    if (carryOverflow) party.carryOverflow = carryOverflow;
    parties.push(party);
  }
  return parties;
}

// What a settled dive's wear took off its reward, when the save carries a non-zero cut.
function readWearCut(raw: unknown): WearCut | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const money = readCount(value.money);
  const materials = readCount(value.materials);
  return money > 0 || materials > 0 ? { money, materials } : null;
}

function readCarryOverflow(raw: unknown): CarryOverflow | null {
  const cut = readWearCut(raw);
  return cut ? { money: cut.money, materials: cut.materials } : null;
}

function readLeagueRescue(raw: unknown): LeagueRescue | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  return {
    members: readCount(value.members),
    cost: readCount(value.cost),
    debt: readCount(value.debt),
    ...(readRescueOutcome(raw) ?? { rescued: [], safe: [], downed: [] }),
  };
}

function readRescueOutcome(raw: unknown): RescueOutcome | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  return { rescued: readIdList(value.rescued), safe: readIdList(value.safe), downed: readIdList(value.downed) };
}

function readIdList(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
}

// The parties the guild remembers for its dungeons. A party names its dungeon, the members in seat order, their seats and
// the retreat rows. A member the guild no longer has is dropped, and its seat is not refilled.
export function readDiveParties(
  raw: unknown,
  roster: readonly string[],
  members: Readonly<Record<string, GuildMember>>,
): DiveParty[] {
  if (!Array.isArray(raw)) return [];
  const parties: DiveParty[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const party = readDiveParty(item, roster, members, seen);
    if (party) parties.push(party);
  }
  return parties;
}

function readDiveParty(
  raw: unknown,
  roster: readonly string[],
  members: Readonly<Record<string, GuildMember>>,
  seen: Set<string>,
): DiveParty | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.id !== 'string' || value.id === '' || seen.has(value.id)) return null;
  if (!isKeyOf(DUNGEONS, value.destination)) return null;
  const dungeon = value.destination as DungeonId;
  const ids: string[] = [];
  if (Array.isArray(value.members)) {
    for (const id of value.members) {
      if (!isString(id) || !roster.includes(id) || !members[id] || ids.includes(id)) continue;
      ids.push(id);
    }
  }
  seen.add(value.id);
  return {
    id: value.id,
    destination: dungeon,
    members: ids,
    seats: readDivePartySeats(value.seats, ids),
    retreat: readRetreatRules(value.retreat, DUNGEONS[dungeon].floors.length),
  };
}

function readDivePartySeats(raw: unknown, ids: readonly string[]): Record<string, Seat> {
  const seats: Record<string, Seat> = {};
  if (!raw || typeof raw !== 'object') return seats;
  const used = new Set<Seat>();
  for (const id of ids) {
    const value = (raw as Record<string, unknown>)[id];
    if (!isSeat(value) || used.has(value)) continue;
    seats[id] = value;
    used.add(value);
  }
  return seats;
}

// Every dungeon's wear: a missing or broken entry starts quiet, and a value past the cap is held to it.
export function readDungeonWear(raw: unknown): Record<DungeonId, number> {
  const wear = zeroDungeonWear();
  if (!raw || typeof raw !== 'object') return wear;
  const saved = raw as Record<string, unknown>;
  for (const id of DUNGEON_IDS) {
    const value = readNumber(saved[id]);
    wear[id] = value === null ? 0 : clampDungeonWear(value);
  }
  return wear;
}

// Every dungeon's depth record: a missing or broken entry starts at no floor and no clear, and a value past the
// dungeon's floors is held to them.
export function readDungeonRecords(raw: unknown): Record<DungeonId, DungeonRecord> {
  const records = zeroDungeonRecords();
  if (!raw || typeof raw !== 'object') return records;
  const saved = raw as Record<string, unknown>;
  for (const id of DUNGEON_IDS) {
    const entry = saved[id];
    if (!entry || typeof entry !== 'object') continue;
    const value = entry as Record<string, unknown>;
    records[id] = clampDungeonRecord({ deepest: readCount(value.deepest), clears: readCount(value.clears) }, id);
  }
  return records;
}

// The rescued members waiting for a revive: names still in the guild, once each.
export function readDowned(raw: unknown, roster: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isString)
    .filter(id => roster.includes(id))
    .filter(unique);
}

// The rests each downed member has left. A saved member without one rests the table's full count.
export function readDownedRest(raw: unknown, downed: readonly string[]): Record<string, number> {
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rest: Record<string, number> = {};
  for (const id of downed) {
    const value = readNumber(saved[id]);
    rest[id] = value === null ? WIPE_TUNE.restAfter : clampCount(value, 1, WIPE_TUNE.restAfter);
  }
  return rest;
}

// The stranded members: each names a floor of a dungeon the game knows and the waits it has left.
export function readStranded(
  raw: unknown,
  roster: readonly string[],
  downed: readonly string[],
): Record<string, StrandedMember> {
  const stranded: Record<string, StrandedMember> = {};
  if (!raw || typeof raw !== 'object') return stranded;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!roster.includes(id) || downed.includes(id) || !value || typeof value !== 'object') continue;
    const entry = value as { dungeon?: unknown; floor?: unknown; left?: unknown };
    if (!isKeyOf(DUNGEONS, entry.dungeon)) continue;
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

// The seed the next rescue draws its outcomes from. A save without one starts at the table's seed.
export function readRescueSeed(value: unknown): number {
  const number = readNumber(value);
  return number === null ? WIPE_TUNE.rescueSeed : number >>> 0;
}
