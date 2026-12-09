// Whether an attack reaches its target: the rows set the distance and the attack carries a reach. A melee attack
// cannot touch a flying enemy while it is up, as before.
import { ROW_REACH } from '../data/tune.ts';
import type { AttackKind, Row } from '../data/types.ts';

// What a reach check reads. The battle's character and a gambit view both have these fields.
export interface ReachActor {
  row: Row;
  reach: number; // the distance a normal attack reaches
  attack: AttackKind;
  airborne: boolean;
}

export function rowDistance(from: Row, to: Row): number {
  if (from === 'front') return to === 'front' ? ROW_REACH.frontFront : ROW_REACH.frontBack;
  return to === 'front' ? ROW_REACH.backFront : ROW_REACH.backBack;
}

export function reachHolds(attacker: ReachActor, target: ReachActor): boolean {
  if (attacker.attack === 'melee' && target.airborne) return false;
  return rowDistance(attacker.row, target.row) <= attacker.reach;
}
