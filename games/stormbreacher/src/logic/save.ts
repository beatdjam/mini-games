// The shape of the saved data. Reading and writing storage is in app/storage.ts.
import type { StoreMigration } from '@engine/core/index.ts';
import { type Mission, MISSIONS } from '../data/areas.ts';

export interface MissionRecord {
  clears: number;
  bestSec: number | null;
  mostMen: number; // the most men who saw the morning
}
type Names = Partial<Record<Mission, string[]>>;
export interface SaveData {
  v: number;
  // by mission, from its last win: the name ids of the men who came through, and of those who fell
  men: Names;
  fallen: Names;
  records: Record<Mission, MissionRecord>;
}
export interface Settings {
  lang: string | null; // null: the browser's
  sens: number; // look speed
  mute: boolean;
}
const newRecord = (): MissionRecord => ({ clears: 0, bestSec: null, mostMen: 0 });
export const defaultSave = (): SaveData => ({
  v: SAVE_VERSION,
  men: {},
  fallen: {},
  records: Object.fromEntries(MISSIONS.map(id => [id, newRecord()])) as Record<Mission, MissionRecord>,
});
export const SAVE_VERSION = 2;
// 2: the men are kept by mission, not only those of the beach
export const MIGRATIONS: readonly StoreMigration<SaveData>[] = [
  [
    2,
    (save, raw) => {
      if (Array.isArray(raw.roster)) save.men = { beach: raw.roster };
    },
  ],
];
export const defaultSettings = (): Settings => ({ lang: null, sens: 1, mute: false });

// a mission is open when the one before it was won
export function isOpenTo(save: SaveData, mission: Mission): boolean {
  const before = MISSIONS[MISSIONS.indexOf(mission) - 1];
  return mission === 'drill' || mission === 'beach' || save.records[before].clears > 0;
}
export interface Outcome {
  mission: Mission;
  sec: number;
  men: readonly string[];
  fallen: readonly string[];
}
export function recordClear(save: SaveData, { mission, sec, men, fallen }: Outcome): void {
  const r = save.records[mission];
  r.clears++;
  r.bestSec = r.bestSec === null ? sec : Math.min(r.bestSec, sec);
  r.mostMen = Math.max(r.mostMen, men.length);
  if (mission === 'drill') return;
  save.men[mission] = [...men];
  save.fallen[mission] = [...fallen];
}
// who sets out: the men who came through the mission before (playing an old one again changes only what follows it)
export function rosterFor(save: SaveData, mission: Mission): readonly string[] {
  return save.men[MISSIONS[MISSIONS.indexOf(mission) - 1]] ?? [];
}
// everyone who fell, or only those before `mission`
export const allFallen = (save: SaveData, mission?: Mission): string[] =>
  MISSIONS.slice(0, mission ? MISSIONS.indexOf(mission) : undefined).flatMap(id => save.fallen[id] ?? []);
