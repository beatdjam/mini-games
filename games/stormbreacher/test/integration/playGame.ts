// A game past its opening cutscene. A new game plays the landing cutscene with the mech on the craft's deck, and the mech
// takes no input meanwhile, so the tests that move or shoot start from here. The first step (of no length) starts the
// script; the skip ends the cutscene. The mech is put back on the sand at its old start (0, 166), so a test that teleports
// it does not have to know where the deck is.
import { ISOLATION_TUNE } from '../../src/data/tune.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import type { MapDef, MissionDef } from '../../src/data/types.ts';
import { newGame, sendToScript, step, type GameModel } from '../../src/logic/game.ts';

export function newPlayGame(map: MapDef, mission: MissionDef = M1): GameModel {
  const game = newGame(map, mission);
  step(game, { moveX: 0, moveZ: 0, turn: 0, jump: false, jumpHeld: false, boost: false, fire: false, sub: false }, 0);
  sendToScript(game, { kind: 'skip' });
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = 166;
  // the mech has stepped off the craft: the script puts the beach's allies out now
  sendToScript(game, { kind: 'ashore' });
  game.events = [];
  return game;
}

// Takes the battle layer's infantry off the field for a test that reads other things alone: no soldier means no support
// fire (SB-2240), and with no bounds the line is not made up again when it is wiped out (SB-2210). A test that calls this
// is about the thing the infantry would otherwise shoot or delay.
export function clearInfantry(game: GameModel): void {
  game.battle.crowd.soldiers = [];
  game.battle.crowd.bounds = null;
}

// Stops the allies' fire (SB-2301) so a test that reads an enemy alone is not changed by a shot from the mechs. They stay
// where they are and move as before; only their wait to the next shot never ends.
export function holdAlliesFire(game: GameModel): void {
  for (const ally of game.allies) ally.fireT = Number.MAX_SAFE_INTEGER;
}

// Keeps the mech's isolation (SB-2315) from changing a test that stands the mech far from the infantry's line to read
// something else: the enemies' intervals and shares stay as they were and the isolated mortar never comes. It edits the
// shared values, so call it once at the top of the test file (each file has its own copy of the module).
export function muteIsolation(): void {
  const tune: { -readonly [K in keyof typeof ISOLATION_TUNE]: number } = ISOLATION_TUNE;
  tune.fireMul = 1;
  tune.warnShareMul = 1;
  tune.mortarEvery = Number.POSITIVE_INFINITY;
}
