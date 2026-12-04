import { FORTRESS_TUNE } from './fortress.ts';
// The swarm spike (exp/sb-swarm-no-ammo, 2026-12-04): no ammo count on the main gun, so the enemies can come in crowds.
// Only on this branch; the values are a first guess to play, not a balance.
export const SWARM_SPIKE = {
  infiniteMain: true, // the main gun never runs dry
  budgetMul: 3, // each sector's trickle budget
  counterMul: 3, // each sector's counterattack
  aheadMin: 10, // an enemy of the trickle or the counterattack comes out at least this far inland of the mech (m), never behind it
  allyHpMul: 3, // the allied mechs' health, so they last in the crowd
  secureArmor: 30, // the armour a securing gives back (of 200)
} as const;

// Which side of the fortress's walls a z is on: 0 the sea side, 1 inside, 2 the land side (swarm spike). An enemy on the
// ground comes out only on the mech's side, so a crowd does not pile up behind a wall it cannot get through.
export function wallSide(z: number, x = 0): number {
  const half = FORTRESS_TUNE.wallT / 2;
  if (z > FORTRESS_TUNE.seaWallZ - half) return 0;
  if (z > FORTRESS_TUNE.landWallZ - half) return Math.abs(x) < FORTRESS_TUNE.yardW / 2 ? 1 : 3;
  return 2;
}

// The inland-most z on a side that is still clear of its wall (m); the land side has no wall beyond it.
export function sideEdge(side: number): number {
  const half = FORTRESS_TUNE.wallT / 2;
  if (side === 0) return FORTRESS_TUNE.seaWallZ + half + 2;
  if (side === 1) return FORTRESS_TUNE.landWallZ + half + 2;
  return Number.NEGATIVE_INFINITY;
}
