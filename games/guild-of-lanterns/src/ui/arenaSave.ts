// The guild's save. The shape and its older versions are in logic/save/guild.ts and the store in ui/app/storage.ts;
// this file stays as the entry the page and the tests load.
export { ARENA_SAVE_KEY } from '../logic/save/guild.ts';
export { loadGuildProgress, resetGuildProgress, writeGuildProgress } from './app/storage.ts';
