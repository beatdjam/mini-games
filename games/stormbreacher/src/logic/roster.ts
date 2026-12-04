// The squad line on the result screen (SB-2324): the infantry still standing and the ones lost, and the allies still up
// and the ones that fell. Pure: no three and no DOM. The play log is read for the losses it already counts, so the screen
// and the copied log agree.
import { allyKitOf, type AllyKit } from '../data/allies.ts';
import type { GameModel } from './game.ts';

export interface RosterAllyLoss {
  kit: AllyKit;
  at: number; // the game time it fell (s)
}

export interface ResultRoster {
  // The infantry row; null where the sectors do not run (the arena), which counts no infantry.
  infantry: { alive: number; lost: number; reserve: number } | null;
  allies: { alive: number; total: number; lost: RosterAllyLoss[] };
}

// The parts of the game the squad's counts come from.
export interface RosterGame {
  sectors: GameModel['sectors'];
  battle: { crowd: { soldiers: readonly { alive: boolean }[] } };
  reserve: number;
  allies: readonly { id: string; down: boolean }[];
  playLog: {
    infantry: number;
    allies: readonly { id: string; at: number }[];
  };
}

export function resultRoster(game: RosterGame): ResultRoster {
  const infantry =
    game.sectors === null
      ? null
      : {
          // A soldier that fell to a shell keeps its health while it lies there, so `alive` is the count of the standing.
          alive: game.battle.crowd.soldiers.filter(soldier => soldier.alive).length,
          lost: game.playLog.infantry,
          // the game's own count (the log follows it, retries included)
          reserve: game.reserve,
        };
  // The log keeps every fall, a retry's too, so only the allies down in this run are listed, each at its last fall.
  const lost: RosterAllyLoss[] = [];
  for (const ally of game.allies) {
    if (!ally.down) continue;
    let at: number | null = null;
    for (const fall of game.playLog.allies) if (fall.id === ally.id) at = fall.at;
    if (at !== null) lost.push({ kit: allyKitOf(ally.id), at });
  }
  lost.sort((a, b) => a.at - b.at);
  return {
    infantry,
    allies: {
      alive: game.allies.filter(ally => !ally.down).length,
      total: game.allies.length,
      lost,
    },
  };
}
