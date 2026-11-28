// The allied mech of the mission script (SB-170): it runs along a way the mission names, with no hit box (the mech and the
// shots pass through it), fires at the enemy, and falls when the enemy's fire brings its health down (SB-2302, 2303). Pure
// functions over one ally's state, so a node test can run them and a checkpoint can copy them; no three and no DOM. +z is
// the sea.
import { distXZ } from '@engine/core/index.ts';
import { ALLY_HP_TUNE, ALLY_TUNE, allyKitOf } from '../data/allies.ts';
import type { GroundSpot } from '../data/types.ts';

export interface AllyState {
  id: string;
  x: number; // the feet (m)
  z: number;
  y: number; // the height of the feet (m); the game reads the ground under it
  yaw: number; // the way it faces (rad); 0 faces -z, as the mech does
  way: GroundSpot[]; // the points it passes in order, copied from the mission so the state stands alone
  next: number; // the place in `way` of the point it runs to now; at way.length it has reached the end
  hurtCalled: boolean; // true once it has called on the radio that it is hit (SB-2303)
  down: boolean; // true once it has fallen; it does not move again
  hp: number; // the health left (SB-2302); at 0 it has fallen
  fireT: number; // the seconds until its next shot (SB-2301; kept in the suspend with the allies)
}

// An ally standing at the first point of its way, facing the second.
export function newAlly(id: string, way: readonly GroundSpot[]): AllyState {
  if (way.length === 0) throw new Error(`the way of ally "${id}" has no point`);
  const ally: AllyState = {
    id,
    x: way[0].x,
    z: way[0].z,
    y: 0,
    yaw: 0,
    way: way.map(p => ({ ...p })),
    next: 1,
    hurtCalled: false,
    down: false,
    hp: ALLY_HP_TUNE[allyKitOf(id)],
    fireT: 0,
  };
  if (way.length > 1) ally.yaw = faceTo(way[0], way[1]);
  return ally;
}

// Sends an ally already out along the next way: the first point is where it stands, so it runs on from there. A fallen
// ally keeps its last way and place.
export function moveAlly(ally: AllyState, way: readonly GroundSpot[]): void {
  if (ally.down) return;
  if (way.length === 0) throw new Error(`the way of ally "${ally.id}" has no point`);
  ally.way = way.map(p => ({ ...p }));
  ally.next = 1;
  if (way.length > 1) ally.yaw = faceTo(ally, way[1]);
}

function faceTo(from: GroundSpot, to: GroundSpot): number {
  // `|| 0` turns the -0 a straight -z step gives into 0, so a checkpoint and a suspend keep the same number
  return Math.atan2(-(to.x - from.x), -(to.z - from.z)) || 0;
}

// How many times ALLY_TUNE.speed the ally runs this frame (SB-2044). It keeps its pace with no leader, level with the
// leader or ahead of it (+z is the sea, so behind is a larger z), and within catchGap. Past that it speeds up evenly to
// catchMul over catchRamp.
export function catchUp(ally: AllyState, leader?: GroundSpot): number {
  if (leader === undefined || ally.z <= leader.z) return 1;
  const over = distXZ(ally, leader) - ALLY_TUNE.catchGap;
  if (over <= 0) return 1;
  const share = ALLY_TUNE.catchRamp > 0 ? Math.min(1, over / ALLY_TUNE.catchRamp) : 1;
  return 1 + (Math.max(1, ALLY_TUNE.catchMul) - 1) * share;
}

// What an ally owes on the radio for its health (SB-2303), or null: 'down' once it has fallen, and 'hurt' the first time
// its health falls below `callAt` of its full health. A fall owes only 'down', never both. `hurtCalled` is marked when it
// gives 'hurt', so the line comes once.
export function healthCall(ally: AllyState, fullHp: number, callAt = ALLY_TUNE.callAt): 'hurt' | 'down' | null {
  if (ally.down) return 'down';
  if (ally.hurtCalled || ally.hp >= fullHp * callAt) return null;
  ally.hurtCalled = true;
  return 'hurt';
}

// Runs the ally on by `dt` along its way at ALLY_TUNE.speed (more while it catches up, `leader` being the player's mech).
// A fallen ally, or one at the end of its way, stays.
export function stepAlly(ally: AllyState, dt: number, leader?: GroundSpot): void {
  if (ally.down) return;
  let left = ALLY_TUNE.speed * catchUp(ally, leader) * Math.max(0, dt);
  while (left > 0 && ally.next < ally.way.length) {
    const to = ally.way[ally.next];
    const dist = distXZ(ally, to);
    ally.yaw = faceTo(ally, to);
    if (dist <= left) {
      ally.x = to.x;
      ally.z = to.z;
      left -= dist;
      ally.next++;
    } else {
      ally.x += ((to.x - ally.x) / dist) * left;
      ally.z += ((to.z - ally.z) / dist) * left;
      left = 0;
    }
  }
}
