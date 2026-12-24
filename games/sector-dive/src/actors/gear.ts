// What the player does with the weapons and kits carried: switching, picking up, stowing, using a kit.
import { rand } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { sfx } from '@engine/audio/index.ts';
import { toast } from '@engine/ui/index.ts';
import { BAG_MAX } from '../data/progress.ts';
import { addPickup, nearPickup, setNear } from '../world/entities.ts';
import { state } from '../flow/state.ts';
import { weaponHud } from '../ui/hud.ts';
import { kitHealAmount } from './combat.ts';
import { currentWeapon, player } from './player.ts';
import { GUNFX, setVM } from './viewmodel.ts';
import { weaponText } from './weapons.ts';

export function selectSlot(k: number) {
  if (state !== 'play' || k === player.cur || !player.weapons[k]) return;
  player.cur = k;
  player.reloadT = 0;
  player.fireCd = Math.max(player.fireCd, 0.2);
  GUNFX.gunKick = 0.15;
  setVM(currentWeapon().id);
  weaponHud();
}
export function swapWeapon() {
  selectSlot(player ? player.cur ^ 1 : 0);
}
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
  sfx('pick');
  GUNFX.gunKick = 0.12;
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
