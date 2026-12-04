// The mid boss's length (SB-2340): a bot alone with the warden in the yard circles it, shoots it, and side-steps a
// charge's crouch. Its armour is kept full, so the run measures how long the warden's health and stages hold out
// against plain shooting, and how much armour such a fight would take (printed, for the next tuning to read). It is the
// boss's balance check; the mission's flow is m1Run.test.ts's. The armour a fight may take is not asserted yet: the
// bot uses no cover and no allies, so its loss is far above a player's (742 of 200 on 2026-12-04).
import { expect, test } from 'vitest';
import { seed } from '../../src/logic/rng.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { FORTRESS_TUNE } from '../../src/data/fortress.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { MECH_TUNE } from '../../src/data/tune.ts';
import { newEnemy, type EnemyState } from '../../src/logic/enemies.ts';
import { step, type GameInput, type GameModel } from '../../src/logic/game.ts';
import { newPlayGame } from './playGame.ts';

const DT = 1 / 60;
const SEED = 7;
const LIMIT = 180; // the most seconds the fight may take before the test gives up (s)
const RING = 22; // how far from the warden the bot circles (m)
const DODGE = 1; // how hard the bot steps aside from a charge's line (the stick's share)
const MIN_SEC = 30; // the fight should not be over quicker than this (s): the warden is the half's big enemy
const MAX_SEC = 120; // nor take longer than this (s)

// The bot's input this frame: circle the warden at RING, aim and fire at it, and on a charge's crouch step off its line.
function decide(game: GameModel, warden: EnemyState): GameInput {
  const dx = game.mech.x - warden.x;
  const dz = game.mech.z - warden.z;
  const dist = Math.max(0.001, Math.hypot(dx, dz));
  const out = { x: dx / dist, z: dz / dist };
  // the way round it, a quarter turn from the line to it
  let wx = -out.z;
  let wz = out.x;
  // keep to the ring: out when too near, in when too far
  const pull = Math.max(-1, Math.min(1, (RING - dist) / 6));
  wx += out.x * pull;
  wz += out.z * pull;
  const state = warden.warden;
  let boost = false;
  if (state?.phase === 'charge') {
    // off the line the warden faces, whichever side the bot is already on
    const fx = -Math.sin(warden.yaw);
    const fz = -Math.cos(warden.yaw);
    const side = fx * dz - fz * dx >= 0 ? 1 : -1;
    wx = -fz * side * DODGE;
    wz = fx * side * DODGE;
    boost = true;
  }
  // the movement is read in the world's frame (frame 0): moveX is +x, moveZ is -z
  return {
    moveX: wx,
    moveZ: -wz,
    turn: 0,
    frame: 0,
    jump: false,
    jumpHeld: false,
    boost,
    fire: true,
    sub: false,
    aimAt: { x: warden.x, z: warden.z },
  };
}

function fight(): { seconds: number; taken: number; down: boolean; downed: boolean } {
  seed(SEED);
  const game = newPlayGame(M1B_HAND);
  // only the warden fights: no sectors (so no isolation and its aimed mortar), no trickle, no barrage
  game.sectors = null;
  game.trickle = null;
  game.allies = [];
  game.battle.crowd.soldiers = [];
  game.battle.crowd.bounds = null;
  game.barrages = [];
  game.mines = [];
  game.targets = game.targets.filter(target => target.kind !== 'gun');
  // the warden walks out of the land gate into the yard, with the mech in the yard's middle
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, FORTRESS_TUNE.landWallZ + 8)];
  const warden = game.enemies[0];
  warden.awake = true;
  game.mech.x = 0;
  game.mech.z = FORTRESS_TUNE.yardZ + 10;
  game.mech.y = 0;
  game.mech.grounded = true;
  let down = false;
  let taken = 0;
  for (let i = 0; i < LIMIT / DT && !game.downed; i++) {
    game.barrages = [];
    game.aimed = null;
    const before = game.armor;
    step(game, decide(game, warden), DT);
    // the armour is kept full so the fight runs to its end; what it took is added up
    taken += before - game.armor;
    game.armor = MECH_TUNE.armor;
    if (game.events.some(event => event.kind === 'wardenDown')) {
      down = true;
      break;
    }
  }
  return { seconds: game.time, taken, down, downed: game.downed };
}

test('a bot alone with the warden circles it and brings it down in a minute or two', () => {
  const result = fight();
  // printed so a change to the boss's values can be read against the last run
  console.info(
    `warden fight: ${result.seconds.toFixed(1)} s, armour taken ${result.taken.toFixed(0)}, hp ${ENEMIES.warden.hp}`,
  );
  expect(result.downed, 'the bot fell').toBe(false);
  expect(result.down, 'the warden still stands').toBe(true);
  expect(result.seconds).toBeGreaterThanOrEqual(MIN_SEC);
  expect(result.seconds).toBeLessThanOrEqual(MAX_SEC);
}, 60000);
