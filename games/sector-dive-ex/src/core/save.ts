import type { EndlessRecord, GameMode, SaveData, WeaponItem } from '../data/types.ts';
import {
  ARCADE_OPEN,
  DEPTH_SCALE,
  MILESTONE_EVERY,
  MODE_TUNE,
  PER,
  isMilestone,
  milestoneBelow,
  type ModeTune,
} from '../data/progress.ts';
import { BIOMES } from '../data/biomes.ts';
import { RARITY, WEAPONS } from '../data/weapons.ts';
import { isTouch, type StoreMigration } from '@engine/core/index.ts';
import { decodeStore, encodeStore, loadStore, mergeDefaults, prefGet, prefSet, saveStore } from '@engine/core/index.ts';
import { setVolumes } from '@engine/audio/index.ts';
// Save data: defaults and conversions from older versions (reading / writing is engine/src/core/store.ts)
// ENDLESS keeps the key the game had before there were modes, so the save a player already has is the ENDLESS one
export const SAVE_KEY = 'sector-dive-ex-v1';
// ARCADE's save is its own: a dive in either mode leaves the other mode's progress and suspended dive as they were
export const ARCADE_SAVE_KEY = 'sector-dive-ex-arcade-v1';
// the settings are the same in both modes, so they are kept apart from either save
export const SETTINGS_KEY = 'sector-dive-ex-settings';
// the mode last chosen (a preference, like BASE_TAB_KEY)
export const MODE_KEY = 'sdx-mode';
// set for the one reload a mode switch makes (sessionStorage): the page it opens is the chosen mode, so the mode select
// is not shown again
export const MODE_CHOSEN_KEY = 'sdx-mode-chosen';
// dev: the way into the boss area to play it (dev/views/bossRush.ts) keeps a save of its own, so the real one is not touched
export const BOSS_RUSH_HASH = '#bossrush';
// ... and so does the bot that goes on diving (dev/views/bot.ts)
export const BOT_CLIMB_HASH = '#bot-climber';
// The mode being played. Until ARCADE's own game is in, the published page always plays ENDLESS, whatever was chosen last;
// the dev server can open either, so the mode select can be tried (#modes)
export const ACTIVE_MODE: GameMode =
  ARCADE_OPEN || import.meta.env.DEV ? (prefGet(MODE_KEY, 'endless') === 'arcade' ? 'arcade' : 'endless') : 'endless';
// whether the game is being played as ARCADE: the one place the two modes' rules part (task: an ARCADE dive)
let arcade = ACTIVE_MODE === 'arcade';
export const isArcade = (): boolean => arcade;
// the mode's coefficients (data/progress.ts MODE_TUNE): depth scale, bits, boss health, hidden upgrades, boss area depth
export const modeTune = (): ModeTune => MODE_TUNE[arcade ? 'arcade' : 'endless'];
// dev and tests only (the same handle as devBossArea in core/bossArea.ts): plays ARCADE's rules without the mode switch
export function devSetArcade(on: boolean) {
  arcade = on;
}
// the dev views' hashes come before the mode: they are a save of their own, not the mode's
export const saveKeyFor = (hash: string, dev: boolean, mode: GameMode = 'endless'): string =>
  dev && hash.startsWith(BOSS_RUSH_HASH)
    ? `${SAVE_KEY}-bossrush`
    : dev && hash.startsWith(BOT_CLIMB_HASH)
      ? `${SAVE_KEY}-climber`
      : mode === 'arcade'
        ? ARCADE_SAVE_KEY
        : SAVE_KEY;
export const ACTIVE_SAVE_KEY = saveKeyFor(location.hash, import.meta.env.DEV, ACTIVE_MODE);
export const BASE_TAB_KEY = 'sdx-base-tab'; // the base tab last opened (a preference, kept apart from the save)
// the version of the save's shape (1: stageV, levelV and supplyV are one version, and records is added; 2: a depth counts
// DEPTH_SCALE depths, so the depth fields are halved)
export const SAVE_VERSION = 2;
export const basicW = (id: string): WeaponItem => ({ id, r: 0, basic: true });
// one line of ENDLESS's records: loop 1 with no restriction until restrictions come
export const newEndlessRecord = (partial = false, best = 0, loop = 1, restriction = 'none'): EndlessRecord => ({
  loop,
  restriction,
  best,
  sec: 0,
  titanSec: null,
  kills: 0,
  dives: 0,
  deaths: 0,
  partial,
  titan: false,
});
export const defaultSave = (): SaveData => ({
  v: SAVE_VERSION,
  loop: 1,
  bits: 0,
  up: { hp: 0, dmg: 0, spd: 0, dash: 0, stam: 0, gain: 0, kit: 0, chip: 0, choice: 0 },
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
  records: {
    cleared: false,
    bossArea: null,
    bestTime: null,
    bestTimeContinued: null,
    bestTimeContinuedCount: null,
    endless: [newEndlessRecord()],
  },
  // the marks an older version of the game reads. Their values are fixed; they are not used to tell this save's version
  stageV: 2,
  levelV: 1,
  supplyV: 1,
  mods: {},
  suspend: null,
  continueFrom: null,
  challenge: null,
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
// the old fields (from before the level, 2026-10-17) are read once and then left out of the save
type LegacySave = SaveData & { canReboot?: boolean; pres?: { count: number; pts: number; up: Record<string, number> } };
// each mark is read from the save as stored, so a save that has it missing is converted the same way as one with the old value
function migrateTo1(out: SaveData, raw: Record<string, any>): undefined {
  // stageV 2: convert stage numbers saved under the old layout
  if (raw.stageV !== 2) {
    const conv = (st: number) => Math.floor(st / 5) * 4 + [0, 1, 2, 2, 3][st % 5];
    if (out.best) out.best = conv(out.best - 1) + 1;
    if (out.suspend && out.suspend.run) out.suspend.run.stage = conv(out.suspend.run.stage);
    out.stageV = 2;
  }
  // levelV 1 (2026-10-17): the base upgrades and the reboot became the level. The points in the base upgrades stay as
  // they were; the reboot's bonuses become points of what they were like (its +10 max HP a level, two thirds of an
  // armour point; its +5% max HP a level, about the same; its +5% damage, five eighths of an output point; the wider
  // chip choice as it was). Its starting bits, relic weapons and bit gain, and the points not spent, are dropped.
  // Enemies are no longer stronger after a reboot
  if (raw.levelV !== 1) {
    const old = out as LegacySave;
    const pu = old.pres?.up ?? {};
    out.up.hp = (out.up.hp || 0) + Math.round(((pu.hp || 0) * 10) / 15 + (pu.vit || 0) * 0.67);
    out.up.dmg = (out.up.dmg || 0) + Math.round(((pu.dmg || 0) * 5) / 8);
    out.up.choice = Math.max(out.up.choice || 0, pu.choice || 0);
    delete old.pres;
    delete old.canReboot;
    out.levelV = 1;
  }
  // supplyV 1 (2026-10-17): base weapons are no longer modded (they are issued for the start depth). The bits spent on
  // their + values and rarities come back, to spend on levels (the prices as they were: 50 x 1.5 a step up to +10, 1.2
  // a step after it; 300 to the 2nd rarity, 900 more to the 3rd)
  if (raw.supplyV !== 1) {
    const plusCost = (p: number) =>
      Math.round(50 * Math.pow(1.5, Math.min(p, 10)) * Math.pow(1.2, Math.max(0, p - 10)));
    for (const m of Object.values(out.mods || {})) {
      for (let p = 0; p < (m.plus || 0); p++) out.bits += plusCost(p);
      out.bits += [0, 300, 1200][m.r || 0] ?? 0;
    }
    out.mods = {};
    out.supplyV = 1;
  }
  // the defaults give it, but an old save may carry records as nothing; keep the shape settled from here on
  if (!out.records)
    out.records = {
      cleared: false,
      bossArea: null,
      bestTime: null,
      bestTimeContinued: null,
      bestTimeContinuedCount: null,
      endless: [],
    };
}
// the first milestone at or above `tier` (the boss area sits on one)
export const milestoneAtOrAbove = (tier: number): number =>
  isMilestone(tier) ? tier : milestoneBelow(tier) + MILESTONE_EVERY;
// A depth now covers what two did (DEPTH_SCALE), so the save's depths move to the depth that used to hold the same
// strength: new = floor(old / DEPTH_SCALE). The odd depths go to the shallower side (a little easier); the stages within
// a depth stay where they were. The boss area sits on a milestone, so its halved depth rounds up to the next one. A
// suspended dive's building is dropped: at a new depth the same seed may lay it out another way, so the dive goes on
// from the start of that depth (a checkpoint in the boss area keeps its place)
function migrateTo2(out: SaveData): undefined {
  const depth = (tier: number) => Math.floor(tier / DEPTH_SCALE);
  const stage = (s: number) => depth(Math.floor(s / PER)) * PER + (s % PER);
  out.shortcut = depth(out.shortcut);
  out.startTier = depth(out.startTier);
  out.peak = depth(out.peak);
  if (out.best) out.best = stage(out.best - 1) + 1;
  const area = out.records?.bossArea;
  if (area) area.tier = milestoneAtOrAbove(depth(area.tier));
  const run = out.suspend?.run;
  if (run) {
    // (in the boss area it keeps its place there: the area's depth was rounded up to a milestone above)
    run.stage = run.area && area ? area.tier * PER + (run.stage % PER) : stage(run.stage);
    run.startTier = depth(run.startTier);
    delete run.bld;
  }
}
// the conversions from older versions, in order (to = the version whose shape the function makes)
const MIGRATIONS: StoreMigration<SaveData>[] = [
  [1, migrateTo1],
  [2, migrateTo2],
];
// the settings both modes use: the one copy in SETTINGS_KEY, or—before they were shared—the ENDLESS save's
function loadSharedSettings(): SaveData['settings'] | null {
  const shared = loadStore(SETTINGS_KEY, () => defaultSave().settings);
  if (shared.raw) return shared.data;
  const endless = loadStore(SAVE_KEY, defaultSave);
  return endless.raw ? endless.data.settings : null;
}
// ---- a save that cannot be read as it is (cut off, written by another version, edited) ----
// Whatever the game would stop on at start-up is put right here, so that the base always opens and what can be read is
// kept: a part that is not of its shape takes its default, and a weapon, a record row, a challenge or a suspended dive
// that cannot be read is dropped
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isWeapon = (w: unknown): w is WeaponItem =>
  isRecord(w) && !!WEAPONS[String(w.id)] && !!RARITY[Number(w.r)] && (!w.opts || Array.isArray(w.opts));
function canResume(sn: unknown): boolean {
  if (!isRecord(sn) || !isRecord(sn.run) || !isRecord(sn.P)) return false;
  const { stage, route } = sn.run,
    held = [sn.P.weapons, sn.P.bag];
  return (
    Number.isFinite(stage) &&
    Array.isArray(route) &&
    route.length > 0 &&
    route.every(n => !!BIOMES[n]) &&
    held.every(list => list === undefined || (Array.isArray(list) && list.every(w => w === null || isWeapon(w))))
  );
}
// the numbers of a group that hold something else go back to the default's
function restoreNumbers(group: Record<string, unknown>, base: Record<string, unknown>) {
  for (const [k, v] of Object.entries(base)) if (typeof v === 'number' && !Number.isFinite(group[k])) group[k] = v;
}
function dropBroken(out: SaveData) {
  const base = defaultSave();
  for (const k of ['up', 'unlocked', 'bossSeen', 'settings'] as const)
    if (!isRecord(out[k])) Object.assign(out, { [k]: base[k] });
  restoreNumbers(out as unknown as Record<string, unknown>, { ...base, loop: undefined });
  restoreNumbers(out.up, base.up);
  restoreNumbers(
    out.settings as unknown as Record<string, unknown>,
    base.settings as unknown as Record<string, unknown>,
  );
  if (isRecord(out.mods)) for (const [id, m] of Object.entries(out.mods)) if (!isRecord(m)) delete out.mods[id];
  if (Array.isArray(out.loadout)) out.loadout = out.loadout.map(w => (isWeapon(w) ? w : null));
  if (Array.isArray(out.stash)) out.stash = out.stash.filter(isWeapon);
  const rec: unknown = out.records;
  if (isRecord(rec)) {
    if (Array.isArray(rec.endless)) rec.endless = rec.endless.filter(isRecord);
    if (!isRecord(rec.bossArea) || !Array.isArray(rec.bossArea.beaten)) rec.bossArea = null;
  }
  if (!isRecord(out.challenge) || !isRecord(out.challenge.main)) out.challenge = null;
  if (!canResume(out.suspend)) out.suspend = null;
}
// reads one save (the game reads ACTIVE_SAVE_KEY; the key is for the mode select and the tests)
export function loadSaveFrom(key: string): SaveData {
  const { data: out, raw: s } = loadStore(key, defaultSave);
  const shared = loadSharedSettings();
  if (shared) out.settings = shared;
  if (s) dropBroken(out);
  // broken data fixed whatever the version (not part of the conversions below)
  const assist: unknown = out.settings.assist; // saves from before the setting had levels hold a boolean
  if (typeof assist === 'boolean') out.settings.assist = assist ? 'weak' : 'off';
  // ARCADE's record of its fastest clear came in without a new save version: an older save has no value for it
  if (!out.records)
    out.records = {
      cleared: false,
      bossArea: null,
      bestTime: null,
      bestTimeContinued: null,
      bestTimeContinuedCount: null,
      endless: [],
    };
  else {
    if (out.records.bestTime === undefined) out.records.bestTime = null;
    // the continued clear's record came in the same way (CONTINUE): an older save has no value for it
    if (out.records.bestTimeContinued === undefined) out.records.bestTimeContinued = null;
    if (out.records.bestTimeContinuedCount === undefined) out.records.bestTimeContinuedCount = null;
  }
  // ARCADE: where the result screen's CONTINUE goes (none in an older save)
  if (out.continueFrom === undefined) out.continueFrom = null;
  // ENDLESS's restriction challenge came in without a new save version: an older save is not in one
  if (out.challenge === undefined) out.challenge = null;
  if (!s) return out;
  if (!Array.isArray(out.loadout))
    out.loadout = [basicW(s.weapon && out.unlocked[s.weapon] ? s.weapon : 'pistol'), null];
  if (!out.loadout[0]) out.loadout[0] = basicW('pistol');
  if (!Array.isArray(out.stash)) out.stash = [];
  const v = typeof s.v === 'number' ? s.v : 0;
  for (const [to, migrate] of MIGRATIONS) if (to > v) migrate(out, s);
  // ENDLESS's records came in without a new save version: a save that was played before them gets one partial row, whose
  // best is the save's (after the conversions above). A save with no dive yet starts clean
  if (!s.records || !Array.isArray(s.records.endless)) {
    const partial = out.runs > 0;
    out.records.endless = [newEndlessRecord(partial, partial ? out.best : 0)];
  }
  // the loop and its TITAN clear came in without a new save version: an older save has no value for them. Its loop 1 row
  // takes the save's TITAN clear, since it holds the play from before the rows began; the other loops are not cleared
  if (typeof out.loop !== 'number' || out.loop < 1) out.loop = 1;
  const rawEndless: Record<string, any>[] = Array.isArray(s.records?.endless) ? s.records.endless : [];
  for (const row of out.records.endless) {
    const raw = rawEndless.find(r => r && r.loop === row.loop && r.restriction === row.restriction);
    if (typeof raw?.titan !== 'boolean') row.titan = row.loop === 1 ? out.records.cleared : false;
  }
  out.v = Math.max(v, SAVE_VERSION);
  return out;
}
const loadSave = (): SaveData => loadSaveFrom(ACTIVE_SAVE_KEY);
// the save data; replaced only through setSave
export let save = loadSave();
export function setSave(s: SaveData) {
  save = s;
}
// the engine's audio reads its volumes from these
export function syncVolumes() {
  setVolumes(save.settings.sfx ?? 1, save.settings.bgm ?? 0.6);
}
// the save is the current mode's; the settings also go in their own copy, which both modes read
export function persist() {
  saveStore(ACTIVE_SAVE_KEY, save);
  saveStore(SETTINGS_KEY, save.settings);
}
// switches the mode: the save being played is stored first, then the page reloads so every screen reads the other save
export function switchMode(mode: GameMode) {
  persist();
  prefSet(MODE_KEY, mode);
  try {
    sessionStorage.setItem(MODE_CHOSEN_KEY, '1');
  } catch (e) {}
  location.reload();
}
// true once after a mode switch's reload (and clears the mark): the start-up skips the mode select then
export function takeModeChosen(): boolean {
  try {
    const chosen = sessionStorage.getItem(MODE_CHOSEN_KEY) !== null;
    sessionStorage.removeItem(MODE_CHOSEN_KEY);
    return chosen;
  } catch (e) {
    return false;
  }
}
// whether that mode's save has a dive suspended in it (the mark on the mode select); reads only, never changes `save`
export function hasSuspendIn(mode: GameMode): boolean {
  const { data, raw } = loadStore(mode === 'arcade' ? ARCADE_SAVE_KEY : SAVE_KEY, defaultSave);
  return !!raw && isRecord(data.suspend);
}
// save codes for moving a save between devices (settings tab > data; the format is engine/src/core/store.ts encodeStore)
const SAVE_CODE_TAG = 'SDX1';
// the code carries the mode it was written in, beside the save's own fields
export const exportSave = (): string => encodeStore(SAVE_CODE_TAG, { ...save, mode: ACTIVE_MODE });
const readCode = (code: string): Record<string, unknown> | null => {
  const obj = decodeStore(SAVE_CODE_TAG, code);
  return isRecord(obj) && 'bits' in obj ? obj : null;
};
// The mode a code was written in. A code from before codes carried it is told by what only one mode writes; null when it
// has no such mark, or marks of both (a code of the other mode was read into that save once)
function modeOfCode(obj: Record<string, unknown>): GameMode | null {
  if (obj.mode === 'arcade' || obj.mode === 'endless') return obj.mode;
  const rec = isRecord(obj.records) ? obj.records : {},
    rows: unknown[] = Array.isArray(rec.endless) ? rec.endless : [];
  const fromArcade =
    isRecord(obj.continueFrom) || typeof rec.bestTime === 'number' || typeof rec.bestTimeContinued === 'number';
  // (a row's `titan` and `best` are no mark: loadSaveFrom fills them in for either mode)
  const fromEndless =
    isRecord(obj.challenge) || Number(obj.loop) > 1 || rows.some(row => isRecord(row) && Number(row.dives) > 0);
  if (fromArcade === fromEndless) return null;
  return fromArcade ? 'arcade' : 'endless';
}
// why a code cannot be read in the mode being played: it isn't a Sector Dive Extended save, or it is the other mode's.
// null when it can
export function importProblem(code: string): 'invalid' | 'otherMode' | null {
  const obj = readCode(code);
  if (!obj) return 'invalid';
  return (modeOfCode(obj) ?? ACTIVE_MODE) === ACTIVE_MODE ? null : 'otherMode';
}
// false, with nothing written, when the code has a problem (importProblem). On success the save is stored and read back
// like one at start-up (defaults filled in, old formats converted); the caller reloads the page so every screen picks it up
export function importSave(code: string): boolean {
  const obj = readCode(code);
  if (!obj || importProblem(code)) return false;
  const { mode: _mode, ...data } = obj;
  saveStore(ACTIVE_SAVE_KEY, data);
  // the code carries settings too: both modes take them from now on (a code without them gives the defaults)
  saveStore(SETTINGS_KEY, mergeDefaults(defaultSave().settings, isRecord(data.settings) ? data.settings : {}));
  setSave(loadSave());
  return true;
}
