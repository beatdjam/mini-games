// The saves in localStorage: the page's save and the guild's. The shapes and their older versions are in
// logic/save/; this module only reads and writes them through the engine's store.
import { loadStore, saveStore } from '@engine/core/index.ts';
import { createGuildProgress, openTrainingHall, type GuildProgress } from '../../logic/arena.ts';
import {
  ARENA_SAVE_KEY,
  defaultGuildSave,
  guildSaveShape,
  readGuildSave,
  type RawGuildSave,
} from '../../logic/save/guild.ts';
import { SAVE_KEY, defaultPageSave, pageSaveShape, readPageSave, type PageSave } from '../../logic/save/page.ts';

export function loadPageSave(): PageSave {
  const { data, raw } = loadStore<PageSave>(SAVE_KEY, defaultPageSave);
  return readPageSave(data, raw);
}

export function writePageSave(data: PageSave): void {
  saveStore(SAVE_KEY, pageSaveShape(data));
}

export function loadGuildProgress(): GuildProgress {
  const { data, raw } = loadStore<RawGuildSave>(ARENA_SAVE_KEY, defaultGuildSave);
  return readGuildSave(data, raw);
}

export function writeGuildProgress(progress: GuildProgress): void {
  openTrainingHall(progress);
  saveStore(ARENA_SAVE_KEY, guildSaveShape(progress));
}

export function resetGuildProgress(): GuildProgress {
  const progress = createGuildProgress();
  writeGuildProgress(progress);
  return progress;
}
