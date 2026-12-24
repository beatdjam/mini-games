// The steps that carry an older save forward, one for each version. A step reads only the stored shape of its version;
// the readers beside it fill what is still missing.
import { bossOnEncounter } from '../../../data/bosses.ts';
import { DIVE_TUNE } from '../../../data/dive.ts';
import { DUNGEONS, DUNGEON_IDS } from '../../../data/dungeons.ts';
import { zeroAptitude } from '../../../data/growth.ts';
import { FACILITY_TUNE } from '../../../data/guild.ts';
import { LEAGUES, leagueMatchIndexes } from '../../../data/leagues.ts';
import { faceBaseId } from '../../../data/memberPool.ts';
import { ORIGINAL_FACE_COLOR } from '../../../data/roster.ts';
import type { DungeonId } from '../../../data/types.ts';
import { conqueredLeagues } from '../../arena.ts';
import type { CarryOverflow } from '../../dive.ts';
import { guildLevelCap } from '../../growth.ts';
import { addDiveCarry } from '../../guild/carry.ts';
import { clampDungeonRecord, zeroDungeonRecords, type DungeonRecord } from '../../guild/depthRecord.ts';
import { zeroDungeonWear } from '../../guild/diveWear.ts';
import { shopStockAtCap } from '../../guild/equipment.ts';
import type { SaveMigration } from '../migrate.ts';
import { clampCleared } from './arena.ts';
import type { RawGuildSave } from './shape.ts';
import { clampCount, readCount, readNumber } from './values.ts';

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
  // Version 33 read a dive's last-row actions from the guild and kept no rescued members: a saved dive takes its
  // members' actions at the guild now, and whom it had brought home stays unknown.
  33: raw => ({ ...raw, dives: withDiveFallbacks(raw.dives, raw.fallbacks) }),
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

// A dive saved before it kept its own last-row actions carries the ones its members have at the guild.
function withDiveFallbacks(raw: unknown, guild: unknown): unknown {
  if (!Array.isArray(raw)) return raw;
  const actions = new Map(Object.entries(guild && typeof guild === 'object' ? guild : {}));
  return raw.map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    const dive = item as Record<string, unknown>;
    const fallbacks: Record<string, unknown> = {};
    for (const member of Array.isArray(dive.members) ? dive.members : []) {
      const id: unknown = member && typeof member === 'object' ? (member as Record<string, unknown>).id : null;
      if (typeof id === 'string' && actions.has(id)) fallbacks[id] = actions.get(id);
    }
    return { ...dive, fallbacks };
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
