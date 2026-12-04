// Field 1's rout (SB-2345): when its counterattack is beaten off, the enemy's infantry before it turns for the land edge
// and is gone there, the trickle holds, a wave comes up from the reserve with the infantry and the allies running faster,
// field 2 is secured and made stable in the same frame, and the breach line and radio go out.
import { describe, expect, test } from 'vitest';
import { ALLY_TUNE } from '../../src/data/allies.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { M1_SECTORS, ROUT_TUNE, SECTOR_TUNE } from '../../src/data/sectors.ts';
import { RESERVE_TUNE } from '../../src/data/tune.ts';
import { TRICKLE_WAVE } from '../../src/data/trickle.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { hudModel } from '../../src/logic/hud.ts';
import { step, type GameInput, type GameModel } from '../../src/logic/game.ts';
import { restoreSuspend, suspendOf } from '../../src/logic/suspend.ts';
import { holdAlliesFire, newPlayGame } from './playGame.ts';

const DT = 1 / 60;
const FIELD1 = M1_SECTORS.find(sector => sector.id === 'field1')!;
const FIELD2 = M1_SECTORS.find(sector => sector.id === 'field2')!;
const FIELD1_INDEX = M1_SECTORS.indexOf(FIELD1);
const FIELD2_INDEX = M1_SECTORS.indexOf(FIELD2);
const MAGAZINE_INDEX = M1_SECTORS.findIndex(sector => sector.id === 'magazine');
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

// A sortie on the beach with no enemy of its own and no ally fire, so a test reads only what it puts out.
function ready(): GameModel {
  const game = newPlayGame(M1B_HAND);
  game.armor = Number.MAX_SAFE_INTEGER;
  game.enemies = [];
  holdAlliesFire(game);
  return game;
}

// Field 1's counterattack is beaten off: the next step gives the stable event that begins the rout.
function beatField1(game: GameModel): void {
  for (let i = 0; i < FIELD1_INDEX; i++) game.sectors!.phase[i] = 'stable';
  game.sectors!.phase[FIELD1_INDEX] = 'counter';
  game.sectors!.counterLeft[FIELD1_INDEX] = 0;
  game.sectors!.counterIds[FIELD1_INDEX] = [];
  game.sectors!.counterT[FIELD1_INDEX] = 0;
  game.sectors!.phase[FIELD2_INDEX] = 'idle';
  game.sectors!.phase[MAGAZINE_INDEX] = 'idle';
}

function run(game: GameModel, frames: number): void {
  for (let i = 0; i < frames; i++) step(game, idle, DT);
}

function countWave(game: GameModel, wave: string): number {
  return game.enemies.filter(enemy => enemy.wave === wave).length;
}

describe('field 1’s rout', () => {
  test('the infantry before it runs for the land edge, fires nothing, and is gone when it gets there', () => {
    const game = ready();
    const grunt = newEnemy('rout-grunt', 'rout', 'grunt', 5, FIELD1.landZ - 5);
    const assault = newEnemy('rout-assault', 'rout', 'assault', -8, FIELD1.landZ - 20);
    const seaward = newEnemy('rout-seaward', 'rout', 'grunt', 7, FIELD1.landZ + 5);
    const nest = newEnemy('rout-nest', 'rout', 'emplacement', 9, FIELD1.landZ - 5);
    const warden = newEnemy('rout-warden', 'rout', 'warden', 11, FIELD1.landZ - 5);
    game.enemies.push(grunt, assault, seaward, nest, warden);
    beatField1(game);

    step(game, idle, DT);

    const fleeZ = game.map.bounds.minZ + ROUT_TUNE.fleeEdge;
    for (const enemy of [grunt, assault]) {
      expect(enemy.fallback, enemy.id).toEqual({ x: enemy.x, z: fleeZ });
      expect(enemy.fallbackRout, enemy.id).toBe(true);
    }
    expect(seaward.fallback).toBeNull();
    expect(nest.fallback).toBeNull();
    expect(warden.fallback).toBeNull();

    // a routing enemy does not shoot, even with the mech in its face and its wait run out
    game.enemies = [grunt];
    game.trickle = null;
    game.slow = null;
    game.mech.z = FIELD1.landZ - 10;
    grunt.wait = 0;
    step(game, idle, DT);
    expect(game.bullets.some(bullet => 'enemy' in bullet)).toBe(false);

    // at the cover it is taken off the field, not counted as a kill
    grunt.z = fleeZ + 1;
    step(game, idle, DT);
    expect(game.enemies).not.toContain(grunt);
    expect(Object.values(game.playLog.kills).reduce((sum, count) => sum + count, 0)).toBe(0);
  });

  test('the trickle holds for calmSec', () => {
    const game = ready();
    beatField1(game);
    step(game, idle, DT);
    expect(game.rout?.left).toBeCloseTo(ROUT_TUNE.calmSec - DT, 6);

    // a trickle with no wait left would come out at once, but the rout holds it: its clock does not even move
    game.trickle!.t = 0;
    const before = countWave(game, TRICKLE_WAVE);
    run(game, 60);
    expect(countWave(game, TRICKLE_WAVE)).toBe(before);
    expect(game.trickle!.t).toBe(0);
    expect(game.rout!.left).toBeGreaterThan(0);
  });

  test('a wave comes up from the reserve and the infantry and the allies run faster for surgeSec', () => {
    const game = ready();
    game.battleTune = { ...game.battleTune, allyWaves: 0, allyDeathRate: 0 };
    const reserveBefore = game.reserve;
    const soldiersBefore = game.battle.crowd.soldiers.length;
    beatField1(game);
    step(game, idle, DT);

    expect(game.battle.crowd.soldiers.length).toBe(soldiersBefore + SECTOR_TUNE.surge);
    expect(game.reserve).toBe(reserveBefore - SECTOR_TUNE.surge + RESERVE_TUNE.perSecure);
    expect(game.rout?.surge).toBeCloseTo(ROUT_TUNE.surgeSec - DT, 6);

    // the infantry's walk is surgeMul times its usual one
    game.slow = null;
    const soldier = game.battle.crowd.soldiers[0];
    if (soldier === undefined) throw new Error('the surge brought no soldier');
    game.battle.crowd.soldiers = [soldier];
    soldier.x = 0;
    soldier.z = 160;
    soldier.post = null;
    soldier.alive = true;
    const soldierStart = soldier.z;
    step(game, idle, DT);
    expect(soldierStart - soldier.z).toBeCloseTo(game.battleTune.allySpeed * ROUT_TUNE.surgeMul * DT, 6);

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
    expect(allyStart - ally.z).toBeCloseTo(ALLY_TUNE.speed * ROUT_TUNE.surgeMul * DT, 6);
  });

  test('field 2 is secured and stable in the frame, with no counterattack, and the breach wins the heading', () => {
    const game = ready();
    beatField1(game);
    step(game, idle, DT);

    expect(game.sectors?.phase[FIELD2_INDEX]).toBe('stable');
    expect(game.sectors?.securedAt[FIELD2_INDEX]).toBeGreaterThanOrEqual(0);
    expect(game.sectors?.frontAt[MAGAZINE_INDEX]).toBeGreaterThanOrEqual(0);
    expect(game.events.some(event => event.kind === 'sectorCounter' && event.sector === 'field2')).toBe(false);
    expect(hudModel(game).headline).toBe('m1.breach');

    // the counterattack of field 2 never comes out
    run(game, 60);
    expect(countWave(game, 'counter-field2')).toBe(0);
    expect(game.sectors?.phase[FIELD2_INDEX]).toBe('stable');
  });

  test('the rout puts its line on the radio', () => {
    const game = ready();
    beatField1(game);
    step(game, idle, DT);
    const lines = [...(game.radio === null ? [] : [game.radio.line]), ...game.radioQueue.map(entry => entry.line)];
    expect(lines).toContain('m1.rout');
  });

  test('a suspend keeps the seconds the rout and the surge have left', () => {
    const game = ready();
    beatField1(game);
    step(game, idle, DT);
    run(game, 120);
    const rout = game.rout;
    if (rout === null) throw new Error('the rout never began');

    const back = restoreSuspend(JSON.parse(JSON.stringify(suspendOf(game))));
    if (back === null) throw new Error('the suspend was not read');
    expect(back.rout).toEqual(rout);
    expect(back.rout!.left).toBeGreaterThan(0);
    expect(back.rout!.surge).toBeGreaterThan(0);
    expect(back.sectors?.phase[FIELD2_INDEX]).toBe('stable');
  });
});
