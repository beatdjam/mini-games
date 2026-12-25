// A dungeon's depth record: the deepest floor a party has cleared there, and how many times the dungeon was cleared.
// It reads the tables and never draws.
import { DUNGEON_IDS, DUNGEONS } from '../../data/dungeons.ts';
import type { DungeonId } from '../../data/types.ts';
import type { DiveDepthRecord, DiveEnd } from '../dive.ts';

export interface DungeonRecord {
  deepest: number; // floors cleared at the deepest, from 0 to the dungeon's floor count
  clears: number; // dives that cleared the dungeon
}

// Every dungeon's record at the start: no floor cleared and no clear yet.
export function zeroDungeonRecords(): Record<DungeonId, DungeonRecord> {
  const records = {} as Record<DungeonId, DungeonRecord>;
  for (const id of DUNGEON_IDS) records[id] = { deepest: 0, clears: 0 };
  return records;
}

// One dungeon's record, held to the dungeon's floors and a whole number.
export function clampDungeonRecord(record: DungeonRecord, dungeon: DungeonId): DungeonRecord {
  const floors = DUNGEONS[dungeon].floors.length;
  const deepest = Number.isFinite(record.deepest) ? Math.floor(record.deepest) : 0;
  const clears = Number.isFinite(record.clears) ? Math.floor(record.clears) : 0;
  return {
    deepest: Math.max(0, Math.min(floors, deepest)),
    clears: Math.max(0, clears),
  };
}

// The record a dungeon carries in the guild; a missing entry reads as no record.
export function dungeonRecordOf(
  records: Readonly<Record<DungeonId, DungeonRecord>>,
  dungeon: DungeonId,
): DungeonRecord {
  const record = records[dungeon];
  return record ? clampDungeonRecord(record, dungeon) : { deepest: 0, clears: 0 };
}

// A dive in one dungeon ended after clearing `depth` floors: the record keeps the deepest floor it cleared and counts a
// clear. Returns the rise from the deepest floor at the dive's start when this dive reached the deepest record, or null
// when the record stayed or another party's dive holds it.
export function recordDiveDepth(
  records: Record<DungeonId, DungeonRecord>,
  dungeon: DungeonId,
  depth: number,
  end: DiveEnd,
  before: number,
): DiveDepthRecord | null {
  const current = dungeonRecordOf(records, dungeon);
  const floors = DUNGEONS[dungeon].floors.length;
  const cleared = Number.isFinite(depth) ? Math.max(0, Math.min(floors, Math.floor(depth))) : 0;
  const start = Number.isFinite(before) ? Math.max(0, Math.min(floors, Math.floor(before))) : current.deepest;
  const next: DungeonRecord = {
    deepest: Math.max(current.deepest, cleared),
    clears: current.clears + (end === 'clear' ? 1 : 0),
  };
  records[dungeon] = next;
  if (cleared > start && cleared === next.deepest)
    return { before: start, after: next.deepest, cleared: end === 'clear' };
  return null;
}
