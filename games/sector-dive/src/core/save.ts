import type { SaveData, Snapshot, WeaponItem } from '../data/types.ts';
import { isTouch } from '@engine/core/index.ts';
import { decodeStore, encodeStore, loadStore, saveStore } from '@engine/core/index.ts';
import { setVolumes } from '@engine/audio/index.ts';
import { BIOMES } from '../data/biomes.ts';
import { AFFIX, RARITY, WEAPONS } from '../data/weapons.ts';
// Save data: defaults and conversions from older versions (reading / writing is engine/src/core/store.ts)
export const SAVE_KEY = 'sector-dive-v1';
export const BASE_TAB_KEY = 'sd-base-tab'; // the base tab last opened (a preference, kept apart from the save)
export const basicW = (id: string): WeaponItem => ({ id, r: 0, basic: true });
export const defaultSave = (): SaveData => ({
  bits: 0,
  up: { hp: 0, dmg: 0, spd: 0, dash: 0, stam: 0, gain: 0, kit: 0, chip: 0 },
  unlocked: { pistol: true },
  loadout: [basicW('pistol'), null],
  stash: [],
  shortcut: 0,
  startTier: 0,
  peak: 0,
  best: 0,
  runs: 0,
  bossKills: 0,
  bossSeen: {},
  stageV: 2,
  mods: {},
  canReboot: false,
  pres: { count: 0, pts: 0, up: { gain: 0, hp: 0, funds: 0, relic: 0, choice: 0, dmg: 0, vit: 0 } },
  suspend: null,
  settings: {
    lang: null,
    autofire: isTouch,
    assist: 'weak',
    sens: 1,
    bgm: 0.6,
    sfx: 1,
    leftFire: true,
    stickDash: false,
    layout: {},
    keys: {}, // only the actions the player changed (changedBindings); the rest use KEY_ACTIONS' defaults
  },
});
// ---- broken values ----
// A save that is valid JSON but holds values the game can't use would stop the page at every start, before the screen
// with the data wipe is up. Only what is broken goes back to its default; the rest of the save stays as it was stored.
type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
// groups and numbers of the default save that are not a group / a number in `data`
function restoreFields(data: Fields, defaults: Fields) {
  for (const [key, def] of Object.entries(defaults)) {
    const value = data[key];
    if (isFields(def)) {
      if (isFields(value)) restoreFields(value, def);
      else data[key] = def;
    } else if (typeof def === 'number' && !Number.isFinite(value)) data[key] = def;
  }
}
// the weapon with an unknown rarity or option taken off; null when it is no weapon of this game
function usableWeapon(w: unknown): WeaponItem | null {
  if (!isFields(w) || !WEAPONS[String(w.id)]) return null;
  const item = w as unknown as WeaponItem; // its id is known; the other fields are put right here
  if (!RARITY[item.r]) item.r = 0;
  if (item.opts) item.opts = Array.isArray(item.opts) ? item.opts.filter(o => AFFIX[o]) : [];
  return item;
}
// can the run be resumed: a stage, sectors that exist, a weapon in the first slot and a bag
function usableSnapshot(sn: Snapshot): boolean {
  const { run, P } = sn;
  if (!isFields(run) || !isFields(P) || !Number.isInteger(run.stage)) return false;
  if (!Array.isArray(run.route) || !run.route.length || !run.route.every(i => BIOMES[i])) return false;
  if (!Array.isArray(P.weapons) || !Array.isArray(P.bag) || !P.weapons[0]) return false;
  return [...P.weapons, ...P.bag].every(w => w === null || usableWeapon(w));
}
function repairSave(out: SaveData) {
  restoreFields(out as unknown as Fields, defaultSave() as unknown as Fields);
  for (const [id, mod] of Object.entries(out.mods))
    if (!isFields(mod) || !Number.isFinite(mod.plus) || !RARITY[mod.r]) delete out.mods[id];
  if (Array.isArray(out.loadout)) out.loadout = out.loadout.map(usableWeapon);
  if (Array.isArray(out.stash)) out.stash = out.stash.map(usableWeapon).filter((w): w is WeaponItem => !!w);
  if (out.suspend && !usableSnapshot(out.suspend)) out.suspend = null;
  if (out.suspend) out.suspend.run.perks = (out.suspend.run.perks || []).filter(p => typeof p === 'string');
}
function loadSave(): SaveData {
  const { data: out, raw: s } = loadStore(SAVE_KEY, defaultSave);
  if (!s) return out;
  repairSave(out);
  const assist: unknown = out.settings.assist; // saves from before the setting had levels hold a boolean
  if (typeof assist === 'boolean') out.settings.assist = assist ? 'weak' : 'off';
  if (!Array.isArray(out.loadout))
    out.loadout = [basicW(s.weapon && out.unlocked[s.weapon] ? s.weapon : 'pistol'), null];
  if (!out.loadout[0]) out.loadout[0] = basicW('pistol');
  if (!Array.isArray(out.stash)) out.stash = [];
  // stageV 2: depths went from 4 floors + boss to 3 floors + boss; convert stage numbers saved under the old layout
  if (s.stageV !== 2) {
    const conv = (st: number) => Math.floor(st / 5) * 4 + [0, 1, 2, 2, 3][st % 5];
    if (out.best) out.best = conv(out.best - 1) + 1;
    if (out.suspend && out.suspend.run) out.suspend.run.stage = conv(out.suspend.run.stage);
    out.stageV = 2;
  }
  return out;
}
// the save data; replaced only through setSave
export let save = loadSave();
export function setSave(s: SaveData) {
  save = s;
}
// the engine's audio reads its volumes from these
export function syncVolumes() {
  setVolumes(save.settings.sfx ?? 1, save.settings.bgm ?? 0.6);
}
export function persist() {
  saveStore(SAVE_KEY, save);
}
// save codes for moving a save between devices (settings tab > data; the format is engine/src/core/store.ts encodeStore)
const SAVE_CODE_TAG = 'SD1';
export const exportSave = (): string => encodeStore(SAVE_CODE_TAG, save);
// false when the code isn't a Sector Dive save. On success the save is stored and read back like one at start-up
// (defaults filled in, old formats converted); the caller reloads the page so every screen picks it up
const readCode = (code: string): object | null => {
  const obj = decodeStore(SAVE_CODE_TAG, code);
  return obj && typeof obj === 'object' && !Array.isArray(obj) && 'bits' in obj ? obj : null;
};
export const importSaveCheck = (code: string): boolean => !!readCode(code);
export function importSave(code: string): boolean {
  const obj = readCode(code);
  if (!obj) return false;
  saveStore(SAVE_KEY, obj);
  setSave(loadSave());
  return true;
}
