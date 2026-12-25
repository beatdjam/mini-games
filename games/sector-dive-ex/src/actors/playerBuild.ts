import type { WeaponItem, Player } from '../data/types.ts';
import { run } from './player.ts';
import { save } from '../core/save.ts';
import { startMaxHp, basicNow, startDmgMul } from '../core/rules.ts';
import { fillMag, newWeapon } from './weapons.ts';
import { TUNE, BAG_MAX, HP_PER_POINT, LEVEL_DMG_MUL, KIT_MAX } from '../data/progress.ts';
import { usingRestriction } from '../core/progress.ts';

// What the player sets out with (newPlayer), and what a level point bought during the dive adds to it

// ---- tuning numbers used only here ----
const PLAYER_R = 0.45; // body radius (m)
const SPD_UP_PER_LEVEL = 0.05; // move speed per speed upgrade level
const GAIN_UP_PER_LEVEL = 0.15; // bits per gain upgrade level
const STAM_UP_PER_LEVEL = 20; // max stamina per endurance upgrade level
const REGEN_UP_PER_LEVEL = 0.12; // stamina regen per cooling upgrade level
// (`tier`: the depth the dive starts from, which the base weapons are handed out for: core/rules.ts basicNow)
export function newPlayer(loadout: (WeaponItem | null)[], tier = 0): Player {
  const u = save.up,
    hp = startMaxHp(u.hp);
  // the dive starts with full magazines (options count; there are no chips yet)
  const ws = loadout
    .map(w => basicNow(w, tier))
    .map(w => (w ? fillMag(newWeapon(w.id, w.r, w.basic, w.plus, w.opts), 1) : null));
  return {
    x: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    hp,
    maxHp: hp,
    r: PLAYER_R,
    baseSpeed: TUNE.moveSpeed,
    spdMul: 1 + u.spd * SPD_UP_PER_LEVEL,
    dmgMul: 1,
    lvlDmg: startDmgMul(u.dmg),
    fireRate: 1,
    gainMul: 1 + u.gain * GAIN_UP_PER_LEVEL,
    leech: 0,
    pierce: 0,
    extra: 0,
    crit: 0,
    chain: 0,
    magnet: 1,
    reloadMul: 1,
    magMul: 1,
    st: TUNE.stamina + (u.stam || 0) * STAM_UP_PER_LEVEL,
    stMax: TUNE.stamina + (u.stam || 0) * STAM_UP_PER_LEVEL,
    stRegen: TUNE.staminaRegen * (1 + u.dash * REGEN_UP_PER_LEVEL),
    stDelay: 0,
    inv: 0,
    dashT: 0,
    sprint: false,
    ddx: 0,
    ddz: 0,
    weapons: ws,
    cur: 0,
    bag: Array(BAG_MAX).fill(null),
    kits: TUNE.kitStart + (usingRestriction('kit') ? 0 : u.kit),
    reloadT: 0,
    reloadMax: 1,
    fireCd: 0,
    tile: -1,
    bob: 0,
    fy: 0,
    vy: 0,
  };
}
// one level's point put into upgrade `id` during a dive (a milestone's level-up, screens/levelup.ts): what it adds to
// the player as it is, chips and all, on top of what the dive set out with (newPlayer). 'chip' is a chip to pick and is
// handled by the caller
export function applyLevelPoint(p: Player, id: string) {
  if (id === 'hp') {
    p.maxHp += HP_PER_POINT;
    p.hp += HP_PER_POINT;
  } else if (id === 'dmg') p.lvlDmg *= LEVEL_DMG_MUL;
  else if (id === 'spd') p.spdMul += SPD_UP_PER_LEVEL;
  else if (id === 'dash') p.stRegen += TUNE.staminaRegen * REGEN_UP_PER_LEVEL;
  else if (id === 'gain') p.gainMul += GAIN_UP_PER_LEVEL;
  else if (id === 'stam') {
    p.stMax += STAM_UP_PER_LEVEL;
    p.st += STAM_UP_PER_LEVEL;
  } else if (id === 'kit') p.kits = Math.min(KIT_MAX, p.kits + 1);
  else if (id === 'choice') run.choice = (run.choice ?? 0) + 1;
}
