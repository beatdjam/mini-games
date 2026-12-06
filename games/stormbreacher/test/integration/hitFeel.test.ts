// The heavy blows stop the world (SB-2400): a fist that lands, and a heavy falling, set game.slow to the short, strong
// stop; a grunt falling in a crowd does not, so the 300-450 kills of a sortie do not stutter.
import { expect, test } from 'vitest';
import type { EnemyKind } from '../../src/data/enemies.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { MELEE_TUNE } from '../../src/data/melee.ts';
import { HIT_FEEL_TUNE } from '../../src/data/tune.ts';
import type { MapDef } from '../../src/data/types.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { step, type GameInput, type GameModel } from '../../src/logic/game.ts';
import { seed } from '../../src/logic/rng.ts';
import { clearInfantry, holdAlliesFire, newPlayGame } from './playGame.ts';

const DT = 1 / 60;

const idle: GameInput = {
  moveX: 0,
  moveZ: 0,
  turn: 0,
  jump: false,
  jumpHeld: false,
  boost: false,
  fire: false,
  sub: false,
};

// An empty field with one enemy in front of the mech, alone: no trickle, no aimed mortar, no infantry or ally fire.
function arena(kind: EnemyKind, z: number): GameModel {
  const map: MapDef = { ...M1B_HAND, props: [], targets: [], spawns: {} };
  const game = newPlayGame(map);
  game.trickle = null;
  game.aimed = null;
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = 0;
  game.mech.yaw = 0;
  game.enemies = [newEnemy('target', 'test', kind, 0, z)];
  clearInfantry(game);
  holdAlliesFire(game);
  return game;
}

// Steps until `done` says the frame is the one to read, and gives the slowdown it had after that frame.
function stopAt(game: GameModel, done: () => boolean, input: GameInput): { left: number; scale: number } | null {
  for (let i = 0; i < 300; i++) {
    step(game, input, DT);
    if (!done()) continue;
    return game.slow === null ? null : { ...game.slow };
  }
  throw new Error('the frame to read never came');
}

test('a blow that lands stops the world, and so does a heavy falling, but not a grunt falling', () => {
  seed(1);
  const stormScale = HIT_FEEL_TUNE.stopScale;

  // the fist lands on a heavy that survives it, so the stop is the blow's own
  const melee = arena('heavy', -3);
  const blow = stopAt(melee, () => melee.events.some(event => event.kind === 'melee' && event.hit), {
    ...idle,
    melee: true,
  });
  expect(blow).toEqual({ left: MELEE_TUNE.hitStop, scale: stormScale });
  expect(melee.enemies[0].hp).toBeGreaterThan(0);

  // a heavy's fall stops the world for the heavy's own time
  const heavy = arena('heavy', -40);
  heavy.enemies[0].hp = 1;
  const heavyStop = stopAt(heavy, () => heavy.events.some(event => event.kind === 'enemyDown'), {
    ...idle,
    fire: true,
  });
  expect(heavyStop).toEqual({ left: HIT_FEEL_TUNE.heavyStop, scale: stormScale });

  // a grunt falls to the same shots without a stop: the crowd's kills must not stutter the sortie
  const grunt = arena('grunt', -40);
  grunt.enemies[0].hp = 1;
  const gruntStop = stopAt(grunt, () => grunt.events.some(event => event.kind === 'enemyDown'), {
    ...idle,
    fire: true,
  });
  expect(gruntStop).toBeNull();
});
