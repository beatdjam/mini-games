// The shape of the saved data. Reading and writing storage is in app/storage.ts.
import type { StoreMigration } from '@engine/core/index.ts';
import type { Mission } from './types.ts';

export interface MissionRecord {
  clears: number;
  bestSec: number | null;
  mostMen: number; // the most men who saw the morning
}
export interface SaveData {
  v: number;
  roster: string[]; // name ids of the men who came through the beach last
  records: Record<Mission, MissionRecord>;
}
export interface Settings {
  lang: string | null; // null: the browser's
  sens: number; // look speed
  mute: boolean;
}
export const SAVE_VERSION = 1;
export const MIGRATIONS: readonly StoreMigration<SaveData>[] = [];

const newRecord = (): MissionRecord => ({ clears: 0, bestSec: null, mostMen: 0 });
export const defaultSave = (): SaveData => ({
  v: SAVE_VERSION,
  roster: [],
  records: { drill: newRecord(), beach: newRecord(), church: newRecord() },
});
export const defaultSettings = (): Settings => ({ lang: null, sens: 1, mute: false });

export function recordClear(save: SaveData, mission: Mission, sec: number, men: readonly string[]): void {
  const r = save.records[mission];
  r.clears++;
  r.bestSec = r.bestSec === null ? sec : Math.min(r.bestSec, sec);
  r.mostMen = Math.max(r.mostMen, men.length);
  if (mission === 'beach') save.roster = [...men];
}
