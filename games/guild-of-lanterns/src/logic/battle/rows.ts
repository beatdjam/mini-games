// Where the characters stand and whom an action can pick: the rows, the front-row push, the living counts, and the two
// one-target event shapes that name the actor itself or another character.
import { FRONT_SEATS, SEAT_TUNE, seatRow } from '../../data/roster.ts';
import type { EnemyTrait, Row, Seat } from '../../data/types.ts';
import type { BattleEvent, BattleEventAction, BattleRun, Combatant } from './types.ts';

// When a side's front row falls, every living character behind it steps forward. The front row never stays empty.
export function settleRows(run: BattleRun): void {
  pushFront(run.allies, run.events);
  pushFront(run.enemies, run.events);
}

function pushFront(actors: Combatant[], events: BattleEvent[]): void {
  if (hasLivingRow(actors, 'front')) return;
  for (const actor of actors) {
    if (!actor.alive || actor.row !== 'back') continue;
    actor.row = 'front';
    // An enemy has no seat, and an ally that stepped back by its own move still holds its front seat: both only change
    // rows.
    if (actor.seat === null || seatRow(actor.seat) === 'front') {
      events.push(selfEvent(actor.id, 'pushFront', null));
      continue;
    }
    const fromSeat = actor.seat;
    actor.seat = pushedSeat(fromSeat, actors);
    events.push({ ...selfEvent(actor.id, 'pushFront', null), fromSeat, toSeat: actor.seat });
  }
}

// The front seat a back seat is pushed into: the one in its own column, or the first open one when a living ally
// already holds that seat.
function pushedSeat(from: Seat, actors: readonly Combatant[]): Seat {
  const column = (from - SEAT_TUNE.frontSeats) as Seat;
  const held = new Set(actors.filter(actor => actor.alive).map(actor => actor.seat));
  if (!held.has(column)) return column;
  return FRONT_SEATS.find(seat => !held.has(seat)) ?? column;
}

// The nearest target is in the front row when one lives, else in the back row. An ally's current seat orders the
// targets within that row; an enemy has no seat, so its line keeps the order it was made in.
export function nearestTarget(targets: Combatant[]): Combatant | null {
  const row: Row = hasLivingRow(targets, 'front') ? 'front' : 'back';
  let nearest: Combatant | null = null;
  for (const target of targets) {
    if (!target.alive || target.row !== row) continue;
    if (nearest === null) {
      nearest = target;
      continue;
    }
    if (target.seat !== null && nearest.seat !== null && target.seat < nearest.seat) nearest = target;
  }
  return nearest;
}

// The living enemy with the lowest HP, leaving out the one named; an equal HP goes to the front row, then to the
// earlier one in the line-up.
export function lowestHpEnemy(enemies: Combatant[], except: Combatant | null = null): Combatant | null {
  let lowest: Combatant | null = null;
  for (const enemy of enemies) {
    if (!enemy.alive || enemy === except) continue;
    if (!lowest) {
      lowest = enemy;
      continue;
    }
    if (enemy.hp < lowest.hp || (enemy.hp === lowest.hp && enemy.row === 'front' && lowest.row !== 'front')) {
      lowest = enemy;
    }
  }
  return lowest;
}

export function lowestHpRatioOther(actor: Combatant, allies: Combatant[]): Combatant | null {
  let lowest: Combatant | null = null;
  for (const ally of allies) {
    if (!ally.alive || ally === actor) continue;
    if (!lowest || ally.hp / ally.maxHp < lowest.hp / lowest.maxHp) lowest = ally;
  }
  return lowest;
}

export function hasOtherLivingFront(actor: Combatant, allies: Combatant[]): boolean {
  for (const ally of allies) {
    if (ally !== actor && ally.alive && ally.row === 'front') return true;
  }
  return false;
}

export function hasTrait(actor: Combatant, trait: EnemyTrait): boolean {
  return actor.traits.includes(trait);
}

export function hasLivingRow(actors: Combatant[], row: Row): boolean {
  for (const actor of actors) if (actor.alive && actor.row === row) return true;
  return false;
}

export function anyAlive(actors: Combatant[]): boolean {
  for (const actor of actors) if (actor.alive) return true;
  return false;
}

export function countAlive(actors: Combatant[]): number {
  let count = 0;
  for (const actor of actors) if (actor.alive) count++;
  return count;
}

export function hpRatio(actors: Combatant[]): number {
  let hp = 0;
  let max = 0;
  for (const actor of actors) {
    hp += actor.hp;
    max += actor.maxHp;
  }
  return max === 0 ? 0 : hp / max;
}

// A guard or a row change: the character itself is the target of the event.
export function selfEvent(actorId: string, action: BattleEventAction, rule: number | null): BattleEvent {
  return { actorId, action, rule, targets: [{ id: actorId, damage: 0, heal: 0, effect: 'normal', crit: false }] };
}

// A debuff whose target is someone else: the trip names the enemy it slowed.
export function targetEvent(
  actorId: string,
  targetId: string,
  action: BattleEventAction,
  rule: number | null,
): BattleEvent {
  return { actorId, action, rule, targets: [{ id: targetId, damage: 0, heal: 0, effect: 'normal', crit: false }] };
}
