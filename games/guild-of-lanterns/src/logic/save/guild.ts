// The guild's save shape: the arena's cleared count, the conquered leagues, the archive, the roster, who goes out and
// the rules each member keeps. The shape and the reading of an older save stay here, without a page, so a test can read
// one without localStorage. ui/app/storage.ts writes it. A save from an earlier version is carried forward one step per
// version from ARENA_SAVE_BASE_VERSION; a version before it or a missing step starts from the beginning.
import {
  COMMON_ACTIONS,
  RETREAT_KINDS,
  type ActionKind,
  type ConditionKind,
  type GambitRule,
  type RetreatRule,
} from '../../data/gambits.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { BOSSES, bossOnEncounter } from '../../data/bosses.ts';
import { CLASSES } from '../../data/classes.ts';
import { DIVE_TUNE, WIPE_TUNE } from '../../data/dive.ts';
import { DUNGEONS, DUNGEON_IDS } from '../../data/dungeons.ts';
import { EQUIPMENT_SLOTS, equipmentItem, itemUsableBy, type EquipmentLoadout } from '../../data/equipment.ts';
import { ALLY_ELEMENTS } from '../../data/elements.ts';
import { OMEN_KINDS } from '../../data/omen.ts';
import {
  APTITUDE_STATS,
  GROWTH_PACE,
  GROWTH_TUNE,
  zeroAptitude,
  type GrowthKind,
  type MemberAptitude,
} from '../../data/growth.ts';
import {
  SCOUT_TUNE,
  FACILITY_TUNE,
  INHERITANCE_TUNE,
  START_TUNE,
  type FacilityKind,
  type InheritanceKind,
  type MemberInheritance,
} from '../../data/guild.ts';
import { LEAGUES, leagueMatchIndexes } from '../../data/leagues.ts';
import {
  CLASS_MASTERY_STEPS,
  INITIAL_MEMBERS,
  ORIGINAL_FACE_COLOR,
  ROSTER,
  ROSTER_ORDER,
  TEMPERAMENTS,
  isSeat,
  type GuildMember,
  type Temperament,
} from '../../data/roster.ts';
import { faceBaseId, MEMBER_GROWTH_POOL } from '../../data/memberPool.ts';
import {
  arenaParts,
  conqueredLeagues,
  createGuildProgress,
  dropUsedFresh,
  normalizeDiveParties,
  normalizeFormation,
  normalizeGuildRules,
  normalizeMemberRules,
  openTrainingHall,
  partySeats,
  refreshOpenDungeons,
  type ActiveInheritance,
  type GuildProgress,
  type StrandedMember,
} from '../arena.ts';
import type {
  CarryOverflow,
  GuildDive,
  GuildDiveMember,
  DiveParty,
  LeagueRescue,
  SettledDive,
  WearCut,
} from '../dive.ts';
import { clampExperience, guildLevelCap, memberLevelCap } from '../growth.ts';
import { masteryRankCap } from '../mastery.ts';
import { shopStockAtCap } from '../guild/equipment.ts';
import { scoutCandidates, scoutPrice, type ScoutCandidate } from '../guild/scout.ts';
import { addDiveCarry } from '../guild/carry.ts';
import { clampDungeonWear, zeroDungeonWear } from '../guild/diveWear.ts';
import { clampDungeonRecord, zeroDungeonRecords, type DungeonRecord } from '../guild/depthRecord.ts';
import { guildMembers, takenFor } from '../guild/memberPool.ts';
import type { BossId, ClassKind, DungeonId, Element, OmenKind, Seat } from '../../data/types.ts';
import { ACTION_KINDS, CONDITION_KINDS, parseGambitRule } from './page.ts';
import { migrateSave, type SaveMigration } from './migrate.ts';

export const ARENA_SAVE_KEY = 'guild-of-lanterns/arena';
export const ARENA_SAVE_VERSION = 33;
// The earliest version whose saved shape a step can carry forward. A save from before it starts from the beginning.
export const ARENA_SAVE_BASE_VERSION = 19;

export interface RawGuildSave {
  v?: unknown;
  cleared?: unknown;
  conquered?: unknown;
  bosses?: unknown;
  roster?: unknown;
  arenaParty?: unknown;
  rules?: unknown;
  fallbacks?: unknown;
  fresh?: unknown;
  dungeons?: unknown;
  dungeonWear?: unknown;
  dungeonRecords?: unknown;
  dungeonCleared?: unknown;
  dives?: unknown;
  settledDives?: unknown;
  diveParties?: unknown;
  stranded?: unknown;
  downed?: unknown;
  downedRest?: unknown;
  rescueSeed?: unknown;
  memberExp?: unknown;
  money?: unknown;
  materials?: unknown;
  warehouse?: unknown;
  equipment?: unknown;
  seenShop?: unknown;
  seenScouts?: unknown;
  guildSeed?: unknown;
  members?: unknown;
  scouts?: unknown;
  scoutSeed?: unknown;
  departed?: unknown;
  retired?: unknown;
  barracksStage?: unknown;
  warRoomStage?: unknown;
  trainingStage?: unknown;
  teachers?: unknown;
  apprentices?: unknown;
  inheritances?: unknown;
  inheritanceTaught?: unknown;
  trainingOpen?: unknown;
  trainingNoticeSeen?: unknown;
  introClosed?: unknown;
  clearSeen?: unknown;
  homeLossFact?: unknown;
  homeInheritanceFact?: unknown;
}

export function defaultGuildSave(): GuildProgress {
  return createGuildProgress();
}

// One step for each version: the function under key n turns the stored shape at version n into the shape at n+1. A
// ticket that changes the saved shape raises ARENA_SAVE_VERSION and adds its step here at the same time.
export type GuildSaveMigration = SaveMigration<RawGuildSave>;
export const SAVE_MIGRATIONS: Record<number, GuildSaveMigration> = {
  19: raw => ({
    ...raw,
    members: withOriginalFaceColors(raw.members),
    scouts: withOriginalFaceColorsList(raw.scouts),
  }),
  // Version 20 kept no dungeon wear: every dungeon starts quiet when an older save is read.
  20: raw => ({ ...raw, dungeonWear: zeroDungeonWear() }),
  // Version 21 did not gate leagues on bosses: a guild that already won a gated league's match counts as defeating
  // its boss, so a progressed save is not stopped by the gate.
  21: raw => ({ ...raw, bosses: migrateBossGates(raw) }),
  // Version 22 opened parties with the training hall: a guild with a training hall stage counts as having built the
  // war room to the same stage, so it keeps as many parties as before.
  22: raw => ({ ...raw, warRoomStage: migrateTrainingParties(raw) }),
  // Version 23 kept no depth records: every dungeon starts at floor 0 and no clear when an older save is read.
  23: raw => ({ ...raw, dungeonRecords: zeroDungeonRecords() }),
  // Version 24 kept no load on a dive in progress: a saved dive carries the money and materials of the floors it
  // cleared, held to the capacity.
  24: raw => ({ ...raw, dives: withDiveCarry(raw.dives) }),
  // Version 25 kept no record of the floors a dungeon's dives cleared: the deepest depth an in-progress or settled
  // dive reached, and every floor of a dungeon whose boss is defeated, count as cleared.
  25: raw => ({ ...raw, dungeonCleared: migrateDungeonCleared(raw) }),
  // Version 26 did not keep the receptionist's line about the last lost match: every guild starts without one.
  26: raw => ({ ...raw, homeLossFact: null }),
  // Version 27 kept the deepest cleared floor twice, as the records' deepest and as the omens' cleared floor: the
  // deeper of the two becomes the deepest floor, the clear count stays, and the omens' cleared floor is dropped.
  27: raw => {
    const { dungeonCleared, ...rest } = raw;
    void dungeonCleared;
    return { ...rest, dungeonRecords: migrateDungeonRecords(raw) };
  },
  // Version 28 kept no equipment: every guild starts with an empty warehouse and every member with nothing equipped.
  28: raw => ({ ...raw, warehouse: [], equipment: {} }),
  // Version 29 kept no aptitude: every saved member and scout candidate reads with no lean on any stat, and keeps its
  // growth cap as saved.
  29: raw => ({
    ...raw,
    members: withZeroAptitudeMembers(raw.members),
    scouts: withZeroAptitudeScouts(raw.scouts),
  }),
  // Version 30 kept no inheritance: every member reads with none, and every teacher starts with no progress and no
  // apprentice taught in all. The teachers and apprentices already placed stay.
  30: raw => ({
    ...raw,
    inheritances: {},
    inheritanceTaught: {},
    members: withEmptyInheritanceMembers(raw.members),
  }),
  // Version 31 kept no inheritance's teacher name and no home line for a finished inheritance: each saved inherited
  // kind reads without a teacher name, and the home starts without the line.
  31: raw => ({ ...raw, homeInheritanceFact: null }),
  // Version 32 kept no record of the shop stock and scout candidates the guild had seen: every item in stock and
  // candidate at the desk counts as seen, so an older guild opens without a badge.
  32: raw => ({
    ...raw,
    seenShop: shopStockAtCap(guildLevelCap(conqueredLeagues(clampCleared(raw.cleared)).length)).map(item => item.id),
    seenScouts: savedScoutIds(raw.scouts),
  }),
};

function savedScoutIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const ids: string[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const id = (item as Record<string, unknown>).id;
    if (typeof id === 'string' && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function withEmptyInheritanceMembers(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const out: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      out[id] = value;
      continue;
    }
    out[id] = { ...(value as Record<string, unknown>), inheritance: {} };
  }
  return out;
}

// A saved member or scout candidate from before the aptitude carries a zero lean on every stat.
function withZeroAptitudeMembers(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const out: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) out[id] = withZeroAptitude(value);
  return out;
}

function withZeroAptitudeScouts(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map(withZeroAptitude);
}

function withZeroAptitude(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  return { ...(raw as Record<string, unknown>), aptitude: zeroAptitude() };
}

// A dive saved before the load was kept carries the gain of the floors it cleared, through the capacity.
function withDiveCarry(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    const dive = item as Record<string, unknown>;
    const depth =
      typeof dive.depth === 'number' && Number.isFinite(dive.depth) ? Math.max(0, Math.floor(dive.depth)) : 0;
    const carry: { money: number; materials: number; carryOverflow?: CarryOverflow } = { money: 0, materials: 0 };
    for (let floor = 0; floor < depth; floor++) {
      addDiveCarry(carry, DIVE_TUNE.moneyPerFloor, DIVE_TUNE.materialsPerFloor);
    }
    const { carryOverflow, ...rest } = dive;
    void carryOverflow;
    return {
      ...rest,
      money: carry.money,
      materials: carry.materials,
      ...(carry.carryOverflow ? { carryOverflow: carry.carryOverflow } : {}),
    };
  });
}

function migrateDungeonCleared(raw: RawGuildSave): Record<DungeonId, number> {
  const cleared = Object.fromEntries(DUNGEON_IDS.map(id => [id, 0])) as Record<DungeonId, number>;
  for (const source of [raw.dives, raw.settledDives]) {
    if (!Array.isArray(source)) continue;
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const value = item as { dungeon?: unknown; depth?: unknown };
      if (typeof value.dungeon !== 'string' || !(value.dungeon in DUNGEONS)) continue;
      const depth = readNumber(value.depth);
      if (depth === null) continue;
      const dungeon = value.dungeon as DungeonId;
      cleared[dungeon] = Math.max(cleared[dungeon], clampCount(depth, 0, DUNGEONS[dungeon].floors.length));
    }
  }
  const bosses = Array.isArray(raw.bosses) ? raw.bosses : [];
  for (const id of DUNGEON_IDS) {
    const floors = DUNGEONS[id].floors;
    const last = floors[floors.length - 1];
    const boss = last ? bossOnEncounter(last) : null;
    if (boss && bosses.includes(boss)) cleared[id] = floors.length;
  }
  return cleared;
}

function migrateDungeonRecords(raw: RawGuildSave): Record<DungeonId, DungeonRecord> {
  const records = zeroDungeonRecords();
  const savedRecords =
    raw.dungeonRecords && typeof raw.dungeonRecords === 'object' ? (raw.dungeonRecords as Record<string, unknown>) : {};
  const savedCleared =
    raw.dungeonCleared && typeof raw.dungeonCleared === 'object' ? (raw.dungeonCleared as Record<string, unknown>) : {};
  for (const id of DUNGEON_IDS) {
    const entry = savedRecords[id];
    const record = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    records[id] = clampDungeonRecord(
      {
        deepest: Math.max(readCount(record.deepest), readCount(savedCleared[id])),
        clears: readCount(record.clears),
      },
      id,
    );
  }
  return records;
}

function migrateTrainingParties(raw: RawGuildSave): number {
  const stage =
    typeof raw.trainingStage === 'number' && Number.isFinite(raw.trainingStage)
      ? Math.max(0, Math.floor(raw.trainingStage))
      : 0;
  return Math.min(stage, FACILITY_TUNE.warRoom.costs.length);
}

function migrateBossGates(raw: RawGuildSave): unknown[] {
  const bosses: unknown[] = Array.isArray(raw.bosses) ? [...raw.bosses] : [];
  const cleared = typeof raw.cleared === 'number' && Number.isFinite(raw.cleared) ? Math.max(0, raw.cleared) : 0;
  for (const league of LEAGUES) {
    if (!league.bossGate) continue;
    const first = leagueMatchIndexes(league)[0];
    if (first !== undefined && cleared > first && !bosses.includes(league.bossGate)) bosses.push(league.bossGate);
  }
  return bosses;
}

// A saved member or scout candidate from before the face colour carries the face's original colour. A face that still
// names an old colour suffix goes back to its base face.
function withOriginalFaceColors(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const out: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) out[id] = withOriginalFaceColor(value);
  return out;
}

function withOriginalFaceColorsList(raw: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  return raw.map(withOriginalFaceColor);
}

function withOriginalFaceColor(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const entry = raw as Record<string, unknown>;
  const face = typeof entry.face === 'string' ? faceBaseId(entry.face) : entry.face;
  return { ...entry, face, faceColor: ORIGINAL_FACE_COLOR };
}

// The guild as the page reads it: older saves are carried forward to the current shape, or a new guild starts when the
// save is too old or a step is missing.
export function readGuildSave(data: RawGuildSave, raw: RawGuildSave | null): GuildProgress {
  return readGuildSaveVersion(data, raw, ARENA_SAVE_VERSION, SAVE_MIGRATIONS);
}

// The guild as the page reads it at a given version. A save with no stored value is the defaults the store built. A
// stored save runs every step from its version to `version` first, then the current readers fill every missing field.
export function readGuildSaveVersion(
  data: RawGuildSave,
  raw: RawGuildSave | null,
  version: number,
  migrations: Readonly<Record<number, GuildSaveMigration>> = SAVE_MIGRATIONS,
): GuildProgress {
  let saved = data;
  if (raw !== null) {
    const migrated = migrateSave<RawGuildSave>(raw, version, ARENA_SAVE_BASE_VERSION, migrations);
    if (migrated === null) return createGuildProgress();
    saved = migrated;
  }
  return readCurrentGuildSave(saved);
}

function readCurrentGuildSave(data: RawGuildSave): GuildProgress {
  const cleared = clampCleared(data.cleared);
  const conquered = readConquered(data.conquered, cleared);
  // A save names every member player and scout. The default guild is read only when no save exists, so a page load
  // does not draw a second set of people.
  const saved = data;
  const guildSeed = readSeed(saved.guildSeed);
  const members = readMembers(saved.members, guildSeed);
  const scoutSeed = readScoutSeed(saved.scoutSeed);
  const scouts = readScouts(saved.scouts, conquered.length, scoutSeed, members);
  const departed = readDeparted(data.departed);
  const roster = readRoster(saved.roster, conquered, departed, members);
  for (const id of Object.keys(members)) {
    if (!ROSTER_ORDER.includes(id) && !roster.includes(id)) delete members[id];
  }
  const warehouse = readWarehouse(data.warehouse);
  const equipment = readEquipment(data.equipment, roster, members);
  const seenShop = readSeenIds(
    data.seenShop,
    shopStockAtCap(guildLevelCap(conquered.length)).map(item => item.id),
  );
  const seenScouts = readSeenIds(
    data.seenScouts,
    scouts.map(scout => scout.id),
  );
  const rules = readRules(data.rules, cleared, roster, conquered.length, members);
  const fallbacks = readFallbacks(data.fallbacks, roster, members);
  const arenaParty = readArenaParty(saved.arenaParty, roster, cleared);
  const downed = readDowned(data.downed, roster);
  const downedRest = readDownedRest(data.downedRest, downed);
  const retired = readRetired(data.retired, roster);
  const barracksStage = readFacilityStage(data.barracksStage, 'barracks');
  const warRoomStage = readFacilityStage(data.warRoomStage, 'warRoom');
  const trainingStage = readFacilityStage(data.trainingStage, 'training');
  const teachers = readTeachers(data.teachers, roster, trainingStage * FACILITY_TUNE.training.placesPerStage);
  const apprentices = readApprentices(data.apprentices, teachers, roster);
  const inheritances = readInheritances(data.inheritances, apprentices);
  const inheritanceTaught = readInheritanceTaught(data.inheritanceTaught, roster);
  const progress: GuildProgress = {
    cleared,
    conquered,
    bosses: readBosses(data.bosses),
    roster,
    arenaParty,
    rules,
    fallbacks,
    fresh: Array.isArray(data.fresh) ? data.fresh.filter(isString).filter(isSkillKey).filter(unique) : [],
    dungeons: [],
    dungeonWear: readDungeonWear(data.dungeonWear),
    dungeonRecords: readDungeonRecords(data.dungeonRecords),
    dives: readDives(data.dives, rules, members),
    settledDives: readSettledDives(data.settledDives),
    diveParties: readDiveParties(data.diveParties, roster, members),
    stranded: readStranded(data.stranded, roster, downed),
    downed,
    downedRest,
    rescueSeed: readRescueSeed(data.rescueSeed),
    memberExp: readMemberExp(data.memberExp, conquered.length, members),
    money: readMoney(data.money),
    materials: readCount(data.materials),
    warehouse,
    equipment,
    seenShop,
    seenScouts,
    guildSeed,
    members,
    scouts,
    scoutSeed,
    departed,
    retired,
    barracksStage,
    warRoomStage,
    trainingStage,
    teachers,
    apprentices,
    inheritances,
    inheritanceTaught,
    trainingOpen: data.trainingOpen === true,
    trainingNoticeSeen: data.trainingNoticeSeen === true,
    introClosed: data.introClosed === true,
    clearSeen: data.clearSeen === true,
    homeLossFact: typeof data.homeLossFact === 'string' && data.homeLossFact !== '' ? data.homeLossFact : null,
    homeInheritanceFact:
      typeof data.homeInheritanceFact === 'string' && data.homeInheritanceFact !== '' ? data.homeInheritanceFact : null,
  };
  openTrainingHall(progress);
  refreshOpenDungeons(progress);
  normalizeFormation(progress);
  normalizeGuildRules(progress);
  normalizeDiveParties(progress);
  dropUsedFresh(progress.rules, progress.fresh);
  return progress;
}

// The shape written to the store: the current version and the fields a later read needs.
export function guildSaveShape(progress: GuildProgress): Record<string, unknown> {
  return {
    v: ARENA_SAVE_VERSION,
    cleared: progress.cleared,
    conquered: progress.conquered,
    bosses: progress.bosses,
    roster: progress.roster,
    arenaParty: progress.arenaParty,
    rules: progress.rules,
    fallbacks: progress.fallbacks,
    fresh: progress.fresh,
    dungeons: progress.dungeons,
    dungeonWear: progress.dungeonWear,
    dungeonRecords: progress.dungeonRecords,
    dives: progress.dives.map(dive => ({
      dungeon: dive.dungeon,
      floorIndex: dive.floorIndex,
      seed: dive.seed,
      partyId: dive.partyId,
      members: dive.members,
      rules: dive.rules,
      retreat: dive.retreat,
      depth: dive.depth,
      ...(dive.depthRecordBefore !== undefined ? { depthRecordBefore: dive.depthRecordBefore } : {}),
      money: dive.money,
      materials: dive.materials,
      ...(dive.carryOverflow ? { carryOverflow: dive.carryOverflow } : {}),
    })),
    settledDives: progress.settledDives.map(party => ({
      dungeon: party.dungeon,
      end: party.end,
      depth: party.depth,
      exp: party.exp,
      money: party.money,
      materials: party.materials,
      stranded: party.stranded,
      rescue: party.rescue,
      ...(party.wearCut ? { wearCut: party.wearCut } : {}),
      ...(party.carryOverflow ? { carryOverflow: party.carryOverflow } : {}),
    })),
    diveParties: progress.diveParties.map(party => ({
      id: party.id,
      destination: party.destination,
      members: party.members,
      seats: party.seats,
      retreat: party.retreat,
    })),
    stranded: progress.stranded,
    downed: progress.downed,
    downedRest: progress.downedRest,
    rescueSeed: progress.rescueSeed,
    memberExp: progress.memberExp,
    money: progress.money,
    materials: progress.materials,
    warehouse: progress.warehouse,
    equipment: progress.equipment,
    seenShop: progress.seenShop,
    seenScouts: progress.seenScouts,
    guildSeed: progress.guildSeed,
    members: progress.members,
    scouts: progress.scouts,
    scoutSeed: progress.scoutSeed,
    departed: progress.departed,
    retired: progress.retired,
    barracksStage: progress.barracksStage,
    warRoomStage: progress.warRoomStage,
    trainingStage: progress.trainingStage,
    teachers: progress.teachers,
    apprentices: progress.apprentices,
    inheritances: progress.inheritances,
    inheritanceTaught: progress.inheritanceTaught,
    trainingOpen: progress.trainingOpen,
    trainingNoticeSeen: progress.trainingNoticeSeen,
    introClosed: progress.introClosed,
    clearSeen: progress.clearSeen,
    homeLossFact: progress.homeLossFact,
    homeInheritanceFact: progress.homeInheritanceFact,
  };
}

// The leagues whose matches are all won. The save also names them, but the cleared count is what the matches read, so
// a league the count does not reach is never trusted.
function readConquered(_raw: unknown, cleared: number): string[] {
  const ids = new Set(conqueredLeagues(cleared).map(league => league.id));
  return LEAGUES.map(league => league.id).filter(id => ids.has(id));
}

// The bosses the guild has defeated, once each and in the table's order. A boss the game no longer knows is dropped.
function readBosses(raw: unknown): BossId[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(raw.filter(isString));
  return (Object.keys(BOSSES) as BossId[]).filter(id => ids.has(id));
}

// The guild always has its first members; a conquered league adds the member its slot names. A member the save names
// that the guild holds joins too, and a member that left for good stays out.
function readRoster(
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

// The rules are kept per member. An older save kept one list per party slot, but an older save now starts fresh, so
// only the per-member lists are read here. A list with a part the archive no longer holds falls back in normalize.
function readRules(
  raw: unknown,
  cleared: number,
  roster: readonly string[],
  conquered: number,
  members: Readonly<Record<string, GuildMember>>,
): Record<string, GambitRule[]> {
  const parts = arenaParts(cleared, roster, members);
  const out: Record<string, GambitRule[]> = {};
  const lists = new Map<string, readonly unknown[]>();
  if (raw && typeof raw === 'object') {
    for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
      if (Array.isArray(list)) lists.set(id, list);
    }
  }
  for (const id of roster) {
    const member = members[id];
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

// The fixed last row's action, by member. Only the common actions may stand there; a missing or older value attacks.
function readFallbacks(
  raw: unknown,
  roster: readonly string[],
  members: Readonly<Record<string, GuildMember>>,
): Record<string, ActionKind> {
  const fallbacks: Record<string, ActionKind> = {};
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const id of roster) {
    if (!members[id]) continue;
    const value = saved[id];
    fallbacks[id] =
      isString(value) && (COMMON_ACTIONS as readonly string[]).includes(value) ? (value as ActionKind) : 'attack';
  }
  return fallbacks;
}

// The arena's party: the saved members that are in the guild, in the saved order, with the seats they took. An
// explicitly empty party stays empty, since every member may be stranded or downed with nobody sent yet. The seats'
// count comes from the conquests, so normalizeFormation later drops the members past it.
function readArenaParty(raw: unknown, roster: readonly string[], cleared: number): DiveParty {
  const party: DiveParty = { id: 'arena-party', destination: 'arena', members: [], seats: {}, retreat: [] };
  const value = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  if (!Array.isArray(value.members)) {
    party.members = roster.slice(0, partySeats(cleared));
    return party;
  }
  const rawSeats = value.seats && typeof value.seats === 'object' ? (value.seats as Record<string, unknown>) : {};
  const used = new Set<Seat>();
  for (const id of value.members) {
    if (!isString(id) || !roster.includes(id) || party.members.includes(id)) continue;
    party.members.push(id);
    const seat = rawSeats[id];
    if (isSeat(seat) && !used.has(seat)) {
      party.seats[id] = seat;
      used.add(seat);
    }
  }
  return party;
}

// The dives in progress. A dive names the dungeon, the next floor, the seed, the members in their seats, the rules they
// took into it and the retreat rows. A dive that no longer fits the dungeon table is dropped.
function readDives(
  raw: unknown,
  guildRules: Readonly<Record<string, readonly GambitRule[]>>,
  members: Readonly<Record<string, GuildMember>>,
): GuildDive[] {
  if (!Array.isArray(raw)) return [];
  const dives: GuildDive[] = [];
  for (const item of raw) {
    const dive = readDive(item, guildRules, members);
    if (dive) dives.push(dive);
  }
  return dives;
}

// The results of the parties that came home while others were still out. A batch result waits for them; a row that no
// longer fits the dungeon table or the ends is dropped.
function readSettledDives(raw: unknown): SettledDive[] {
  if (!Array.isArray(raw)) return [];
  const parties: SettledDive[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const value = item as Record<string, unknown>;
    if (typeof value.dungeon !== 'string' || !(value.dungeon in DUNGEONS)) continue;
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

// Every dungeon's wear: a missing or broken entry starts quiet, and a value past the cap is held to it.
function readDungeonWear(raw: unknown): Record<DungeonId, number> {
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
function readDungeonRecords(raw: unknown): Record<DungeonId, DungeonRecord> {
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
    rescued: readIdList(value.rescued),
    safe: readIdList(value.safe),
    downed: readIdList(value.downed),
  };
}

function readIdList(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
}

// The parties the guild remembers for its dungeons. A party names its dungeon, the members in seat order, their seats and
// the retreat rows. A member the guild no longer has is dropped, and its seat is not refilled.
function readDiveParties(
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
  if (typeof value.destination !== 'string' || !(value.destination in DUNGEONS)) return null;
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

function readDive(
  raw: unknown,
  guildRules: Readonly<Record<string, readonly GambitRule[]>>,
  members: Readonly<Record<string, GuildMember>>,
): GuildDive | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.dungeon !== 'string' || !(value.dungeon in DUNGEONS)) return null;
  const dungeon = value.dungeon as DungeonId;
  const floors = DUNGEONS[dungeon].floors.length;
  if (!Array.isArray(value.members)) return null;
  const diveMembers: GuildDiveMember[] = [];
  for (const entry of value.members) {
    const member = readDiveMember(entry, members);
    if (!member) return null;
    diveMembers.push(member);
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
  if (typeof value.id !== 'string' || !members[value.id] || !isSeat(value.seat)) return null;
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
  const value = when as { kind?: unknown; floor?: unknown; pct?: unknown; omen?: unknown };
  if (typeof value.kind !== 'string' || !(RETREAT_KINDS as readonly string[]).includes(value.kind)) return null;
  if (value.kind === 'reachedFloor') {
    const floor = readNumber(value.floor);
    if (floor === null) return null;
    return { when: { kind: 'reachedFloor', floor: clampCount(floor, 1, floors) } };
  }
  if (
    value.kind === 'allyHpBelow' ||
    value.kind === 'anyAllyHpBelow' ||
    value.kind === 'mageMpBelow' ||
    value.kind === 'carryAtLeast'
  ) {
    const pct = readNumber(value.pct);
    if (pct === null) return null;
    return { when: { kind: value.kind, pct: clampCount(pct, 1, 100) } };
  }
  if (value.kind === 'nextFloorOmen') {
    if (typeof value.omen !== 'string' || !(OMEN_KINDS as readonly string[]).includes(value.omen)) return null;
    return { when: { kind: value.kind, omen: value.omen as OmenKind } };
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

// The rests each downed member has left. A saved member without one rests the table's full count.
function readDownedRest(raw: unknown, downed: readonly string[]): Record<string, number> {
  const saved = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rest: Record<string, number> = {};
  for (const id of downed) {
    const value = readNumber(saved[id]);
    rest[id] = value === null ? WIPE_TUNE.restAfter : clampCount(value, 1, WIPE_TUNE.restAfter);
  }
  return rest;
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

function readMemberExp(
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

// The members the guild can name: the eight slots, filled from the save or from the guild's seed when a row is
// missing, and every scout it hired. A row whose shape or slot class no longer fits is dropped.
function readMembers(raw: unknown, seed: number): Record<string, GuildMember> {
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

// The candidates the desk holds: an absent list rebuilds the seed's three, and an empty list stays empty after a hire.
// A rebuilt desk keeps away from the names and faces the guild already shows.
function readScouts(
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

// The inheritance each teacher is passing now: only a teacher with an apprentice keeps one, and a stage past the last
// one or a missing skill pick is dropped.
function readInheritances(
  raw: unknown,
  apprentices: Readonly<Record<string, string>>,
): Record<string, ActiveInheritance> {
  const inheritances: Record<string, ActiveInheritance> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return inheritances;
  const saved = raw as Record<string, unknown>;
  for (const teacher of Object.keys(apprentices)) {
    const entry = saved[teacher];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const value = entry as Record<string, unknown>;
    if (typeof value.kind !== 'string' || !(INHERITANCE_TUNE.kinds as readonly string[]).includes(value.kind)) {
      continue;
    }
    const kind = value.kind as InheritanceKind;
    const stage = readNumber(value.stage);
    const rounds = readNumber(value.rounds);
    if (stage === null || rounds === null) continue;
    if (stage < 0 || stage >= INHERITANCE_TUNE.stages) continue;
    if (rounds < 0 || rounds >= INHERITANCE_TUNE.roundsPerStage) continue;
    let pick: ActionKind | undefined;
    if (kind === 'skill') {
      if (typeof value.pick !== 'string' || !(ACTION_KINDS as readonly string[]).includes(value.pick)) continue;
      pick = value.pick as ActionKind;
    }
    inheritances[teacher] = {
      kind,
      stage: Math.floor(stage),
      rounds: Math.floor(rounds),
      ...(pick ? { pick } : {}),
    };
  }
  return inheritances;
}

// How many apprentices each teacher has taken on in all, held to the table's limit.
function readInheritanceTaught(raw: unknown, roster: readonly string[]): Record<string, number> {
  const taught: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return taught;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!roster.includes(id)) continue;
    const count = clampCount(value, 0, INHERITANCE_TUNE.teacherApprentices);
    if (count > 0) taught[id] = count;
  }
  return taught;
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

function readScoutSeed(raw: unknown): number {
  const seed = readNumber(raw);
  return seed === null ? SCOUT_TUNE.seed : seed >>> 0;
}

// The members who left the guild for good. A member the game still knows stays out of the roster.
function readDeparted(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isString).filter(unique);
}

// The retired members still in the roster, once each.
function readRetired(raw: unknown, roster: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isString)
    .filter(id => roster.includes(id))
    .filter(unique);
}

// The stage a facility stands at, held to its table's last stage.
function readFacilityStage(raw: unknown, kind: FacilityKind): number {
  return clampCount(raw, 0, FACILITY_TUNE[kind].costs.length);
}

// The teachers at the training hall: members of the roster, once each, up to the place the hall holds.
function readTeachers(raw: unknown, roster: readonly string[], cap: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isString)
    .filter(id => roster.includes(id))
    .filter(unique)
    .slice(0, cap);
}

// The apprentice under each teacher: a member of the roster, not a teacher and not someone else's apprentice.
function readApprentices(raw: unknown, teachers: readonly string[], roster: readonly string[]): Record<string, string> {
  const apprentices: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return apprentices;
  const used = new Set<string>();
  for (const teacher of teachers) {
    const id = (raw as Record<string, unknown>)[teacher];
    if (!isString(id) || !roster.includes(id)) continue;
    if (id === teacher || teachers.includes(id) || used.has(id)) continue;
    apprentices[teacher] = id;
    used.add(id);
  }
  return apprentices;
}

function isMemberId(id: string): boolean {
  return ROSTER_ORDER.includes(id) || isScoutId(id);
}

function isScoutId(id: string): boolean {
  return /^scout-\d+-\d+$/.test(id);
}

// The item ids the guild has seen, kept to the ones still at the shop or desk, once each.
function readSeenIds(raw: unknown, allowed: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const allowedIds = new Set(allowed);
  return raw
    .filter(isString)
    .filter(id => allowedIds.has(id))
    .filter(unique);
}

// The equipment items in the guild's warehouse, one entry per copy. An item the game no longer knows is dropped.
function readWarehouse(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isString).filter(id => equipmentItem(id) !== undefined);
}

// Each roster member's equipped items, by slot. An item the game no longer knows, a slot the item does not fill, or a
// weapon the member's class may not use is dropped.
function readEquipment(
  raw: unknown,
  roster: readonly string[],
  members: Readonly<Record<string, GuildMember>>,
): Record<string, EquipmentLoadout> {
  const equipment: Record<string, EquipmentLoadout> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return equipment;
  const saved = raw as Record<string, unknown>;
  for (const id of roster) {
    const member = members[id];
    const value = saved[id];
    if (!member || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    const loadout: EquipmentLoadout = {};
    for (const slot of EQUIPMENT_SLOTS) {
      const itemId = (value as Record<string, unknown>)[slot];
      if (!isString(itemId)) continue;
      const item = equipmentItem(itemId);
      if (!item || item.slot !== slot || !itemUsableBy(item, member.classKind)) continue;
      loadout[slot] = itemId;
    }
    if (Object.keys(loadout).length > 0) equipment[id] = loadout;
  }
  return equipment;
}

function readCount(value: unknown): number {
  const number = readNumber(value);
  return number === null ? 0 : Math.max(0, Math.floor(number));
}

// The guild's money: a loan may leave it below zero, and the save keeps the debt. A missing or broken value starts at
// the new guild's money.
function readMoney(value: unknown): number {
  const number = readNumber(value);
  return number === null ? START_TUNE.money : Math.trunc(number);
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

// The seed the next rescue draws its outcomes from. A save without one starts at the table's seed.
function readRescueSeed(value: unknown): number {
  const number = readNumber(value);
  return number === null ? WIPE_TUNE.rescueSeed : number >>> 0;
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
