// An enemy's time-taking action: the state it holds while it casts or charges, and how it lets go when the cast is
// interrupted. What the cast does when it lands is in enemy.ts, next to the rest of the enemy's action.
import { selfEvent } from './rows.ts';
import type { BattleEvent, Combatant } from './types.ts';

// The enemy's time-taking action starts: a heal, the brute's heavy hit, or the storm's area hit.
export function startCast(
  actor: Combatant,
  kind: 'cast' | 'charge',
  action: 'heal' | 'heavyAttack' | 'area',
  targetId: string | null,
  sec: number,
  events: BattleEvent[],
): void {
  actor.casting = true;
  actor.castKind = kind;
  actor.castAction = action;
  actor.castRemain = sec;
  actor.castTotal = sec;
  actor.castTargetId = targetId;
  events.push(selfEvent(actor.id, 'casting', null));
}

export function cancelCast(actor: Combatant): void {
  actor.casting = false;
  actor.castKind = null;
  actor.castAction = null;
  actor.castRemain = 0;
  actor.castTotal = 0;
  actor.castTargetId = null;
}
