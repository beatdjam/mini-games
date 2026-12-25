// The browser's storage: what was done so far, and the settings, each under its own key.
import { loadStore, migrateStore, saveStore, type StoreMigration } from '@engine/core/index.ts';
import type { KindId, Lesson } from '../data/ids.ts';

export const RECORD_KEY = 'seal-protocol-record';
export const SETTINGS_KEY = 'seal-protocol-settings';
const RECORD_VERSION = 1;
const MIGRATIONS: readonly StoreMigration<DiveRecord>[] = [];

export interface DiveRecord {
  v: number;
  dives: number;
  sealed: Record<KindId, number>;
  lesson: Lesson; // how many slots the next dive leaves to be found out (data/ids.ts)
  taught: string[]; // the lessons (view/hud/teach.ts) that are done
}
export interface Settings {
  lang: string | null; // null: the browser's
  sens: number; // look speed
  volume: number; // 0..1
}
const newRecord = (): DiveRecord => ({
  v: RECORD_VERSION,
  dives: 0,
  sealed: { mikaeri: 0, yobigoe: 0, hikui: 0 },
  lesson: 1,
  taught: [],
});
const newSettings = (): Settings => ({ lang: null, sens: 1, volume: 0.8 });

export let record: DiveRecord = newRecord(); // read by initStorage, changed by the functions below
export let settings: Settings = newSettings(); // the same

export function initStorage(): void {
  const { data, raw } = loadStore<DiveRecord>(RECORD_KEY, newRecord);
  record = migrateStore(data, raw, RECORD_VERSION, MIGRATIONS);
  settings = loadStore<Settings>(SETTINGS_KEY, newSettings).data;
}
export const sealedCount = (): number => Object.values(record.sealed).reduce((a, b) => a + b, 0);
function keep(change: Partial<DiveRecord>): void {
  record = { ...record, ...change };
  saveStore(RECORD_KEY, record);
}
export const countDive = (): void => keep({ dives: record.dives + 1 });
const LAST: Lesson = 3;
const NEXT: Record<Lesson, Lesson> = { 1: 2, 2: LAST, 3: LAST };
// a sealing leads on to the next lesson
export const countSealed = (kind: KindId, lesson: Lesson): void =>
  keep({ sealed: { ...record.sealed, [kind]: record.sealed[kind] + 1 }, lesson: NEXT[lesson] });
export const chooseLesson = (lesson: Lesson): void => keep({ lesson });
export const keepTaught = (taught: readonly string[]): void => keep({ taught: [...taught] });
export function changeSettings(change: Partial<Settings>): void {
  settings = { ...settings, ...change };
  saveStore(SETTINGS_KEY, settings);
}
