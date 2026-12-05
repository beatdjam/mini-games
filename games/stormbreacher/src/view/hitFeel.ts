// The enemies the mech itself hit and brought down this frame, for the view's hit flash, kill mark and tick sounds. The
// sources are the same ones the play log records (the main gun, the sub gun and the fist), so a kill by an ally, the
// infantry, a blast or the script leaves none of them.
import type { GameEvent } from '../logic/game.ts';

export interface PlayerHits {
  hits: Set<string>; // the enemies the mech's shot or fist touched
  kills: Set<string>; // the enemies of those the mech brought down this frame
}

export function playerHits(events: readonly GameEvent[]): PlayerHits {
  const hits = new Set<string>();
  for (const event of events) {
    if (event.kind === 'hit' && event.enemy !== null && event.weapon !== null) hits.add(event.enemy);
    else if (event.kind === 'melee' && event.hit && event.enemy !== null) hits.add(event.enemy);
  }
  const kills = new Set<string>();
  for (const event of events) {
    if (event.kind === 'enemyDown' && hits.has(event.id)) kills.add(event.id);
  }
  return { hits, kills };
}
