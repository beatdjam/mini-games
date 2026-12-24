import { state } from '../flow/state.ts';
import { player, currentWeapon } from './player.ts';
import { sfx } from '@engine/audio/index.ts';
import { GUNFX, setVM } from './viewmodel.ts';
import { weaponHud } from '../ui/hud.ts';
import { toast } from '@engine/ui/index.ts';
import { t, rand } from '@engine/core/index.ts';

import { nearPickup, setNear, addPickup } from '../world/entities.ts';
import { isArcade } from '../core/save.ts';
import { unlockFoundWeapon } from '../core/progress.ts';
import { WEAPONS } from '../data/weapons.ts';
import { weaponText } from './weapons.ts';
import { BAG_MAX, TUNE } from '../data/progress.ts';

// What the player does with the weapons and the med kits they carry: changing the one in hand, taking one off the
// floor, using a kit. The keys and buttons for it are in ui/input.ts, the bag's screen in screens/bag.ts

export function selectSlot(k: number) {
  if (state !== 'play' || k === player.cur || !player.weapons[k]) return;
  player.cur = k;
  player.reloadT = 0;
  player.fireCd = Math.max(player.fireCd, 0.2);
  sfx('equip', 80);
  GUNFX.gunKick = 0.15;
  setVM(currentWeapon().id);
  weaponHud();
}
export function swapWeapon() {
  selectSlot(player ? player.cur ^ 1 : 0);
}
// what a med kit heals
export const kitHealAmount = (): number => Math.round(Math.max(TUNE.kitHeal, player.maxHp * TUNE.kitHealPct));
export function useKit() {
  if (!player || (state !== 'play' && state !== 'bag')) return;
  if (player.kits <= 0) {
    toast(t('run.noKit'), 1200);
    return;
  }
  if (player.hp >= player.maxHp) {
    toast(t('run.hpFull'), 1200);
    return;
  }
  const heal = kitHealAmount();
  player.kits--;
  player.hp = Math.min(player.maxHp, player.hp + heal);
  sfx('heal');
  toast(`HP +${heal}`, 1000);
  weaponHud();
}
export function normalizeWeapons() {
  if (!player.weapons[0] && player.weapons[1]) {
    player.weapons[0] = player.weapons[1];
    player.weapons[1] = null;
  }
  if (!player.weapons[player.cur]) player.cur = 0;
  player.reloadT = 0;
  setVM(currentWeapon().id);
}
// Picking up a weapon: the player chooses between holding it now and putting it in the bag.
function takeNearby() {
  if (state !== 'play' || !nearPickup) return null;
  const p = nearPickup;
  p.dead = true;
  p.mesh.visible = false; // the engine world disposes it
  setNear(null);
  sfx('equip');
  GUNFX.gunKick = 0.12;
  // ARCADE: finding a weapon unlocks its kind for the base (first time: a toast)
  if (p.w && isArcade() && unlockFoundWeapon(p.w.id))
    toast(t('run.weaponUnlocked', { name: WEAPONS[p.w.id].name }), 1200);
  return p.w;
}
// hold it: fills the empty second slot, otherwise swaps with the weapon in hand (that one is dropped here)
export function equipNearby() {
  const nw = takeNearby();
  if (!nw) return;
  if (!player.weapons[1]) {
    player.weapons[1] = nw;
    player.cur = 1;
    normalizeWeapons();
    toast(t('run.equipped', { w: weaponText(nw) }), 1400);
  } else {
    const old = currentWeapon();
    player.weapons[player.cur] = nw;
    normalizeWeapons();
    addPickup('weapon', player.x + rand(-0.5, 0.5), player.z + rand(-0.5, 0.5), { w: old });
    toast(t('run.swapped', { w: weaponText(old) }), 1400);
  }
  weaponHud();
}
export function stowNearby() {
  if (!nearPickup || !player.bag.includes(null)) {
    if (nearPickup) toast(t('run.bagFull'), 1000);
    return;
  }
  const nw = takeNearby();
  if (!nw) return;
  player.bag[player.bag.indexOf(null)] = nw;
  toast(t('run.stowed', { w: weaponText(nw), n: player.bag.filter(Boolean).length, max: BAG_MAX }), 1400);
  weaponHud();
}
