// The browser's storage: the campaign and the settings, each under its own key.
import { loadStore, migrateStore, saveStore } from '@engine/core/index.ts';
import {
  defaultSave,
  defaultSettings,
  MIGRATIONS,
  recordClear,
  SAVE_VERSION,
  type SaveData,
  type Settings,
} from '../logic/save.ts';
import type { Mission } from '../logic/types.ts';

// (the keys stormbreacher-v1 and stormbreacher-suspend belong to the game this one replaced; they are not read)
export const SAVE_KEY = 'stormbreacher-campaign';
export const SETTINGS_KEY = 'stormbreacher-settings';

export let save: SaveData = defaultSave(); // read by initStorage, changed by settleClear
export let settings: Settings = defaultSettings(); // read by initStorage, changed by changeSettings

export function initStorage(): void {
  const { data, raw } = loadStore<SaveData>(SAVE_KEY, defaultSave);
  save = migrateStore(data, raw, SAVE_VERSION, MIGRATIONS);
  settings = loadStore<Settings>(SETTINGS_KEY, defaultSettings).data;
}
export function settleClear(mission: Mission, sec: number, men: readonly string[]): void {
  recordClear(save, mission, sec, men);
  saveStore(SAVE_KEY, save);
}
export function changeSettings(change: Partial<Settings>): void {
  settings = { ...settings, ...change };
  saveStore(SETTINGS_KEY, settings);
}
