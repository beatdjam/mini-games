// Smoke test for Sector Dive Extended, the boss area: its depth, the flag that can turn it off, and
// where each boss's room is. Boots the game page (setup.ts) once for this file (bootGame) and runs it through the real
// loop by hand. Each test makes the state it needs; the file passes on its own and in any order.
import { afterEach, beforeAll, expect, test } from 'vitest';
import type { BossKind, Pickup, PortalKind } from '../src/data/types.ts';
import { BIOMES } from '../src/data/biomes.ts';
import { BOSS_META, BOSS_ORDER } from '../src/data/bosses.ts';
import { BOSS_ROOMS, BOSS_ROOM_ORDER } from '../src/data/bossRooms.ts';
import { COLOR } from '../src/data/colors.ts';
import { PORTAL } from '../src/data/level.ts';
import { PER, BOSS_AREA_START_TIER } from '../src/data/progress.ts';
import { SAVE_KEY, save, saveKeyFor } from '../src/core/save.ts';
import { equipBestWeapons } from '../src/dev/climb.ts';
import { allBossRoomsBeaten, bossAreaCleared, clampStartTier, startTierMax } from '../src/core/progress.ts';
import { bossAreaTierFor, bossRoomBiome, devBossArea } from '../src/core/bossArea.ts';
import { bossStageOf, firstStageOf, placeName, planOf, stageInfo, stageLabel } from '../src/core/stages.ts';
import { run, player } from '../src/actors/player.ts';
import { boss, enemies } from '../src/world/entities.ts';
import { building } from '../src/world/building.ts';
import { buildHall, devSeed } from '../src/world/level.ts';
import { level } from '../src/world/levelState.ts';
import { lookOf } from '../src/world/looks.ts';
import { makePortal, makeTerminal } from '../src/world/portals.ts';
import { setState, state } from '../src/flow/state.ts';
import { endRun, enterBossRoom, returnToHall, startPractice, startRun, startStage } from '../src/flow/run.ts';
import { goBase, suspendRun } from '../src/flow/home.ts';
import { resumeRun } from '../src/flow/suspend.ts';
import { supplyChips } from '../src/flow/events.ts';
import { lockdownAhead } from '../src/world/buildingRooms.ts';
import { bossDifficulty, bossHpMul } from '../src/actors/bosses/common.ts';
import { spawnBoss } from '../src/actors/bosses/spawn.ts';
import { bossDown } from '../src/flow/bossDown.ts';
import { hurtEnemy } from '../src/actors/combat.ts';
import { BOT_STYLES, createBot, hallGate, setBot } from '../src/dev/bot.ts';
import { INPUT } from '@engine/ui/index.ts';
import { bigmap, cycleMap, map3dWanted, toggleMap, toggleMap3D } from '../src/ui/hud.ts';
import { map3d, map3dOpen } from '../src/ui/map3d.ts';
import { keyText } from '../src/ui/keyText.ts';
import { query } from '@engine/core/index.ts';
import { TRACK_LOG } from '@engine/core/index.ts';
import { T, W, activeTileGrid, blocked, tileCenter, tileIndex } from '@engine/world/index.ts';
import { isDoorLocked } from '@engine/world/index.ts';
import { el, wrapAngle, yawToward } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { bootGame, enterBuilding, goToFloor, putOnTile, stateIs, tick } from './helpers.ts';

beforeAll(async () => {
  await bootGame();
  devBossArea(true);
});
afterEach(() => {
  devBossArea(true);
  devSeed(null);
  goBase();
  save.records.bossArea = null;
  save.records.cleared = false;
  save.shortcut = 0;
  save.startTier = 0;
});

test('bossAreaTierFor: D25 for a new save, the next milestone for one already past it', () => {
  expect(bossAreaTierFor(0, 0), 'a new save').toBe(24);
  expect(bossAreaTierFor(24, 24), 'a save that stops at D25').toBe(24);
  expect(bossAreaTierFor(25, 0), 'D26, started from the top').toBe(27);
  expect(bossAreaTierFor(30, 28), 'D29: the next milestone').toBe(30);
  expect(bossAreaTierFor(30, 27), 'a start on a milestone: the one after it').toBe(30);
  expect(bossAreaTierFor(33, 30), 'a start on the next milestone: the one after that').toBe(33);
});

test('settleBossArea: the first dive from the base settles the boss area once', () => {
  goBase();
  save.records.bossArea = null;
  save.shortcut = 0;
  save.startTier = 0;
  startRun(true);
  expect(save.records.bossArea, 'settled at D25').toEqual({ tier: 24, beaten: [] });
  goBase();
  save.startTier = 0; // (a deeper start would open the supply chip picks)
  save.shortcut = 30;
  startRun(true);
  expect(save.records.bossArea, 'already settled: left as it was').toEqual({ tier: 24, beaten: [] });
});

test('planOf: a depth is the boss area only where the save settled it', () => {
  save.records.bossArea = { tier: 24, beaten: [] };
  expect(planOf(24 * PER).area, 'the depth of the boss area').toBe(true);
  expect(planOf(23 * PER).area, 'the depth before it').toBe(false);
});

test('BOSS_ROOMS: every boss has a sector of its own, and all of them are sectors of the game', () => {
  expect(BOSS_ROOM_ORDER.length, 'the eight rooms').toBe(8);
  expect(new Set(BOSS_ROOM_ORDER).size, 'one room each').toBe(BOSS_ROOM_ORDER.length);
  BOSS_ROOM_ORDER.forEach(kind => {
    expect(Object.keys(BOSS_ROOMS), `${kind} has a room`).toContain(kind);
    expect(BOSS_ORDER, `${kind} is a boss`).toContain(kind);
  });
  const codes = BOSS_ROOM_ORDER.map(kind => BOSS_ROOMS[kind]),
    sectors = BIOMES.map(b => b.code);
  expect(new Set(codes).size, 'a sector each').toBe(codes.length);
  codes.forEach(code => expect(sectors, `${code} is a sector`).toContain(code));
  expect(bossRoomBiome('watcher').code, "the watcher's room is in DATA").toBe('DATA');
});

test('boss area off: a dive settles nothing and takes the building path as before', () => {
  devBossArea(false);
  goBase();
  save.records.bossArea = null;
  save.shortcut = BOSS_AREA_START_TIER;
  save.startTier = BOSS_AREA_START_TIER;
  startRun(true);
  expect(save.records.bossArea, 'not settled').toBeNull();
  expect(planOf(BOSS_AREA_START_TIER * PER).area, 'no boss area').toBe(false);
  expect(run.bld, 'the building is there').toBeTruthy();
  expect(level.floor, 'a floor of it').toBeGreaterThanOrEqual(0);
});

test('a deep start settles the area and leaves the supply chip picks open', () => {
  goBase();
  save.records.bossArea = null;
  save.shortcut = 30;
  save.startTier = 27;
  startRun(true);
  expect(save.records.bossArea, 'the next milestone above the start').toEqual({ tier: 30, beaten: [] });
  expect(run.startTier, 'the run starts where it was set to').toBe(27);
  expect(state, 'a supply chip pick is open').toBe('perk');
});

// a dive at the boss area's depth: the supply chip picks open first; tick(2) closes that screen and play goes on
function enterHallRun(beaten: BossKind[] = []) {
  goBase();
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten };
  save.shortcut = BOSS_AREA_START_TIER;
  save.startTier = BOSS_AREA_START_TIER;
  startRun(true);
  expect(state, 'the supply chip pick is open first').toBe('perk');
  tick(2);
}

// the ten gates of the hall: the way out, the terminal and a room for each boss
const hallGateKinds = () => ['extract', 'room', 'room', 'room', 'room', 'room', 'room', 'room', 'room', 'terminal'];

test('a dive in the boss area starts in the hall', () => {
  enterHallRun();
  expect(run.area, 'the run is in the hall').toEqual({ at: 'hall' });
  expect(run.bld, 'not a floor of a building').toBeUndefined();
  expect(level.floor).toBe(-1);
  expect(level.rooms.length).toBe(1);
  expect(enemies.length, 'no enemy in the hall').toBe(0);
  expect(level.portals.map(p => p.kind).sort(), 'the way out, the terminal and the rooms').toEqual(hallGateKinds());
  expect(save.suspend?.run.area, 'the checkpoint keeps the hall').toEqual({ at: 'hall' });
  expect(save.suspend?.run.bld).toBeUndefined();
  expect(stageLabel(run.stage), 'the hall is named on screen').toBe(t('boss.hall'));
});

test('a run suspended in the hall resumes in the hall', () => {
  enterHallRun();
  suspendRun();
  resumeRun();
  expect(run.area, 'still in the hall').toEqual({ at: 'hall' });
  expect(level.floor, 'still a level of its own').toBe(-1);
  expect(run.bld, 'still no building').toBeUndefined();
  expect(enemies.length, 'still no enemy').toBe(0);
  expect(level.portals.map(p => p.kind).sort(), 'the gates are made again').toEqual(hallGateKinds());
});

test('a dive begun before the boss area settled it on resume: D25 is the hall, even from inside D25', () => {
  goBase();
  save.records.bossArea = null;
  save.shortcut = 23;
  save.startTier = 0;
  startRun();
  run.stage = firstStageOf(23);
  startStage();
  suspendRun();
  expect(save.records.bossArea, 'not settled yet').toBeNull();
  resumeRun();
  expect(save.records.bossArea, 'settled on resume').toEqual({ tier: 24, beaten: [] });
  expect(stageInfo(run.stage).tier, 'still at D24').toBe(23);

  goBase();
  save.records.bossArea = null;
  save.shortcut = 24;
  startRun();
  run.stage = firstStageOf(24);
  startStage();
  suspendRun();
  resumeRun();
  expect(save.records.bossArea, 'D25 is the boss area').toEqual({ tier: 24, beaten: [] });
  expect(run.area, 'a checkpoint inside D25 comes back in the hall').toEqual({ at: 'hall' });
  expect(run.bld, 'no building left').toBeUndefined();
});

test('the hall has eight room gates clear of each other', () => {
  enterHallRun();
  const rooms = level.portals.filter(p => p.kind === 'room');
  expect(rooms.length, 'a gate for each boss').toBe(8);
  expect(
    rooms.map(p => p.boss),
    'the order BOSS_ROOM_ORDER lists the rooms in',
  ).toEqual(BOSS_ROOM_ORDER);
  expect(new Set(rooms.map(p => p.boss)).size, 'one gate for each boss').toBe(8);
  expect(level.portals.length, 'the way out, the terminal and the eight rooms').toBe(10);
  level.portals.forEach((a, i) =>
    level.portals.slice(i + 1).forEach(b => {
      expect(
        Math.hypot(a.x - b.x, a.z - b.z),
        `the gates at (${a.x}, ${a.z}) and (${b.x}, ${b.z}) are clear of each other`,
      ).toBeGreaterThanOrEqual(2 * PORTAL.clearR);
    }),
  );
});

test('the hall puts TITAN and the way home at the side walls, and the way on and terminal in the middle', () => {
  const at = buildHall(bossRoomBiome('titan'));
  const [sx, sz] = at.start;
  // (yaw 0 looks toward -z and turns left toward -x: west is left on the screen, east is right)
  expect(at.titan, 'TITAN to the west, level with the start').toEqual([sx - 8 * T, sz]);
  expect(at.extract, 'the way home to the east, level with the start').toEqual([sx + 8 * T, sz]);
  expect(at.next, 'the way on just west of the start').toEqual([sx - T, sz]);
  expect(at.terminal, 'the terminal just east of the start').toEqual([sx + T, sz]);
  const gates = [at.titan, at.extract, at.next, at.terminal];
  gates.forEach(([x, z]) => expect(blocked(x, z, 0.5), `the gate at (${x}, ${z}) is on the floor`).toBe(false));
  gates.forEach(([x, z]) => {
    at.roomGates.forEach(([rx, rz]) =>
      expect(
        Math.hypot(x - rx, z - rz),
        `(${x}, ${z}) is clear of the room gate at (${rx}, ${rz})`,
      ).toBeGreaterThanOrEqual(2 * T),
    );
  });
  [
    [at.titan, at.next],
    [at.titan, at.terminal],
    [at.extract, at.next],
    [at.extract, at.terminal],
  ].forEach(([a, b]) =>
    expect(
      Math.hypot(a![0] - b![0], a![1] - b![1]),
      `(${a![0]}, ${a![1]}) is well away from (${b![0]}, ${b![1]})`,
    ).toBeGreaterThanOrEqual(5 * T),
  );
});

test("a beaten room's gate is dim", () => {
  enterHallRun(['crusher']);
  const gate = (kind: BossKind) => level.portals.find(p => p.kind === 'room' && p.boss === kind)!;
  expect(gate('crusher').color, 'the beaten room').toBe(COLOR.dim);
  BOSS_ROOM_ORDER.filter(kind => kind !== 'crusher').forEach(kind =>
    expect(gate(kind).color, `${kind} is not beaten yet`).toBe(COLOR.violet),
  );
});

test('a boss room stage brings the hall back', () => {
  enterHallRun();
  run.stage = bossStageOf(BOSS_AREA_START_TIER);
  run.area = { at: 'hall' };
  startStage();
  expect(run.stage, 'back at the depth start').toBe(firstStageOf(BOSS_AREA_START_TIER));
  expect(stageLabel(run.stage), 'the hall is named on screen').toBe(t('boss.hall'));
});

test('boss area off: the boss area depth keeps the building', () => {
  devBossArea(false);
  goBase();
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [] };
  save.shortcut = BOSS_AREA_START_TIER;
  save.startTier = BOSS_AREA_START_TIER;
  startRun(true);
  tick(2);
  expect(planOf(BOSS_AREA_START_TIER * PER).area, 'no boss area').toBe(false);
  expect(run.bld, 'the building is there').toBeTruthy();
  expect(level.floor, 'a floor of it').toBeGreaterThanOrEqual(0);
});

test('boss area off: the room gates stay out of the run', () => {
  devBossArea(false);
  goBase();
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [] };
  save.shortcut = BOSS_AREA_START_TIER;
  save.startTier = BOSS_AREA_START_TIER;
  startRun(true);
  tick(2);
  expect(run.bld, 'the building is there').toBeTruthy();
  expect(level.floor, 'a floor of it').toBeGreaterThanOrEqual(0);
  expect(
    level.portals.filter(p => p.kind === 'room' || p.kind === 'hall'),
    'no room gates',
  ).toEqual([]);
});

// ---- the boss rooms: a one-floor building with the hall alone, entered by hand (no gate yet) ----
// a run in the crusher's room: the same start as the hall, then the room placed on the run by hand
function enterRoom() {
  enterHallRun();
  devSeed(1234); // the building is the same on every run of the file
  run.area = { at: 'room', boss: 'crusher' };
  startStage();
}
const outsideHall = () => level.roomOf[tileIndex(player.x, player.z)] !== level.hall!.room;

test('a boss room is a one-floor building, inside the hall, in the fight', () => {
  enterRoom();
  expect(run.stage, "the depth's boss stage").toBe(bossStageOf(BOSS_AREA_START_TIER));
  expect(run.bld?.tier, 'the building of the depth').toBe(BOSS_AREA_START_TIER);
  expect(run.bld?.boss, "the room's boss").toBe('crusher');
  expect(building!.plans.length, 'the hall alone: one floor').toBe(1);
  expect(building!.links, 'no stairwell or lift').toEqual([]);
  expect(building!.route, 'only the floor there is').toEqual([0]);
  expect(building!.lockdown, 'no lockdown').toBeNull();
  expect(level.biome.code, "the crusher's sector").toBe('FORGE');
  expect(level.floor, 'the only floor').toBe(0);
  expect(level.rooms.length, 'only the hall').toBe(1);
  expect(level.hall, 'its boss hall').toBeTruthy();
  expect(outsideHall(), 'starts inside the hall').toBe(false);
  expect(Math.abs(wrapAngle(player.yaw - yawToward(0, -1))), 'facing its middle').toBeLessThan(1e-6);
  expect(save.suspend?.run.area, 'the checkpoint keeps the room').toEqual({ at: 'room', boss: 'crusher' });
  tick(2);
  expect(isDoorLocked(activeTileGrid().world, level.hall!.door), 'the fight has started: the door is shut').toBe(true);
  expect(run.area, 'still in the room').toEqual({ at: 'room', boss: 'crusher' });
});

test('every boss room: the player starts on the floor of the hall, and the fight starts', () => {
  [...BOSS_ROOM_ORDER, 'titan' as const].forEach(kind => {
    enterHallRun();
    devSeed(1234);
    run.area = { at: 'room', boss: kind };
    startStage();
    expect(level.roomOf[tileIndex(player.x, player.z)], `${kind}: in the hall`).toBe(level.hall!.room);
    expect(blocked(player.x, player.z, player.r), `${kind}: not in a wall`).toBe(false);
    tick(2);
    expect(isDoorLocked(activeTileGrid().world, level.hall!.door), `${kind}: the fight has started`).toBe(true);
    devSeed(null);
  });
});

test('a run suspended in a boss room resumes in the same room, at the same entrance', () => {
  enterRoom();
  const seed = run.bld!.seed,
    at = tileIndex(player.x, player.z);
  suspendRun();
  resumeRun();
  expect(tileIndex(player.x, player.z), 'the same tile').toBe(at);
  expect(run.area, 'still the same room').toEqual({ at: 'room', boss: 'crusher' });
  expect(run.bld?.boss, 'the same building for the boss').toBe('crusher');
  expect(run.bld?.seed, 'the same seed').toBe(seed);
  expect(run.bld?.floors, 'still one floor').toBe(1);
  expect(building!.plans.length, 'and it is built again as one floor').toBe(1);
  expect(building!.links, 'no stairwell or lift').toEqual([]);
  expect(level.floor, 'the only floor again').toBe(0);
  expect(level.hall, 'its boss hall').toBeTruthy();
  expect(outsideHall(), 'the same place inside the hall').toBe(false);
});

test('a run suspended in a boss room keeps its one floor in the checkpoint', () => {
  enterRoom();
  expect(save.suspend?.run.bld?.floors, 'one floor in the checkpoint').toBe(1);
  expect(save.suspend?.run.bld?.seen?.length, 'one floor of map').toBe(1);
  suspendRun();
  resumeRun();
  expect(run.bld?.floors, 'one floor after the resume').toBe(1);
  expect(building!.plans.length, 'one floor built').toBe(1);
  expect(building!.links, 'still no stairwell or lift').toEqual([]);
});

test('going back to the hall from a boss room drops the building', () => {
  enterRoom();
  expect(run.bld, 'in the building first').toBeTruthy();
  run.area = { at: 'hall' };
  startStage();
  expect(run.bld, 'the building is dropped').toBeUndefined();
  expect(level.floor, 'a level of its own').toBe(-1);
  expect(level.rooms.length, 'the hall map').toBe(1);
  expect(stageLabel(run.stage), 'the hall is named on screen').toBe(t('boss.hall'));
});

test('a death in a boss room goes to the result screen and clears the checkpoint', () => {
  enterRoom();
  endRun('dead');
  expect(stateIs('result'), 'the result screen').toBe(true);
  expect(save.suspend, 'no checkpoint left').toBeNull();
});

test('boss area off: a room placed by hand is ignored and the building path stays', () => {
  devBossArea(false);
  goBase();
  devSeed(1234);
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [] };
  save.shortcut = BOSS_AREA_START_TIER;
  save.startTier = BOSS_AREA_START_TIER;
  startRun(true);
  tick(2);
  run.area = { at: 'room', boss: 'crusher' };
  startStage();
  expect(run.stage, 'the depth start as before').toBe(firstStageOf(BOSS_AREA_START_TIER));
  expect(level.floor, 'the top floor').toBe(0);
  expect(level.hall, 'no boss hall').toBeNull();
});

// ---- the gates between the hall and a room ----
// a gate set down clear of the player, armed (data/level.ts PORTAL: armTime and clearR), then stepped on: two tiles
// from the player, away from the boss hall door in a room and two tiles south in the hall
function stepOnGate(kind: PortalKind, boss?: BossKind) {
  const h = level.hall,
    k = h
      ? tileIndex(
          player.x + (player.x - tileCenter(h.door % W)),
          player.z + (player.z - tileCenter(Math.floor(h.door / W))),
        )
      : tileIndex(player.x, player.z) + W * 2;
  makePortal(tileCenter(k % W), tileCenter(Math.floor(k / W)), 0xffffff, kind, '', boss);
  const gate = level.portals[level.portals.length - 1];
  tick(70); // PORTAL.armTime (1 s) with the player clear of the gate
  expect(gate.clear, 'the gate is armed before it is stepped on').toBe(true);
  putOnTile(k);
  tick(2);
  return gate; // a test can see that it was stepped on even when nothing moved
}

test('a gate into a boss room starts the room', () => {
  enterHallRun();
  stepOnGate('room', 'crusher');
  expect(run.area, "the run is in the crusher's room").toEqual({ at: 'room', boss: 'crusher' });
  expect(level.biome.code, "the crusher's sector").toBe(BOSS_ROOMS.crusher);
  expect(level.hall, 'its boss hall').toBeTruthy();
});

test('a beaten room can be entered and fought again', () => {
  enterHallRun(['crusher']);
  const gate = level.portals.find(p => p.kind === 'room' && p.boss === 'crusher')!;
  tick(70); // PORTAL.armTime (1 s) with the player clear of the gate
  putOnTile(tileIndex(gate.x, gate.z));
  // the room gates stand on tile edges, so putOnTile lands two metres off: step onto the gate itself
  player.x = gate.x;
  player.z = gate.z;
  tick(2);
  expect(run.area, "the run is in the crusher's room again").toEqual({ at: 'room', boss: 'crusher' });
  expect(run.bld?.beaten, 'the boss is not beaten in this run yet').toBeFalsy();
  expect(boss, 'the boss has not come yet').toBeNull();
});

test('a gate back to the hall drops the building', () => {
  enterRoom();
  expect(run.bld, 'in the building first').toBeTruthy();
  stepOnGate('hall');
  expect(run.area, 'back in the hall').toEqual({ at: 'hall' });
  expect(level.rooms.length, 'the hall map').toBe(1);
  expect(run.bld, 'the building is dropped').toBeUndefined();
});

test('a gate that moves nothing leaves the run as it was', () => {
  enterHallRun();
  const hallLevel = level;
  expect(returnToHall(), 'the hall has no gate back').toBe(false);
  expect(run.area, 'still the hall').toEqual({ at: 'hall' });
  expect(level, 'the level is left as it was').toBe(hallLevel);
  expect(enterBossRoom('crusher'), 'into the room').toBe(true);
  const roomLevel = level;
  expect(run.area, 'now in the room').toEqual({ at: 'room', boss: 'crusher' });
  expect(enterBossRoom('crusher'), 'already in that room').toBe(false);
  expect(run.area, 'still the same room').toEqual({ at: 'room', boss: 'crusher' });
  expect(level, 'the level is left as it was').toBe(roomLevel);
});

test('boss area off: the gates leave the run as it was', () => {
  enterHallRun();
  devBossArea(false);
  const hallLevel = level;
  const gate = stepOnGate('room', 'crusher');
  expect(gate.clear, 'the gate was stepped on and turned the player away').toBe(false);
  expect(run.area, 'still the hall').toEqual({ at: 'hall' });
  expect(level, 'the level is not made again').toBe(hallLevel);
});

// ---- a room's boss: its rewards, its record and the way back ----
// the pickups of a kind lying on the floor being played
const lying = (kind: Pickup['kind']) => query<Pickup>('pickup').filter(p => p.kind === kind).length;
// the room's boss comes in, its entrance is over (200 frames), and it goes down
function beatRoomBoss() {
  spawnBoss(run.bld!.boss);
  tick(200);
  hurtEnemy(boss!, boss!.hp + 1, false);
  tick(2);
}

test("the crusher's gate is one of the hall's room gates", () => {
  enterHallRun();
  const rooms = level.portals.filter(p => p.kind === 'room');
  expect(rooms.length, 'eight gates into the rooms').toBe(8);
  const into = rooms.find(p => p.boss === 'crusher')!;
  expect(into, "the crusher's room has a gate").toBeTruthy();
  expect(into.boss, "the crusher's room").toBe('crusher');
});

test('a boss room drops the same rewards as a boss, but no shortcut', () => {
  enterRoom();
  const kills = save.bossKills,
    shortcut = save.shortcut,
    cleared = save.records.cleared;
  beatRoomBoss();
  expect(save.records.bossArea!.beaten, 'the room is kept in the save').toEqual(['crusher']);
  expect(run.bosses, 'the boss is in the run').toContain('crusher');
  expect(save.bossKills, 'the kill counts').toBe(kills + 1);
  expect(lying('chip'), 'a chip').toBeGreaterThan(0);
  expect(lying('kit'), 'a kit').toBeGreaterThan(0);
  expect(lying('weapon'), 'a weapon').toBeGreaterThan(0);
  expect(save.shortcut, 'no shortcut').toBe(shortcut);
  expect(save.records.cleared, 'the last boss is still not down').toBe(cleared);
});

test("a boss room's record stays one after beating it again", () => {
  enterRoom();
  beatRoomBoss();
  const kills = save.bossKills,
    bosses = run.bosses!.filter(k => k === 'crusher').length;
  expect(returnToHall(), 'back to the hall').toBe(true);
  expect(enterBossRoom('crusher'), 'into the room again').toBe(true);
  const chips = lying('chip'),
    weapons = lying('weapon');
  beatRoomBoss();
  expect(save.records.bossArea!.beaten, 'one entry for the room').toEqual(['crusher']);
  expect(save.bossKills, 'the second kill is not counted').toBe(kills);
  expect(run.bosses!.filter(k => k === 'crusher').length, 'no second entry in the run').toBe(bosses);
  expect(lying('chip'), 'no chip the second time').toBe(chips);
  expect(lying('weapon'), 'no weapon the second time').toBe(weapons);
});

test('the beaten count comes only the first time', () => {
  enterRoom();
  beatRoomBoss();
  expect(el('#toast').textContent, 'the count after the first room').toBe(
    t('boss.beatenCount', { n: 1, max: BOSS_ROOM_ORDER.length }),
  );
  el('#toast').textContent = ''; // cleared, so a count shown again would be seen
  returnToHall();
  enterBossRoom('crusher');
  beatRoomBoss();
  expect(el('#toast').textContent, 'no count when the room is beaten again').not.toBe(
    t('boss.beatenCount', { n: 1, max: BOSS_ROOM_ORDER.length }),
  );
});

test('a beaten room stays beaten after death and resume', () => {
  enterRoom();
  beatRoomBoss();
  suspendRun();
  resumeRun();
  expect(save.records.bossArea!.beaten, 'after a resume').toEqual(['crusher']);
  endRun('dead');
  expect(save.records.bossArea!.beaten, 'after a death').toEqual(['crusher']);
});

test("a boss room's door stays shut after the boss, and the way back is the hall gate", () => {
  enterRoom();
  beatRoomBoss();
  expect(isDoorLocked(activeTileGrid().world, level.hall!.door), 'the door does not open').toBe(true);
  tick(2);
  expect(isDoorLocked(activeTileGrid().world, level.hall!.door), 'nor after a moment').toBe(true);
  expect(
    level.portals.map(p => p.kind),
    'only the gate to the hall',
  ).toEqual(['hall']);
});

test('a beaten room resumes as the same one-floor room with its gates', () => {
  enterRoom();
  beatRoomBoss();
  suspendRun();
  resumeRun();
  expect(run.bld?.floors, 'one floor').toBe(1);
  expect(building!.plans.length, 'built as one floor').toBe(1);
  expect(building!.links, 'no stairwell or lift').toEqual([]);
  expect(run.bld!.floor, 'the only floor').toBe(0);
  expect(run.bld!.at, 'at the room entrance').toBe(-1);
  expect(isDoorLocked(activeTileGrid().world, level.hall!.door), 'the door stays shut').toBe(true);
  expect(
    level.portals.map(p => p.kind),
    'only the gate to the hall',
  ).toEqual(['hall']);
});

test("a room's boss down is in the stored save at once, for a page killed right then", () => {
  enterRoom();
  beatRoomBoss();
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}');
  expect(stored.records.bossArea.beaten, 'the room is recorded').toContain(run.bld!.boss);
  expect(stored.suspend.run.bld.beaten, 'the checkpoint has the boss down').toBe(true);
});

test("a room's boss is a boss in level_start and boss_defeated", () => {
  TRACK_LOG.length = 0;
  enterRoom();
  const starts = TRACK_LOG.filter(e => e.name === 'level_start');
  expect(starts[starts.length - 1]!.params.target, 'the room boss is named').toBe('crusher');
  const defeated = () => TRACK_LOG.filter(e => e.name === 'boss_defeated' && e.params.target === 'crusher').length;
  beatRoomBoss();
  expect(defeated(), 'the first kill').toBe(1);
  returnToHall();
  enterBossRoom('crusher');
  beatRoomBoss();
  expect(defeated(), 'the second kill too').toBe(2);
});

test('a boss room is the hall alone: no other enemies, caches or lockdown', () => {
  enterRoom();
  const hallRoom = level.hall!.room;
  expect(level.rooms.length, 'only the hall').toBe(1);
  expect(enemies.filter(e => e.room !== hallRoom && !e.dead).length, 'no enemy outside the boss room').toBe(0);
  expect(lying('weapon'), 'no weapon cache').toBe(0);
  expect(building!.lockdown, 'no lockdown room').toBeNull();
  expect(lockdownAhead(0, hallRoom), 'no lockdown on the room').toBe(false);
});

test('a boss room gives no pre-boss supply', () => {
  enterRoom();
  expect(run.bld!.supplied, 'the supply is marked given').toBe(true);
  expect(supplyChips(), 'so no chip is owed').toBe(0);
});

test("returning to the hall after the room's boss heals to full", () => {
  enterRoom();
  beatRoomBoss();
  player.hp = 1;
  expect(returnToHall(), 'back to the hall').toBe(true);
  expect(player.hp, 'full HP').toBe(player.maxHp);
});

test('boss area off: a building boss keeps its rewards and shortcut', () => {
  devBossArea(false);
  enterBuilding();
  goToFloor(building!.plans.length - 1);
  const tier = stageInfo(run.stage).tier,
    kills = save.bossKills;
  spawnBoss(run.bld!.boss);
  tick(200);
  hurtEnemy(boss!, boss!.hp + 1, false);
  tick(2);
  expect(level.portals.map(p => p.kind).sort(), 'forward and back as before').toEqual(
    expect.arrayContaining(['extract', 'next']),
  );
  expect(
    level.portals.some(p => p.kind === 'hall'),
    'no room gate',
  ).toBe(false);
  expect(isDoorLocked(activeTileGrid().world, level.hall!.door), 'the boss room door opens as before').toBe(false);
  expect(save.bossKills, 'the kill counts').toBe(kills + 1);
  expect(run.bosses, 'the boss is in the run').toContain(run.bld!.boss);
  expect(save.shortcut, 'the shortcut opens').toBe(tier + 1);
});

// ---- the way on from the boss area, and the start depth's gate ----
test('the hall has a gate onward once TITAN is down', () => {
  enterHallRun();
  run.area = { at: 'hall' };
  startStage();
  expect(
    level.portals.some(p => p.kind === 'next'),
    'no gate onward before TITAN is down',
  ).toBe(false);
  save.records.cleared = true;
  startStage();
  expect(level.portals.filter(p => p.kind === 'next').length, 'the gate onward once TITAN is down').toBe(1);
});

test('the onward gate leaves the boss area for the next depth', () => {
  enterHallRun();
  save.records.cleared = true;
  run.area = { at: 'hall' };
  startStage();
  const gate = level.portals.find(p => p.kind === 'next')!;
  tick(70); // PORTAL.armTime (1 s) with the player clear of the gate
  putOnTile(tileIndex(gate.x, gate.z));
  tick(2);
  expect(run.stage, 'the first stage of the next depth').toBe(firstStageOf(BOSS_AREA_START_TIER + 1));
  expect(run.area, 'the boss area is left').toBeUndefined();
  expect(run.bld, "the next depth's building").toBeTruthy();
});

test('the start depth stops at the boss area until TITAN is down', () => {
  goBase();
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [] };
  save.shortcut = 28;
  save.startTier = 28;
  save.records.cleared = false;
  clampStartTier();
  expect(save.startTier, 'no start past the gate before TITAN is down').toBe(BOSS_AREA_START_TIER);
  startRun(true);
  expect(run.startTier, 'the run starts at the boss area too').toBe(BOSS_AREA_START_TIER);
  goBase();
  save.records.cleared = true;
  save.startTier = 28;
  clampStartTier();
  expect(save.startTier, 'TITAN down: the shortcut is the limit again').toBe(28);
  expect(startTierMax(), 'and the limit is the shortcut').toBe(28);
});

test('dying below the boss area comes back to the hall', () => {
  enterHallRun();
  save.records.cleared = true;
  save.shortcut = 26;
  save.startTier = 26;
  startRun(true);
  endRun('dead');
  startRun(true);
  tick(2); // the supply chip picks closed
  expect(run.startTier, 'the last milestone below D27').toBe(BOSS_AREA_START_TIER);
  expect(run.area, 'the hall again').toEqual({ at: 'hall' });
  expect(run.bld, 'not a floor of a building').toBeUndefined();
});

test('boss area off: the start depth is not limited and the hall is not used', () => {
  devBossArea(false);
  goBase();
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [] };
  save.shortcut = 28;
  save.startTier = BOSS_AREA_START_TIER;
  expect(startTierMax(), 'the shortcut is the limit without the flag').toBe(28);
  startRun(true);
  tick(2); // the supply chip picks closed
  expect(run.startTier, 'the boss area depth as chosen').toBe(BOSS_AREA_START_TIER);
  expect(run.bld, 'a building, not the hall').toBeTruthy();
  expect(run.area, 'no boss area place').toBeUndefined();
});

// ---- the bot in the boss area: the gate it takes in the hall, and what it records in a room ----
test('hallGate: the first room not beaten yet', () => {
  enterHallRun();
  const gate = hallGate(level.portals, []);
  expect(gate?.kind, 'a room gate').toBe('room');
  expect(gate?.boss, 'the first room not beaten').toBe(BOSS_ROOM_ORDER[0]);
});

test('hallGate: the one room left after the other seven', () => {
  enterHallRun();
  const left = BOSS_ROOM_ORDER[BOSS_ROOM_ORDER.length - 1]!;
  expect(hallGate(level.portals, BOSS_ROOM_ORDER.slice(0, -1))?.boss, 'the room still to beat').toBe(left);
});

test('hallGate: the way out once all eight rooms are beaten', () => {
  enterHallRun();
  expect(hallGate(level.portals, BOSS_ROOM_ORDER)?.kind, 'the way out (TITAN has no gate yet)').toBe('extract');
});

test('hallGate: the way forward once it is open', () => {
  enterHallRun();
  const at = level.portals[0]!;
  makePortal(at.x, at.z, 0xffffff, 'next', '');
  expect(hallGate(level.portals, [])?.kind, 'the way forward comes first').toBe('next');
});

test('the bot records the room it is in, from entering it', () => {
  enterRoom();
  const bot = createBot(BOT_STYLES.rusher!);
  setBot(bot);
  try {
    tick(2);
  } finally {
    setBot(null);
  }
  expect(bot.stats.rooms.length, 'one room so far').toBe(1);
  const room = bot.stats.rooms[0]!;
  expect(room.boss, "the room's boss").toBe('crusher');
  expect(room.sec, 'some time in the room').toBeGreaterThan(0);
  expect(room.bossSec, 'the boss has not come yet').toBe(0);
});

test('the bot keeps off the other gates on its way to a terminal', () => {
  enterHallRun();
  const terminal = level.portals.find(p => p.kind === 'terminal')!;
  // a room it does not mean to take, on the straight way from the player to the terminal
  makePortal(terminal.x - T, terminal.z, 0xffffff, 'room', '', 'phantom');
  player.x = terminal.x - 2 * T;
  player.z = terminal.z;
  tick(70); // PORTAL.armTime (1 s) with the player clear of the gate
  const bot = createBot(BOT_STYLES.rusher!);
  setBot(bot);
  try {
    // (tick closes a screen, so the terminal's screen opening is where this stops)
    for (let i = 0; i < 1200 && state === 'play' && run.area?.at === 'hall'; i++) tick(1);
  } finally {
    setBot(null);
  }
  expect(run.area, 'still in the hall').toEqual({ at: 'hall' });
  expect(state, 'the terminal reached').not.toBe('play');
});

// ---- the bot's chips: the order a climber takes them in ----
// offers these chips, in this order, and returns the one the bot took
function chipTaken(styleName: string, offered: string[]): string {
  const list = el('#perkList');
  list.innerHTML = offered.map(id => `<button data-perk="${id}"></button>`).join('');
  let taken = '';
  list.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
    b.addEventListener('click', () => (taken = b.dataset.perk!));
  });
  el('#scrPerk').dataset.mode = '';
  setState('perk');
  const bot = createBot(BOT_STYLES[styleName]!);
  try {
    bot.step(1 / 60);
  } finally {
    goBase();
  }
  return taken;
}

test('climber takes the first chip of its order that is on offer', () => {
  expect(chipTaken('climber', ['rapid', 'overload', 'crit']), 'overload comes before rapid and crit').toBe('overload');
  expect(chipTaken('climber', ['magnet', 'crit', 'overload']), 'overload is further on in the offer').toBe('overload');
});

test('a style without chipOrder still takes the first chip', () => {
  expect(chipTaken('rusher', ['rapid', 'overload', 'crit']), 'the first one offered').toBe('rapid');
});

// a boss stage at `tier`, its gates made as the game makes them once the boss is down, and the terminal used
function bossStageBot(tier: number) {
  goBase();
  startRun();
  tick(2);
  run.stage = bossStageOf(tier);
  startStage();
  // (nothing on the floor to go for: only the gates matter here. The floor's enemies too: where the random numbers put
  // one near, the bot went for it first and the test failed now and then)
  query<Pickup>('pickup').forEach(p => (p.dead = true));
  enemies.forEach(e => (e.dead = true));
  makePortal(player.x + 5, player.z, 0xffffff, 'next', '');
  makePortal(player.x - 5, player.z, 0xffffff, 'extract', '');
  makeTerminal(player.x, player.z + 5, 0xffffff, '');
  const bot = createBot(BOT_STYLES.climber!);
  el('#perkList').innerHTML = '';
  el('#sellList').innerHTML = '';
  el('#scrPerk').dataset.mode = 'level';
  setState('perk');
  bot.step(1 / 60); // (the terminal: the bot marks it used and closes the screen)
  expect(state, 'back at play after the terminal').toBe('play');
  bot.step(1 / 60);
  return bot;
}

test('climber takes the way home after a milestone boss, and goes on after any other', () => {
  expect(bossStageBot(3).stats.doing, 'a milestone (DEPTH 4): home').toContain('gate extract');
  expect(bossStageBot(1).stats.doing, 'not a milestone (DEPTH 2): on').toContain('gate next');
});

// ---- the maps: the boss area's hall and rooms have the 2D page only ----
test('a boss room has no 3D page, even when the 3D map key is pressed', () => {
  enterRoom();
  tick(1);
  toggleMap3D();
  expect(map3dWanted(), 'the 3D page is not asked for').toBe(false);
  expect(map3d.on, 'nor turned on').toBe(false);
  tick(2);
  expect(el('#bigmap3d').hidden, 'the 3D canvas stays hidden').toBe(true);
  expect(map3dOpen(), 'the 3D page is not on screen').toBe(false);
});

test('a boss room: the 3D canvas stays hidden even with the big map open and its 3D page asked for', () => {
  enterRoom();
  tick(1);
  toggleMap();
  map3d.on = true; // (no key gets here: this is the frame's own check)
  tick(2);
  const hidden = el('#bigmap3d').hidden;
  map3d.on = false;
  toggleMap(); // close it for the next test
  expect(hidden).toBe(true);
});

test('a boss room: a tap cycles the 2D map and then closes, skipping the 3D page', () => {
  enterRoom();
  tick(1);
  toggleMap();
  expect(bigmap.hidden, 'the 2D map is open').toBe(false);
  expect(map3d.on).toBe(false);
  cycleMap();
  expect(bigmap.hidden, 'the big map is closed, not on a 3D page').toBe(true);
  expect(map3d.on).toBe(false);
});

test('a boss room: the PC hint does not name the 3D map key', () => {
  enterRoom();
  tick(1);
  toggleMap();
  expect(el('#mapHint').textContent).not.toContain(keyText('map3d', 0));
  toggleMap(); // close it for the next test
});

test('an ordinary building still gets the 3D page on the second tap', () => {
  enterBuilding();
  cycleMap();
  cycleMap();
  expect(map3dWanted(), 'the 3D page is on').toBe(true);
  cycleMap(); // closed for the next test
});

test('boss area off: a room placed by hand keeps the building, and its 3D page', () => {
  devBossArea(false);
  enterRoom();
  tick(1);
  cycleMap();
  cycleMap();
  expect(map3dWanted(), 'the 3D page is on, as in any building').toBe(true);
  cycleMap(); // closed for the next test
});

// ---- TITAN: the gate once the eight rooms are down, and its clear ----
test('allBossRoomsBeaten waits for the eighth room', () => {
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: BOSS_ROOM_ORDER.slice(0, -1) };
  expect(allBossRoomsBeaten(), 'seven rooms are not the eight').toBe(false);
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [...BOSS_ROOM_ORDER] };
  expect(allBossRoomsBeaten(), 'all eight rooms').toBe(true);
  save.records.bossArea = null;
  expect(allBossRoomsBeaten(), 'no boss area settled').toBe(false);
});

test('the hall has a gate to TITAN once the eight rooms are down', () => {
  enterHallRun(BOSS_ROOM_ORDER.slice(0, -1));
  expect(
    level.portals.some(p => p.kind === 'room' && p.boss === 'titan'),
    'no gate to TITAN before the eighth room',
  ).toBe(false);
  enterHallRun([...BOSS_ROOM_ORDER]);
  const rooms = level.portals.filter(p => p.kind === 'room');
  expect(rooms.length, 'the eight rooms and TITAN').toBe(9);
  expect(rooms.filter(p => p.boss === 'titan').length, 'one gate to TITAN').toBe(1);
});

test("TITAN's fall clears the boss area and opens the way on", () => {
  enterHallRun([...BOSS_ROOM_ORDER]);
  run.area = { at: 'room', boss: 'titan' };
  startStage();
  spawnBoss('titan');
  bossDown(boss!);
  tick(2);
  expect(save.records.cleared, 'the clear stays in the save').toBe(true);
  expect(bossAreaCleared(), 'the boss area is cleared').toBe(true);
  expect(save.shortcut, 'the depth after the boss area is open').toBe(BOSS_AREA_START_TIER + 1);
  expect(
    level.portals.map(p => p.kind),
    'only the gate back to the hall',
  ).toEqual(['hall']);
  expect(el('#toast').textContent, 'the first time says the sectors go on').toBe(t('boss.titanCleared'));
  const stored = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}');
  expect(stored.records.cleared, 'the clear is in the stored save at once').toBe(true);
  expect(stored.suspend.run.bld.beaten, 'the checkpoint has TITAN down').toBe(true);
});

test('TITAN down again offers only the way back to the hall', () => {
  enterHallRun([...BOSS_ROOM_ORDER]);
  save.records.cleared = true;
  run.area = { at: 'room', boss: 'titan' };
  startStage();
  spawnBoss('titan');
  bossDown(boss!);
  expect(el('#toast').textContent, 'not the first-time message, nor a choice of gates').toBe(t('boss.toHall'));
  expect(lying('chip'), 'no chip the second time').toBe(0);
  expect(lying('kit'), 'no kit the second time').toBe(0);
  expect(lying('weapon'), 'no weapon the second time').toBe(0);
  expect(lying('bit'), 'its bits').toBeGreaterThan(0);
});

test('the way to TITAN opens only the first time the eighth room falls', () => {
  const left = BOSS_ROOM_ORDER[BOSS_ROOM_ORDER.length - 1]!;
  enterHallRun(BOSS_ROOM_ORDER.slice(0, -1));
  devSeed(1234);
  enterBossRoom(left);
  beatRoomBoss();
  expect(el('#toast').textContent, 'the eighth room down: TITAN is open').toBe(t('boss.titanOpen'));
  el('#toast').textContent = ''; // cleared, so a toast shown again would be seen
  returnToHall();
  enterBossRoom(left);
  beatRoomBoss();
  expect(el('#toast').textContent, 'no second time').not.toBe(t('boss.titanOpen'));
});

test('boss area off: the TITAN gate stays out of the run', () => {
  devBossArea(false);
  goBase();
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [...BOSS_ROOM_ORDER] };
  save.shortcut = BOSS_AREA_START_TIER;
  save.startTier = BOSS_AREA_START_TIER;
  expect(allBossRoomsBeaten(), 'the save has all eight rooms').toBe(true);
  startRun(true);
  tick(2);
  expect(run.bld, 'the building is there as before').toBeTruthy();
  expect(level.floor, 'a floor of it').toBeGreaterThanOrEqual(0);
  expect(run.area, 'no boss area place').toBeUndefined();
  expect(
    level.portals.filter(p => p.kind === 'room' || p.kind === 'hall'),
    'no gates to the rooms or TITAN',
  ).toEqual([]);
});

// ---- a room's boss health: only the health is cut, the attacks and the speed stay ----
test("a room's boss has the share of the health of the same depth's boss", () => {
  enterRoom();
  spawnBoss('crusher');
  expect(boss!.hp, "the crusher's health").toBeCloseTo(BOSS_META.crusher.hp * bossDifficulty() * bossHpMul());
});

test("a room's boss keeps the attack damage of the same depth's boss", () => {
  enterRoom();
  spawnBoss('crusher');
  const hp = boss!.hp,
    dmg = boss!.dmg,
    roomMul = bossHpMul();
  goBase();
  startPractice('crusher', BOSS_AREA_START_TIER);
  tick(10);
  if (!boss) spawnBoss('crusher');
  expect(boss!.dmg, 'the same damage').toBeCloseTo(dmg);
  expect(boss!.hp, "the room's health without the share").toBeCloseTo(hp / roomMul);
});

test('boss area off: a room placed by hand keeps the whole health', () => {
  devBossArea(false);
  startPractice('crusher', BOSS_AREA_START_TIER);
  run.area = { at: 'room', boss: 'crusher' };
  if (!boss) spawnBoss('crusher');
  expect(bossHpMul(), 'no share').toBe(1);
  expect(boss!.hp, 'the whole health').toBeCloseTo(BOSS_META.crusher.hp * bossDifficulty());
});

test('bossHpMul: TITAN keeps its whole health', () => {
  enterHallRun();
  run.area = { at: 'room', boss: 'titan' };
  expect(bossHpMul(), 'no share for TITAN').toBe(1);
  spawnBoss('titan');
  expect(boss!.hp, "TITAN's health").toBeCloseTo(BOSS_META.titan.hp * bossDifficulty());
});

// ---- the labels and events of the boss area: they follow the place the player is in ----
const eventParams = (name: string, key: string) => {
  const events = TRACK_LOG.filter(e => e.name === name);
  return events[events.length - 1]!.params[key];
};

test('the base names the best depth as a depth, not as the hall', () => {
  enterHallRun();
  goBase();
  const label = stageLabel(firstStageOf(BOSS_AREA_START_TIER));
  expect(label, 'the hall is not named on the base').not.toBe(t('boss.hall'));
  expect(label.startsWith('D25 '), 'the depth is').toBe(true);
});

test('a dive suspended in the hall or a room names its place on the base', () => {
  enterHallRun();
  suspendRun();
  expect(el('#suspendBox').textContent, 'the hall').toContain(t('boss.hall'));
  expect(el('#suspendBox').textContent, 'the hall is no sector').toContain(t('boss.hallPlace'));
  resumeRun();
  tick(2);
  expect(enterBossRoom('crusher'), 'into the room').toBe(true);
  suspendRun();
  expect(el('#suspendBox').textContent, "the room's sector").toContain(bossRoomBiome('crusher').name);
});

test('the hall and a room name their own place', () => {
  enterHallRun();
  expect(placeName(), 'the hall').toBe(t('boss.hallPlace'));
  enterRoom();
  expect(placeName(), "the room's sector").toBe(bossRoomBiome('crusher').name);
});

test('level_end in the hall matches its level_start', () => {
  TRACK_LOG.length = 0;
  enterHallRun();
  endRun('extract');
  ['stage', 'stage_type', 'stage_role'].forEach(key =>
    expect(eventParams('level_end', key), key).toBe(eventParams('level_start', key)),
  );
});

test('level_end in a room matches its level_start', () => {
  TRACK_LOG.length = 0;
  enterRoom();
  endRun('extract');
  ['stage', 'stage_type', 'stage_role'].forEach(key =>
    expect(eventParams('level_end', key), key).toBe(eventParams('level_start', key)),
  );
});

test('coming back to the hall sends no level_start', () => {
  TRACK_LOG.length = 0;
  enterHallRun();
  const starts = () => TRACK_LOG.filter(e => e.name === 'level_start').length,
    inHall = starts();
  expect(enterBossRoom('crusher'), 'into the room').toBe(true);
  expect(starts(), 'the room is a level of its own').toBe(inHall + 1);
  expect(returnToHall(), 'back to the hall').toBe(true);
  expect(starts(), 'the hall is not a new level').toBe(inHall + 1);
});

test('boss area off: the labels and the events stay', () => {
  devBossArea(false);
  goBase();
  save.records.bossArea = { tier: BOSS_AREA_START_TIER, beaten: [] };
  save.shortcut = BOSS_AREA_START_TIER;
  save.startTier = BOSS_AREA_START_TIER;
  startRun(true);
  tick(2);
  expect(stageLabel(run.stage).startsWith('D25 '), 'a depth, not the hall').toBe(true);
  TRACK_LOG.length = 0;
  endRun('extract');
  expect(eventParams('level_end', 'stage_type'), "the depth's sector").toBe(stageInfo(run.stage).biome.code);
});

// ---- the deepest place: the sectors run together ----
test("the hall and TITAN's room are drawn with the sectors run together", () => {
  enterHallRun([...BOSS_ROOM_ORDER]);
  expect(level.biome.code, 'the hall').toBe('MIX');
  expect(enterBossRoom('titan'), 'into the room').toBe(true);
  expect(level.biome.code, "TITAN's room").toBe('MIX');
  expect(level.biome.name, "nobody's sector").toBe(t('boss.hallPlace'));
  expect(level.biome.gen, "the city's plan").toBe(BIOMES.find(b => b.code === 'CITY')!.gen);
  const look = lookOf(level.biome)!;
  expect(look.wallPatches?.length, 'all eight sectors').toBe(BOSS_ROOM_ORDER.length);
  expect(look.ceilingPatches?.length, 'their ceilings too').toBe(BOSS_ROOM_ORDER.length);
});

test('boss area off: a sector is drawn as its own', () => {
  devBossArea(false);
  expect(lookOf(BIOMES.find(b => b.code === 'CITY')!)?.wallPatches, 'the city as it is').toBeUndefined();
});

// ---- the climber between dives ----
test('between dives the two strongest weapons go on, and none is kept twice', () => {
  goBase();
  const held = { id: 'pistol', r: 2, basic: false, plus: 10, opts: [] },
    moved = { id: 'pistol', r: 2, basic: false, plus: 40, opts: [] },
    weak = { id: 'pistol', r: 0, basic: false, plus: 1, opts: [] },
    strong = { id: 'pistol', r: 2, basic: false, plus: 80, opts: [] };
  save.loadout = [held, moved];
  save.stash = [weak, strong];
  equipBestWeapons();
  expect(save.loadout, 'the strongest first').toEqual([strong, moved]);
  expect(save.stash.length, 'the rest in the stash').toBe(2);
  expect(save.stash, 'nothing held is in the stash').not.toContain(moved);
});

test('#bot-climber keeps a save of its own, only on the dev server', () => {
  expect(saveKeyFor('#bot-climber', true)).toBe(`${SAVE_KEY}-climber`);
  expect(saveKeyFor('#bot-climber-new', true)).toBe(`${SAVE_KEY}-climber`);
  expect(saveKeyFor('#bot-climber', false)).toBe(SAVE_KEY);
  expect(saveKeyFor('#bot-explorer', true)).toBe(SAVE_KEY);
});

// ---- the climber and TITAN ----
test('hallGate: the kind that fights TITAN takes its gate after the eight rooms', () => {
  enterHallRun([...BOSS_ROOM_ORDER]);
  expect(hallGate(level.portals, BOSS_ROOM_ORDER, true)?.boss, 'TITAN').toBe('titan');
  expect(hallGate(level.portals, BOSS_ROOM_ORDER)?.kind, 'the others go home').toBe('extract');
  expect(hallGate(level.portals, [], true)?.boss, 'the rooms first').not.toBe('titan');
});

test('the bot playing: a lost mouse lock does not pause, without it it does', () => {
  enterHallRun();
  setBot(createBot(BOT_STYLES.climber!));
  INPUT.pause();
  expect(state, 'still playing').toBe('play');
  setBot(null);
  INPUT.pause();
  expect(state, 'paused').toBe('pause');
  el('#btnResume')?.click();
});
