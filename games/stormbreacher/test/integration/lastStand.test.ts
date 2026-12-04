// Field 1's last stand (SB-2361): securing the sector replaces its ordinary counterattack with waves that press the hold
// line from the front and both flanks. Once the hold is weathered, the relief comes from the reserve, the infantry and
// the allies run faster, field 1 becomes stable and the front moves on to field 2.
import { describe, expect, test } from 'vitest';
import { ALLY_TUNE } from '../../src/data/allies.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { HOLD_TUNE, HOLD_WAVE, M1_SECTORS } from '../../src/data/sectors.ts';
import { SPAWN_AHEAD_TUNE, TRICKLE_WAVE } from '../../src/data/trickle.ts';
import { wallSide } from '../../src/logic/fortressSide.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { hudModel } from '../../src/logic/hud.ts';
import { step, type GameInput, type GameModel } from '../../src/logic/game.ts';
import { seed } from '../../src/logic/rng.ts';
import { restoreSuspend, suspendOf } from '../../src/logic/suspend.ts';
import { holdAlliesFire, newPlayGame } from './playGame.ts';

const DT = 1 / 60;
const FIELD1 = M1_SECTORS.find(sector => sector.id === 'field1')!;
const FIELD1_INDEX = M1_SECTORS.indexOf(FIELD1);
const FIELD2_INDEX = M1_SECTORS.findIndex(sector => sector.id === 'field2');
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

// A sortie on the beach with no enemy of its own and no ally fire or extra waves, so a test reads only what it puts out.
function ready(): GameModel {
  seed(7);
  const game = newPlayGame(M1B_HAND);
  game.armor = Number.MAX_SAFE_INTEGER;
  game.enemies = [];
  holdAlliesFire(game);
  game.battleTune = { ...game.battleTune, allyWaves: 0, allyDeathRate: 0 };
  return game;
}

// Puts enough walking soldiers at field 1's hold line for it to be secured.
function atField1Line(game: GameModel): void {
  const base = game.battle.crowd.soldiers[0];
  if (base === undefined) throw new Error('the sortie has no soldier to stand on the line');
  const count = FIELD1.need + 2;
  game.battle.crowd.soldiers = Array.from({ length: count }, (_, i) => ({
    ...base,
    x: (i - (count - 1) / 2) * 2,
    z: FIELD1.holdZ + 1,
    alive: true,
    post: null,
    deadT: 0,
    targetedT: 0,
  }));
}

// Field 1's securing: the next step gives the event that begins the last stand.
function beginHold(game: GameModel): void {
  game.mech.x = 0;
  game.mech.z = FIELD1.holdZ;
  for (let i = 0; i < FIELD1_INDEX; i++) game.sectors!.phase[i] = 'stable';
  game.sectors!.phase[FIELD1_INDEX] = 'advancing';
  atField1Line(game);
  game.enemies = [];
  step(game, idle, DT);
  // the securing's short slowdown would halve the battle layer's clock; the tests read the hold's own seconds
  game.slow = null;
}

function run(game: GameModel, frames: number): void {
  for (let i = 0; i < frames; i++) step(game, idle, DT);
}

function countWave(game: GameModel, wave: string): number {
  return game.enemies.filter(enemy => enemy.wave === wave).length;
}

function radioLines(game: GameModel): string[] {
  return [...(game.radio === null ? [] : [game.radio.line]), ...game.radioQueue.map(entry => entry.line)];
}

describe('field 1’s last stand', () => {
  test('the securing begins it, and its waves come from the front and both flanks, never at the mech’s back', () => {
    const game = ready();
    beginHold(game);

    expect(game.lastStand?.started).toBe(true);
    expect(game.lastStand?.left).toBeCloseTo(HOLD_TUNE.holdSec, 6);
    expect(game.sectors?.phase[FIELD1_INDEX]).toBe('counter');
    expect(game.sectors?.counterLeft[FIELD1_INDEX]).toBe(0);

    // three waves, one every `every` seconds
    run(game, Math.ceil(HOLD_TUNE.every / DT) * 3 + 6);
    const wave = game.enemies.filter(enemy => enemy.wave === HOLD_WAVE);
    expect(wave.length).toBeGreaterThanOrEqual(3);

    const { minX, maxX } = game.map.bounds;
    const sideZone = HOLD_TUNE.sideInset + HOLD_TUNE.sideWidth;
    for (const enemy of wave) {
      // ahead of the mech, on its side of the fortress walls
      expect(enemy.z, enemy.id).toBeLessThanOrEqual(game.mech.z - SPAWN_AHEAD_TUNE.minAhead + 1e-6);
      expect(wallSide(enemy.z, enemy.x), enemy.id).toBe(wallSide(game.mech.z));
    }
    expect(
      wave.some(enemy => Math.abs(enemy.x) <= HOLD_TUNE.frontSpread + 1e-6),
      'a front point',
    ).toBe(true);
    expect(
      wave.some(enemy => enemy.x <= minX + sideZone + 1e-6),
      'a left point',
    ).toBe(true);
    expect(
      wave.some(enemy => enemy.x >= maxX - sideZone - 1e-6),
      'a right point',
    ).toBe(true);

    // the ordinary counterattack is replaced, so none of its enemies come out
    run(game, 120);
    expect(countWave(game, 'counter-field1')).toBe(0);
  });

  test('the trickle is held for the whole last stand', () => {
    const game = ready();
    beginHold(game);
    game.trickle!.t = 0;
    const before = countWave(game, TRICKLE_WAVE);

    run(game, 60);
    expect(countWave(game, TRICKLE_WAVE)).toBe(before);
    expect(game.trickle!.t).toBe(0);
    expect(game.lastStand!.left).toBeGreaterThan(0);
  });

  test('the relief comes from the reserve, the surge runs, and field 1 is stable with the front on field 2', () => {
    const game = ready();
    beginHold(game);
    const reserveBefore = game.reserve;
    const soldiersBefore = game.battle.crowd.soldiers.length;
    const stander = newEnemy('stander', 'b-squad', 'grunt', 0, FIELD1.landZ - 5);
    game.enemies.push(stander);

    game.lastStand!.left = DT;
    step(game, idle, DT);

    expect(game.lastStand?.at).toBeGreaterThanOrEqual(0);
    expect(game.lastStand?.surge).toBeGreaterThan(0);
    const relief = Math.min(HOLD_TUNE.reliefWave, reserveBefore);
    expect(game.battle.crowd.soldiers.length).toBe(soldiersBefore + relief);
    expect(game.reserve).toBe(reserveBefore - relief);
    expect(game.sectors?.phase[FIELD1_INDEX]).toBe('stable');
    expect(game.sectors?.phase[FIELD2_INDEX]).toBe('idle');
    expect(game.script.fronts).toContain('field2');
    expect(hudModel(game).headline).toBe('m1.breach');

    // the enemies still standing are not taken off the field
    expect(game.enemies).toContain(stander);
    expect(stander.hp).toBeGreaterThan(0);

    // the infantry's walk is surgeMul times its usual one
    game.slow = null;
    game.mech.z = 166; // near the line the soldier starts from, so it walks at its own speed and not catching up
    const soldier = game.battle.crowd.soldiers[0];
    if (soldier === undefined) throw new Error('the relief brought no soldier');
    game.battle.crowd.soldiers = [soldier];
    soldier.x = 0;
    soldier.z = 160;
    soldier.post = null;
    soldier.alive = true;
    const soldierStart = soldier.z;
    step(game, idle, DT);
    expect(soldierStart - soldier.z).toBeCloseTo(game.battleTune.allySpeed * HOLD_TUNE.surgeMul * DT, 6);

    // and so is the allies' run
    const ally = game.allies[0];
    if (ally === undefined) throw new Error('the sortie has no ally');
    ally.down = false;
    ally.x = 0;
    ally.z = -100;
    ally.y = 0;
    ally.following = false;
    ally.way = [
      { x: 0, z: -100 },
      { x: 0, z: -160 },
    ];
    ally.next = 1;
    const allyStart = ally.z;
    step(game, idle, DT);
    expect(allyStart - ally.z).toBeCloseTo(ALLY_TUNE.speed * HOLD_TUNE.surgeMul * DT, 6);
  });

  test('the radio carries the start, the almost call and the relief', () => {
    const game = ready();
    beginHold(game);
    expect(radioLines(game)).toContain('m1.hold-start');

    game.lastStand!.left = HOLD_TUNE.almostSec + DT / 2;
    step(game, idle, DT);
    expect(radioLines(game)).toContain('m1.hold-almost');

    game.lastStand!.left = DT;
    step(game, idle, DT);
    expect(radioLines(game)).toContain('m1.relief');
  });

  test('the objective line counts the seconds to the relief', () => {
    const game = ready();
    beginHold(game);
    game.lastStand!.left = 32;

    const objective = hudModel(game).objective;
    expect(objective?.key).toBe('obj.hold');
    expect(objective?.time).toBe('0:32');
    expect(objective?.count).toBeNull();

    // after the hold the script's own objective comes back
    game.lastStand!.left = 0;
    expect(hudModel(game).objective?.key).not.toBe('obj.hold');
  });

  test('a suspend keeps the hold, the next wave and the surge', () => {
    const game = ready();
    beginHold(game);
    run(game, 90);
    const lastStand = game.lastStand;
    if (lastStand === null) throw new Error('the last stand never began');

    const back = restoreSuspend(JSON.parse(JSON.stringify(suspendOf(game))));
    if (back === null) throw new Error('the suspend was not read');
    expect(back.lastStand).toEqual(lastStand);
    expect(back.lastStand!.left).toBeGreaterThan(0);
    expect(back.lastStand!.started).toBe(true);
    expect(back.sectors?.phase[FIELD1_INDEX]).toBe('counter');
  });
});
