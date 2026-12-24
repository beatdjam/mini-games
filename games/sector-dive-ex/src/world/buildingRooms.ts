import { level } from './levelState.ts';
import { bossAreaOn } from '../core/bossArea.ts';
import { stageInfo } from '../core/stages.ts';
import { run } from '../actors/player.ts';
import { building } from './building.ts';

// The rooms of the building the run is in: which are cleared, and which one still has its lockdown to come

// is this a boss room of the boss area (its lowest floor, with the boss hall on it)
export const inBossRoom = (): boolean =>
  !!level.hall && bossAreaOn() && stageInfo(run.stage).area && run.area?.at === 'room';
// is this room of the floor being played the building's lockdown room, with the lockdown still to come
export function isLockdownRoom(room: number): boolean {
  if (inBossRoom()) return false; // no enemy is put on the floor, so no wave should come either
  const ld = building?.lockdown;
  return !!ld && !!run.bld && !run.bld.ld && level.floor === ld.floor && room === ld.room;
}
export function markCleared(room: number) {
  markClearedOn(level.floor, room);
}
// a room of a floor of the building has no enemy left (the floor being played, or another one whose last enemy
// followed the player here)
export function markClearedOn(floor: number, room: number) {
  const done = run.bld?.cleared[floor];
  if (done && !done.includes(room)) done.push(room);
}
// is this the building's lockdown room, with its lockdown still to come
export function lockdownAhead(floor: number, room: number): boolean {
  if (inBossRoom()) return false;
  const ld = building?.lockdown;
  return !!ld && !!run.bld && !run.bld.ld && ld.floor === floor && ld.room === room;
}

// the rooms of the building whose enemies have not all been killed (the start room and the boss room have none)
export function roomsLeft(): number {
  const b = building!,
    done = run.bld!.cleared;
  return b.plans.reduce(
    (sum, p, floor) =>
      sum +
      p.gen.rooms.filter((_, idx) => idx !== p.gen.startIdx && idx !== p.hall?.room && !done[floor]!.includes(idx))
        .length,
    0,
  );
}
