// Which side of the fortress's walls a point is on (SB-2331): an enemy on the ground comes out only on the mech's side,
// so a crowd does not pile up behind a wall it cannot get through. Pure: no three and no DOM.
import { FORTRESS_TUNE } from '../data/fortress.ts';
import { SPAWN_AHEAD_TUNE } from '../data/trickle.ts';

// 0 the sea side of the sea wall, 1 inside the fortress, 2 the land side of the land wall, 3 beside the fortress (+z is
// the sea). A z inside a wall's thickness counts as the side the wall is entered from. Without an x (the mech's side), a
// z between the walls is inside: the mech goes in by the gate.
export function wallSide(z: number, x = 0): number {
  const half = FORTRESS_TUNE.wallT / 2;
  if (z > FORTRESS_TUNE.seaWallZ - half) return 0;
  if (z > FORTRESS_TUNE.landWallZ - half) return Math.abs(x) < FORTRESS_TUNE.yardW / 2 ? 1 : 3;
  return 2;
}

// How far from the middle an x may be inside the yard, off its side walls (m).
export function yardHalfX(): number {
  return FORTRESS_TUNE.yardW / 2 - SPAWN_AHEAD_TUNE.wallClear;
}

// The landward-most z on a side that is still off its wall (m). The land side has no wall past it.
export function sideEdge(side: number): number {
  const off = FORTRESS_TUNE.wallT / 2 + SPAWN_AHEAD_TUNE.wallClear;
  if (side === 0) return FORTRESS_TUNE.seaWallZ + off;
  if (side === 1) return FORTRESS_TUNE.landWallZ + off;
  return Number.NEGATIVE_INFINITY;
}
