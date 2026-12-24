import type { Player, RunState, Weapon } from '../data/types.ts';

// The player and the run exist only during a run; on the base screen they are null (setPlayer(null) / setRun(null)).
// They are typed without null because nearly all code using them runs during a run; code that can also run
// on the base screen checks them (if (player) ..., run && ...).
// replaced only through setPlayer / setRun
export let player = null as unknown as Player;
export let run = null as unknown as RunState;
export function setPlayer(p: Player | null) {
  player = p as Player;
}
export function setRun(r: RunState | null) {
  run = r as RunState;
}
// the weapon in hand; during a run there always is one (normalizeWeapons keeps slot 0 filled)
export const currentWeapon = (): Weapon => player.weapons[player.cur]!;
