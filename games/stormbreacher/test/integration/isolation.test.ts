// Isolation bites (SB-2315): an enemy's fire leans toward a mech past the front's warning line, and once the mech is
// isolated every shot comes at it, faster, with the aimed mortar on its feet. A sortie without sectors has no line, so
// nothing changes there.
import { expect, test } from 'vitest';
import { AIMED_MORTAR } from '../../src/data/hazards.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import { RADIO_WEIGHT } from '../../src/data/script.ts';
import { M1_SECTORS } from '../../src/data/sectors.ts';
import { INFANTRY_TUNE, ISOLATION_TUNE, MECH_TUNE } from '../../src/data/tune.ts';
import type { MapDef } from '../../src/data/types.ts';
import type { AllyState } from '../../src/logic/allies.ts';
import type { Soldier } from '../../src/logic/crowd.ts';
import { newEnemy, type EnemyState } from '../../src/logic/enemies.ts';
import { newGame, sendToScript, step, type GameEvent, type GameInput, type GameModel } from '../../src/logic/game.ts';
import { newAimed } from '../../src/logic/hazards.ts';
import { seed } from '../../src/logic/rng.ts';
import { clearInfantry, newPlayGame } from './playGame.ts';

const DT = 1 / 60;
const HOLD_Z = M1_SECTORS[0].holdZ; // the beach's line, where the infantry waits at the start
const IDLE: GameInput = {
  moveX: 0,
  moveZ: 0,
  turn: 0,
  jump: false,
  jumpHeld: false,
  boost: false,
  fire: false,
  sub: false,
};

// The beach and the field with nothing on them: the test puts out its own enemy, soldier and ally, so the sector's
// hold line and the shots are the only things that move. The map has no blast points, so `sectorHold` is not pulled back
// to a defence line and no milestone's fall back is set off.
const FIELD: MapDef = { ...M1B_HAND, props: [], targets: [], mines: [], spawns: {}, blasts: [] };

// A sortie on the beach's line. The beach is the advancing sector, so the line waits at its holdZ; a dormant enemy in
// the beach keeps it from clearing.
function setup(): GameModel {
  seed(7);
  const game = newPlayGame(FIELD);
  if (game.sectors === null) throw new Error('the test sortie has no sectors');
  game.sectors.phase[0] = 'advancing';
  game.trickle = null;
  game.allies = [];
  game.enemies = [newEnemy('keeper', 'test', 'grunt', 60, 150, 0, true)];
  game.radio = null;
  game.radioQueue = [];
  clearInfantry(game);
  return game;
}

// The mech at (0, z) with one enemy `gap` metres inland of it. The enemy is awake and cannot be worn down during a test.
function stand(game: GameModel, mechZ: number, gap: number, kind: EnemyState['kind'] = 'grunt'): EnemyState {
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = mechZ;
  game.mech.grounded = true;
  const foe = newEnemy('foe', 'test', kind, 0, mechZ - gap);
  foe.hp = 100000;
  foe.awake = true;
  game.enemies.push(foe);
  return foe;
}

// One frame with everything but the enemy and the mech taken off the field: no barrage, no support fire, no battle
// shells, no downed mech. `keepAimed` leaves the aimed mortar as the test set it.
function quietStep(game: GameModel, keepAimed = false): void {
  if (game.script.cutscene !== null) sendToScript(game, { kind: 'skip' });
  game.barrages = [];
  if (!keepAimed) game.aimed = null;
  game.battery.on = false;
  game.supportT = Number.MAX_SAFE_INTEGER;
  game.battle.shellT = Number.MAX_SAFE_INTEGER;
  game.armor = MECH_TUNE.armor;
  step(game, IDLE, DT);
}

// A sortie with the beach still to be cleared and one awake enemy in it, for the sweep's hold line (SB-2319). The
// infantry's own walk is not what the test reads, so it is taken off the field.
function sweepSetup(mechZ: number, enemyZ: number): GameModel {
  seed(7);
  const game = newPlayGame(FIELD);
  if (game.sectors === null) throw new Error('the test sortie has no sectors');
  game.sectors.phase[0] = 'idle';
  game.trickle = null;
  game.allies = [];
  game.radio = null;
  game.radioQueue = [];
  clearInfantry(game);
  const foe = newEnemy('sweeper', 'test', 'grunt', 0, enemyZ);
  foe.hp = 100000;
  foe.awake = true;
  game.enemies = [foe];
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = mechZ;
  game.mech.grounded = true;
  return game;
}

// Runs `seconds` of frames, giving back every event in order.
function run(game: GameModel, seconds: number, keepAimed = false, each?: (frame: number) => void): GameEvent[] {
  const events: GameEvent[] = [];
  const frames = Math.ceil(seconds / DT);
  for (let i = 0; i < frames; i++) {
    quietStep(game, keepAimed);
    each?.(i);
    events.push(...game.events);
  }
  return events;
}

// The game times at which `foe` fired: its wait jumps back to the kind's interval when a shot goes off.
function shotTimes(game: GameModel, foe: EnemyState, seconds: number, keepAimed = false): number[] {
  const times: number[] = [];
  let last = foe.wait;
  const frames = Math.ceil(seconds / DT);
  for (let i = 0; i < frames; i++) {
    quietStep(game, keepAimed);
    if (foe.wait > last + 1e-6) times.push(game.time);
    last = foe.wait;
  }
  return times;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const radioLines = (game: GameModel): string[] =>
  [game.radio?.line, ...game.radioQueue.map(entry => entry.line)].filter((line): line is string => line !== undefined);

test('isolated, the enemy fires sooner and keeps every shot on the mech', () => {
  const near = setup();
  const nearFoe = stand(near, HOLD_Z - 10, 20, 'heavy');
  const nearShots = shotTimes(near, nearFoe, 25);
  const isolated = setup();
  const isolatedFoe = stand(isolated, HOLD_Z - 60, 20, 'heavy');
  const isolatedShots = shotTimes(isolated, isolatedFoe, 25);

  expect(near.isolation).toBe('near');
  expect(isolated.isolation).toBe('isolated');
  // the interval is the kind's, and ISOLATION_TUNE.fireMul of it when isolated
  expect(median(nearShots.slice(1).map((time, i) => time - nearShots[i]))).toBeCloseTo(ENEMIES.heavy.fireInterval, 1);
  expect(median(isolatedShots.slice(1).map((time, i) => time - isolatedShots[i]))).toBeCloseTo(
    ENEMIES.heavy.fireInterval * ISOLATION_TUNE.fireMul,
    1,
  );
  expect(isolatedShots.length).toBeGreaterThan(nearShots.length);
});

// One soldier posted beside the enemy and one ally beside it: with shots spread as before, some of them go at these.
function withInfantryAndAlly(game: GameModel, mechZ: number): void {
  const place = { x: 3, z: mechZ - 18 };
  const soldier: Soldier = {
    x: place.x,
    z: place.z,
    yaw: 0,
    alive: true,
    deadT: 0,
    phase: 0,
    squad: 0,
    fallAt: null,
    waited: true,
    post: place,
    hp: INFANTRY_TUNE.hp,
    targetedT: 0,
    assaulting: false,
    assaultDone: false,
    back: null,
  };
  game.battle.crowd.soldiers = [soldier];
  const ally: AllyState = {
    id: 'buddy',
    x: -3,
    z: mechZ - 18,
    y: 0,
    yaw: 0,
    way: [{ x: -3, z: mechZ - 18 }],
    next: 1,
    following: false,
    hurtCalled: false,
    down: false,
    hp: 1000,
    fireT: Number.MAX_SAFE_INTEGER,
  };
  game.allies = [ally];
}

const distributed = (events: readonly GameEvent[]): boolean =>
  events.some(
    event => event.kind === 'infantryTargeted' || event.kind === 'infantryHit' || event.kind === 'allyTargeted',
  );

test('near, the shots still go at the infantry and the allies; isolated, none do', () => {
  const near = setup();
  withInfantryAndAlly(near, HOLD_Z - 10);
  stand(near, HOLD_Z - 10, 20, 'grunt');
  const nearEvents = run(near, 40);
  expect(near.isolation).toBe('near');
  expect(distributed(nearEvents)).toBe(true);

  const isolated = setup();
  withInfantryAndAlly(isolated, HOLD_Z - 60);
  stand(isolated, HOLD_Z - 60, 20, 'grunt');
  const isolatedEvents = run(isolated, 40);
  expect(isolated.isolation).toBe('isolated');
  expect(distributed(isolatedEvents)).toBe(false);
  // the shots that stayed with the mech did reach it
  expect(isolatedEvents.some(event => event.kind === 'damaged')).toBe(true);
});

test('isolated, the aimed mortar warns at the mech’s feet even while it keeps moving', () => {
  const game = setup();
  stand(game, HOLD_Z - 60, 200, 'grunt'); // an enemy far off that never fires or walks into the test
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = HOLD_Z - 60;
  game.aimed = newAimed(game.mech);
  // stepping across the still radius every frame keeps the ordinary stay at the anchor from ever filling
  const events = run(game, 5, true, frame => {
    game.mech.x = frame % 2 === 0 ? -2 : 2;
  });
  const warns = events.filter(event => event.kind === 'shellWarn');
  expect(game.isolation).toBe('isolated');
  expect(warns.length).toBeGreaterThanOrEqual(1);
  expect(game.aimed?.still ?? 0).toBeLessThan(AIMED_MORTAR.stillSec);
});

// SB-2319: the infantry's line follows the mech into the sector it is clearing, so the mech going in to clear it is not
// isolated; only going on past the enemies the sector still has is.
test('going in to clear a sector is not isolated, but charging past its enemy is', () => {
  const beach = M1_SECTORS[0];
  const middle = (beach.seaZ + beach.landZ) / 2;
  // the enemy is 10 m ahead of the mech, inside the beach, and the line comes to the mech's seaward side
  const clearing = sweepSetup(middle, middle - 10);
  quietStep(clearing);
  expect(clearing.isolation).toBe('near');

  // the mech has gone on well past the enemy, which still stands in the beach: the line stays at the enemy's gap
  const past = sweepSetup(beach.landZ - 29, beach.landZ + 11);
  quietStep(past);
  expect(past.isolation).toBe('isolated');
});

test('the isolated call goes out once, and again after the mech comes back near', () => {
  const game = setup();
  game.mech.x = 0;
  game.mech.z = HOLD_Z - 60;
  run(game, DT);
  expect(game.isolation).toBe('isolated');
  expect(radioLines(game)).toContain('m1.isolated');
  // the band is cleared; staying isolated says nothing more
  game.radio = null;
  game.radioQueue = [];
  run(game, 2);
  expect(radioLines(game)).not.toContain('m1.isolated');
  // back near the line re-arms the call, and going out again says it again
  game.mech.z = HOLD_Z - 10;
  run(game, DT);
  expect(game.isolation).toBe('near');
  expect(radioLines(game)).not.toContain('m1.isolated');
  game.mech.z = HOLD_Z - 60;
  run(game, DT);
  expect(game.isolation).toBe('isolated');
  expect(radioLines(game)).toContain('m1.isolated');
});

test('the isolated call is a high line, so it is never dropped for age', () => {
  expect(RADIO_WEIGHT['m1.isolated']).toBe('high');
});

test('a sortie without sectors has no isolation and no isolated mortar', () => {
  seed(7);
  const game = newGame(FIELD, M1, { sectors: false });
  step(game, IDLE, 0);
  sendToScript(game, { kind: 'skip' });
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -100;
  game.mech.grounded = true;
  game.allies = [];
  clearInfantry(game);
  game.radio = null;
  game.radioQueue = [];
  game.enemies = [newEnemy('keeper', 'test', 'grunt', 60, 150, 0, true)];
  const foe = stand(game, -100, 20, 'heavy');
  game.aimed = newAimed(game.mech);
  const shots = shotTimes(game, foe, 12, true);
  expect(game.isolation).toBe('near');
  expect(game.isolatedCalled).toBe(false);
  expect(game.isolatedMortarT).toBe(ISOLATION_TUNE.mortarEvery);
  expect(radioLines(game)).not.toContain('m1.isolated');
  // no shell comes from the isolated mortar: the ordinary stay at the anchor is what warns
  expect(shots.length).toBeGreaterThanOrEqual(2);
  // the enemy keeps its ordinary interval
  expect(median(shots.slice(1).map((time, i) => time - shots[i]))).toBeCloseTo(ENEMIES.heavy.fireInterval, 1);
});
