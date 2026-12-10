// Whether an attack reaches its target: the rows set the distance and the attack carries a reach. A melee attack
// cannot touch a flying enemy while it is up, as before.
import { ACTION_TARGET, type ActionKind } from '../data/gambits.ts';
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

// The actions that reach past the rows but still miss a flying enemy for a melee.
const PAST_ROW_ACTIONS: readonly ActionKind[] = ['assault', 'aimedShot'];
// The actions that pick any enemy, even one in the air.
const ANY_ENEMY_ACTIONS: readonly ActionKind[] = ['trip', 'interruptShot', 'aoe'];

// Whether an action reaches an enemy, using the same rules as the battle's own check. An action aimed at an ally or
// the character itself does not reach an enemy.
export function actionReaches(actor: ReachActor, target: ReachActor, action: ActionKind): boolean {
  if (ACTION_TARGET[action] !== 'enemy') return false;
  if (ANY_ENEMY_ACTIONS.includes(action)) return true;
  if (PAST_ROW_ACTIONS.includes(action)) return !(actor.attack === 'melee' && target.airborne);
  return reachHolds(actor, target);
}

// What the build screen shows beside an enemy: in reach, short of the rows, or up in the air.
export type ReachMark = 'reach' | 'out' | 'air';

export function reachMark(actor: ReachActor, target: ReachActor, action: ActionKind): ReachMark {
  if (actionReaches(actor, target, action)) return 'reach';
  if (actor.attack === 'melee' && target.airborne) return 'air';
  return 'out';
}
