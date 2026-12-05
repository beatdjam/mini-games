// The boss's ground behind the seawall (SB-120): the mech drops off the seawall onto level ground, walks on to the
// battery's three parts, and shooting them down runs M1 to its cleared result. Walked and shot with inputs.
import { expect, test } from 'vitest';
import { MAGAZINE_ASSAULT_TUNE } from '../../src/data/battery.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import { TARGET_HP, TARGET_SIZE } from '../../src/data/props.ts';
import { M1_SECTORS, SECTOR_TUNE } from '../../src/data/sectors.ts';
import { INFANTRY_TUNE, MECH_TUNE } from '../../src/data/tune.ts';
import type { TargetPlace } from '../../src/data/types.ts';
import { rectDistance } from '../../src/logic/collide.ts';
import {
  assaultPressure,
  fortressBlast,
  sendToScript,
  step,
  type GameInput,
  type GameModel,
} from '../../src/logic/game.ts';
import { hudModel } from '../../src/logic/hud.ts';
import type { Soldier } from '../../src/logic/crowd.ts';
import { newPlayGame } from './playGame.ts';
import { validateMapForMission } from '../../src/logic/mapCheck.ts';

const DT = 1 / 60;
const PARTS = ['main-gun-1', 'main-gun-2', 'magazine'];
const SEAWALL_BACK = -75; // the seawall's landward face (z)
const ARRIVE = 0.6; // a waypoint counts as reached within this (m)
const REACH = 4; // the mech's middle this near a part's edge is "at" the part (m)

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

// The hand map without its mines, so a walk does not set one off.
function newBatteryGame(): GameModel {
  const game = newPlayGame({ ...M1B_HAND, mines: [] });
  game.mech.yaw = 0;
  return game;
}

// Puts every sector before the magazine at stable, so the magazine is the front and its door may open (SB-2394).
function setMagazineFront(game: GameModel): void {
  const index = M1_SECTORS.findIndex(entry => entry.id === 'magazine');
  for (let i = 0; i < index; i++) game.sectors!.phase[i] = 'stable';
}

function part(id: string): TargetPlace {
  const place = M1B_HAND.targets.find(target => target.id === id);
  if (!place) throw new Error(`the hand map has no ${id}`);
  return place;
}

// Walks forward, facing the waypoint each frame, until the mech's middle is within ARRIVE of it. The armour is filled
// each frame: the walk is about the ground, and the yard's new waves (SB-1840) would otherwise shoot the mech down on
// the way.
function walkTo(game: GameModel, x: number, z: number): void {
  for (let i = 0; i < 1200; i++) {
    const dx = x - game.mech.x;
    const dz = z - game.mech.z;
    if (Math.hypot(dx, dz) < ARRIVE) return;
    game.mech.yaw = Math.atan2(-dx, -dz);
    game.armor = MECH_TUNE.armor;
    step(game, { ...idle, moveZ: 1 }, DT);
  }
  throw new Error(`the mech did not reach (${x}, ${z}); it stands at (${game.mech.x}, ${game.mech.z})`);
}

function distanceToPart(game: GameModel, id: string): number {
  const place = part(id);
  const size = TARGET_SIZE[place.kind];
  const rect = { x: place.x, z: place.z, halfW: size.w / 2, halfD: size.d / 2, yaw: place.yaw };
  return rectDistance(rect, game.mech.x, game.mech.z);
}

// Fires with the camera's line through the middle of a target's box, until it is down (the shots take time to fly).
function shootDown(game: GameModel, id: string): void {
  const target = game.targets.find(item => item.id === id);
  if (!target) throw new Error(`the game has no ${id}`);
  const chest = { x: game.mech.x, y: game.mech.y + MECH_TUNE.chestHeight, z: game.mech.z };
  const cx = (target.box.minX + target.box.maxX) / 2;
  const cy = (target.box.minY + target.box.maxY) / 2;
  const cz = (target.box.minZ + target.box.maxZ) / 2;
  const length = Math.hypot(cx - chest.x, cy - chest.y, cz - chest.z);
  const aim = {
    ox: chest.x,
    oy: chest.y,
    oz: chest.z,
    dx: (cx - chest.x) / length,
    dy: (cy - chest.y) / length,
    dz: (cz - chest.z) / length,
  };
  for (let i = 0; i < 1200 && target.hp > 0; i++) step(game, { ...idle, fire: true, aim }, DT);
  expect(target.hp, id).toBe(0);
}

// Fires at a target for a while without expecting it to fall, so a shot that must not hurt it can be read.
function shootFor(game: GameModel, id: string, frames: number): void {
  const target = game.targets.find(item => item.id === id);
  if (!target) throw new Error(`the game has no ${id}`);
  const chest = { x: game.mech.x, y: game.mech.y + MECH_TUNE.chestHeight, z: game.mech.z };
  const cx = (target.box.minX + target.box.maxX) / 2;
  const cy = (target.box.minY + target.box.maxY) / 2;
  const cz = (target.box.minZ + target.box.maxZ) / 2;
  const length = Math.hypot(cx - chest.x, cy - chest.y, cz - chest.z);
  const aim = {
    ox: chest.x,
    oy: chest.y,
    oz: chest.z,
    dx: (cx - chest.x) / length,
    dy: (cy - chest.y) / length,
    dz: (cz - chest.z) / length,
  };
  for (let i = 0; i < frames; i++) step(game, { ...idle, fire: true, aim }, DT);
}

// Breaks both main guns and tells the script, as their shots do: the magazine's shutter opens on the next step (SB-2312).
function breakMainGuns(game: GameModel): void {
  for (const id of ['main-gun-1', 'main-gun-2']) {
    const target = game.targets.find(item => item.id === id);
    if (!target) throw new Error(`the hand map has no ${id}`);
    target.hp = 0;
    sendToScript(game, { kind: 'destroyed', target: id });
  }
}

function soldierAt(x: number, z: number): Soldier {
  return {
    x,
    z,
    yaw: 0,
    alive: true,
    deadT: 0,
    phase: 0,
    squad: 0,
    fallAt: null,
    waited: false,
    post: null,
    hp: INFANTRY_TUNE.hp,
    targetedT: 0,
    assaulting: false,
    assaultDone: false,
    back: null,
  };
}

test('the hand map holds M1’s guns and magazine, and the check finds no violation without leaving them out', () => {
  for (const id of PARTS) expect(M1B_HAND.targets.map(target => target.id)).toContain(id);
  expect(M1.targets).toEqual(expect.arrayContaining(PARTS));
  const violations = validateMapForMission(M1B_HAND, M1, {
    waves: ['beach-mortar', 'shelling', 'yard-1', 'yard-2', 'yard-3', 'warden', 'warden-adds', 'battery'],
  });
  expect(violations).toEqual([]);
});

test('the battery’s parts stand landward of the seawall’s back face, with the bounds reaching past them', () => {
  for (const id of PARTS) {
    const place = part(id);
    const size = TARGET_SIZE[place.kind];
    expect(place.z + size.d / 2, id).toBeLessThan(SEAWALL_BACK);
    expect(place.z - size.d / 2, id).toBeGreaterThan(M1B_HAND.bounds.minZ + MECH_TUNE.radius * 2);
  }
});

test('from the field past the fallen land gate the mech walks round the cover to every part of the battery', () => {
  const game = newBatteryGame();
  // the land gate is shut until the charge blows it (SB-1860); this test reads the ground from the field on
  game.mech.x = 0;
  game.mech.z = -140;
  walkTo(game, -30, -175);
  walkTo(game, -40, -225);
  expect(distanceToPart(game, 'main-gun-1')).toBeLessThanOrEqual(REACH);
  walkTo(game, 0, -225);
  walkTo(game, 40, -225);
  expect(distanceToPart(game, 'main-gun-2')).toBeLessThanOrEqual(REACH);
  walkTo(game, 0, -230);
  walkTo(game, 0, -243);
  expect(distanceToPart(game, 'magazine')).toBeLessThanOrEqual(REACH);
  expect(game.mech.y).toBe(0);
});

test('M1 clears: through the gates, both guns down, then the magazine', () => {
  const game = newBatteryGame();
  // cp1 and the 10 s after it, as the sortie goes (the fortress gate does not wait for anything)
  sendToScript(game, { kind: 'enter', area: 'b-line' });
  for (const id of ['pillbox-1', 'pillbox-2']) {
    const target = game.targets.find(item => item.id === id);
    if (!target) throw new Error(`the hand map has no ${id}`);
    target.hp = 0;
    sendToScript(game, { kind: 'destroyed', target: id });
  }
  for (let i = 0; i < 600; i++) step(game, idle, DT);
  game.mech.x = 0;
  game.mech.z = -55;
  for (let i = 0; i < 600 && !game.script.entered.includes('fortress-gate'); i++) {
    step(game, { ...idle, moveZ: 1 }, DT);
  }
  expect(game.script.entered).toContain('fortress-gate');
  expect(game.script.objective).toBe('stop-fortress-gun');
  // the charge in the land wall blows (SB-1860): the walls come down, the battery's wave starts and the count of its main
  // guns is taken. The cutscene is skipped so the shots below have the controls.
  sendToScript(game, { kind: 'wardenDown' });
  fortressBlast(game);
  sendToScript(game, { kind: 'skip' });
  expect(game.script.objective).toBe('silence-battery');
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -140;
  step(game, idle, DT);
  expect(game.script.entered).toContain('fortress-out');
  expect(game.script.objective).toBe('silence-battery');
  // the line has reached the magazine: its door opens when both guns fall (SB-2394). The trickle is left out so the test
  // reads the flow, not the infantry's fight with it.
  setMagazineFront(game);
  game.trickle = null;
  // the shots are fired from the field before the guns
  game.mech.x = -30;
  game.mech.z = -200;
  shootDown(game, 'main-gun-1');
  expect(game.script.objective).toBe('silence-battery');
  game.mech.x = 30;
  game.mech.z = -200;
  shootDown(game, 'main-gun-2');
  expect(game.script.destroyed).toEqual(expect.arrayContaining(['main-gun-1', 'main-gun-2']));
  // both guns down opens the magazine's door: the objective is to cover the rush, not to shoot the magazine (SB-2312)
  expect(game.script.objective).toBe('cover-assault');
  expect(game.cleared).toBe(false);
  const magazine = game.targets.find(item => item.id === 'magazine');
  if (!magazine) throw new Error('the hand map has no magazine');
  // the opened shutter no longer lets a shot hurt the magazine
  game.mech.x = 0;
  game.mech.z = -230;
  shootFor(game, 'magazine', 90);
  expect(magazine.hp).toBe(TARGET_HP.magazine);
  // the infantry is at the sea side of the door, as the line that took the field would be; the shells and the trickle are
  // left out so the test reads the flow, not the fight
  game.battleTune = { ...game.battleTune, shellEvery: 0 };
  game.barrages = [];
  game.shells = [];
  game.battle.crowd.soldiers = [];
  for (let i = 0; i < MAGAZINE_ASSAULT_TUNE.need + 2; i++) {
    game.battle.crowd.soldiers.push(
      soldierAt((i % 5) * 0.6 - 1.2, MAGAZINE_ASSAULT_TUNE.doorZ + MAGAZINE_ASSAULT_TUNE.exitBack),
    );
  }
  // the charges are set, the fuse burns and the magazine blows
  for (let i = 0; i < 7200 && !game.cleared; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(game.assault.planted).toBeGreaterThanOrEqual(MAGAZINE_ASSAULT_TUNE.need);
  expect(magazine.hp).toBe(0);
  expect(game.script.ended).toBe('cleared');
  expect(game.cleared).toBe(true);
});

test('the magazine’s door waits for the front and opens on the frame the front reaches it (SB-2394)', () => {
  const game = newBatteryGame();
  game.trickle = null;
  // the line has not reached the magazine yet
  game.sectors!.phase.fill('idle');
  game.mech.x = -30;
  game.mech.y = 0;
  game.mech.z = -200;
  shootDown(game, 'main-gun-1');
  game.mech.x = 30;
  game.mech.z = -200;
  shootDown(game, 'main-gun-2');
  // both guns are down, but the door stays shut and its cue waits for the front
  expect(game.shutters.find(entry => entry.target === 'magazine')?.open).toBe(false);
  expect(game.assault.active).toBe(false);
  expect(game.script.fired['shutter']).toBeUndefined();
  // the last sector before the magazine is still fighting its counterattack: it becomes stable this frame, and the door
  // opens on that same frame
  const index = M1_SECTORS.findIndex(entry => entry.id === 'magazine');
  for (let i = 0; i < index - 1; i++) game.sectors!.phase[i] = 'stable';
  game.sectors!.phase[index - 1] = 'counter';
  game.sectors!.counterLeft[index - 1] = 0;
  game.sectors!.counterIds[index - 1] = [];
  step(game, idle, DT);
  expect(game.sectors!.phase[index - 1]).toBe('stable');
  expect(game.shutters.find(entry => entry.target === 'magazine')?.open).toBe(true);
  expect(game.events.some(event => event.kind === 'shutterOpen' && event.target === 'magazine')).toBe(true);
  expect(game.assault.active).toBe(true);
  expect(game.script.fired['shutter']).toBeTypeOf('number');
});

test('only insideMax soldiers are inside the magazine at once (SB-2394)', () => {
  const game = newBatteryGame();
  setMagazineFront(game);
  game.trickle = null;
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  game.battleTune = { ...game.battleTune, allyWaves: 0 };
  const index = M1_SECTORS.findIndex(entry => entry.id === 'magazine');
  game.sectors!.phase[index] = 'advancing';
  game.battle.crowd.soldiers = [];
  const extras = MAGAZINE_ASSAULT_TUNE.insideMax + 4;
  for (let i = 0; i < extras; i++) {
    const near = i < MAGAZINE_ASSAULT_TUNE.insideMax;
    game.battle.crowd.soldiers.push(
      soldierAt(
        near ? 0 : (i - extras / 2) * 0.6,
        MAGAZINE_ASSAULT_TUNE.doorZ + (near ? 1 : MAGAZINE_ASSAULT_TUNE.enterRange + 2),
      ),
    );
  }
  breakMainGuns(game);
  step(game, idle, DT);
  expect(game.assault.active).toBe(true);
  expect(game.assault.inside).toHaveLength(MAGAZINE_ASSAULT_TUNE.insideMax);
  // the rest wait just outside enterRange
  for (const soldier of game.battle.crowd.soldiers) {
    if (!soldier.alive) continue;
    const dist = Math.hypot(soldier.x - MAGAZINE_ASSAULT_TUNE.doorX, soldier.z - MAGAZINE_ASSAULT_TUNE.doorZ);
    expect(dist).toBeGreaterThan(MAGAZINE_ASSAULT_TUNE.enterRange);
  }
  // one comes out and the next goes in, never more than insideMax inside
  let sawFull = false;
  for (let i = 0; i < Math.ceil(MAGAZINE_ASSAULT_TUNE.plantSec / DT) + 10; i++) {
    step(game, idle, DT);
    expect(game.assault.inside.length).toBeLessThanOrEqual(MAGAZINE_ASSAULT_TUNE.insideMax);
    if (game.assault.inside.length === MAGAZINE_ASSAULT_TUNE.insideMax) sawFull = true;
  }
  expect(sawFull).toBe(true);
});

test('the charges take about the aimed 20 to 30 seconds from the door’s opening (SB-2394)', () => {
  const game = newBatteryGame();
  setMagazineFront(game);
  game.trickle = null;
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  game.battleTune = { ...game.battleTune, allyWaves: 0 };
  const index = M1_SECTORS.findIndex(entry => entry.id === 'magazine');
  game.sectors!.phase[index] = 'advancing';
  game.battle.crowd.soldiers = [];
  // the soldiers come in from the sea side, as the return point does
  const startZ = MAGAZINE_ASSAULT_TUNE.doorZ + MAGAZINE_ASSAULT_TUNE.exitBack + 10;
  for (let i = 0; i < MAGAZINE_ASSAULT_TUNE.need; i++) {
    game.battle.crowd.soldiers.push(soldierAt((i % 5) * 0.6 - 1.2, startZ));
  }
  breakMainGuns(game);
  let opened: number | null = null;
  let fuse: number | null = null;
  for (let i = 0; i < 60 * 60 && fuse === null; i++) {
    step(game, idle, DT);
    if (opened === null && game.assault.active) opened = game.time;
    if (game.assault.fuseLeft !== null) fuse = game.time;
  }
  expect(opened).not.toBeNull();
  expect(fuse).not.toBeNull();
  const seconds = (fuse ?? 0) - (opened ?? 0);
  expect(seconds).toBeGreaterThanOrEqual(20);
  expect(seconds).toBeLessThanOrEqual(30);
});

test('a soldier at the door sets a charge, then runs back out to the sea side (SB-2312)', () => {
  const game = newBatteryGame();
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  game.battleTune = { ...game.battleTune, allyWaves: 0 };
  setMagazineFront(game);
  breakMainGuns(game);
  const soldier = soldierAt(MAGAZINE_ASSAULT_TUNE.doorX, MAGAZINE_ASSAULT_TUNE.doorZ + 1);
  game.battle.crowd.soldiers = [soldier];
  // the first step opens the door and the soldier goes in
  step(game, idle, DT);
  expect(game.assault.active).toBe(true);
  expect(game.assault.inside).toHaveLength(1);
  expect(game.battle.crowd.soldiers).toHaveLength(0);
  // it stays inside for plantSec, then the charge is set and it comes back out running seaward
  for (let i = 0; i < Math.ceil(MAGAZINE_ASSAULT_TUNE.plantSec / DT) + 6; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(game.assault.planted).toBe(1);
  expect(game.assault.inside).toHaveLength(0);
  expect(soldier.back).not.toBeNull();
  expect(soldier.z).toBeGreaterThan(MAGAZINE_ASSAULT_TUNE.doorZ);
  // it runs all the way out and does not go back in for another charge
  for (let i = 0; i < 600 && soldier.back !== null; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(soldier.back).toBeNull();
  expect(soldier.z).toBeGreaterThanOrEqual(
    MAGAZINE_ASSAULT_TUNE.doorZ + MAGAZINE_ASSAULT_TUNE.exitBack - MAGAZINE_ASSAULT_TUNE.enterRange,
  );
  // it goes about its post and never runs in for a second charge
  for (let i = 0; i < 900; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(game.assault.planted).toBe(1);
  expect(game.assault.inside).toHaveLength(0);
});

test('enough charges light the fuse, and no more soldiers go in after that (SB-2312)', () => {
  const game = newBatteryGame();
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  const count = MAGAZINE_ASSAULT_TUNE.need + 2;
  game.battle.crowd.soldiers = [];
  for (let i = 0; i < count; i++) {
    game.battle.crowd.soldiers.push(
      soldierAt((i % 5) * 0.6 - 1.2, MAGAZINE_ASSAULT_TUNE.doorZ + 1 + Math.floor(i / 5) * 0.6),
    );
  }
  setMagazineFront(game);
  breakMainGuns(game);
  const plantingFrames =
    Math.ceil(((MAGAZINE_ASSAULT_TUNE.need / MAGAZINE_ASSAULT_TUNE.insideMax) * MAGAZINE_ASSAULT_TUNE.plantSec) / DT) +
    120;
  for (let i = 0; i < plantingFrames && game.assault.planted < MAGAZINE_ASSAULT_TUNE.need; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(game.assault.planted).toBe(MAGAZINE_ASSAULT_TUNE.need);
  expect(game.assault.fuseLeft).not.toBeNull();
  expect(game.assault.fuseLeft).toBeLessThanOrEqual(MAGAZINE_ASSAULT_TUNE.fuseSec);
  // anyone still inside when the last charge lights the fuse is sent out without another charge
  for (let i = 0; i < 3; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(game.assault.inside).toHaveLength(0);
  expect(game.script.fired['assault-half']).toBeTypeOf('number');
  expect(game.script.fired['assault-clear']).toBeTypeOf('number');
  // the fuse burns with no more charges set
  const fuse = game.assault.fuseLeft ?? 0;
  for (let i = 0; i < 60; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(game.assault.planted).toBe(MAGAZINE_ASSAULT_TUNE.need);
  expect(game.assault.inside).toHaveLength(0);
  expect(game.assault.fuseLeft ?? 0).toBeLessThan(fuse);
});

test('the fuse blows the magazine, and the soldiers in the blast fall while those out of it live (SB-2312)', () => {
  const game = newBatteryGame();
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  setMagazineFront(game);
  breakMainGuns(game);
  step(game, idle, DT);
  const magazine = game.targets.find(item => item.id === 'magazine');
  if (!magazine) throw new Error('the hand map has no magazine');
  // the fuse is nearly out: one soldier at the door and one out past the blast
  game.assault.fuseLeft = 0.001;
  const near = soldierAt(MAGAZINE_ASSAULT_TUNE.doorX, MAGAZINE_ASSAULT_TUNE.doorZ);
  const far = soldierAt(
    MAGAZINE_ASSAULT_TUNE.doorX,
    MAGAZINE_ASSAULT_TUNE.doorZ + MAGAZINE_ASSAULT_TUNE.blastRadius + 5,
  );
  game.battle.crowd.soldiers = [near, far];
  const fallenBefore = game.battle.crowd.fallen;
  step(game, idle, DT);
  expect(magazine.hp).toBe(0);
  expect(near.alive).toBe(false);
  expect(far.alive).toBe(true);
  expect(game.battle.crowd.fallen).toBe(fallenBefore + 1);
  expect(game.script.fired['win']).toBeTypeOf('number');
  expect(game.script.ended).toBe('cleared');
});

test('the objective counts the charges, then counts the fuse down (SB-2312)', () => {
  const game = newBatteryGame();
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  setMagazineFront(game);
  breakMainGuns(game);
  step(game, idle, DT);
  game.assault.planted = Math.ceil(MAGAZINE_ASSAULT_TUNE.need / 2);
  expect(hudModel(game).objective).toEqual({
    key: 'obj.cover-assault',
    count: {
      done: Math.ceil(MAGAZINE_ASSAULT_TUNE.need / 2),
      total: MAGAZINE_ASSAULT_TUNE.need,
      label: 'hud.assault-planted',
    },
  });
  game.assault.fuseLeft = 4.2;
  expect(hudModel(game).objective).toEqual({ key: 'obj.assault-clear', count: null, time: '0:05' });
});

test('a wiped-out line is made up and the assault goes on (SB-2312)', () => {
  const game = newBatteryGame();
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  setMagazineFront(game);
  breakMainGuns(game);
  step(game, idle, DT);
  expect(game.assault.active).toBe(true);
  // every soldier is down: the refill puts a wave out from the sea side
  for (const soldier of game.battle.crowd.soldiers) {
    soldier.alive = false;
    soldier.deadT = 0;
  }
  game.reserve = 30;
  step(game, idle, DT);
  expect(game.battle.crowd.soldiers.some(soldier => soldier.alive)).toBe(true);
  // the refilled soldiers join the assault and a charge is set
  for (let i = 0; i < 900 && game.assault.planted === 0; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(game.assault.planted).toBeGreaterThan(0);
});

test('the magazine’s trickle is pressed while the infantry assault it (SB-2312)', () => {
  const game = newBatteryGame();
  const index = M1_SECTORS.findIndex(entry => entry.id === 'magazine');
  game.sectors!.phase.fill('stable');
  game.sectors!.phase[index] = 'advancing';
  // no assault yet: no pressure
  expect(assaultPressure(game)).toBeNull();
  game.assault.active = true;
  expect(assaultPressure(game)).toEqual({
    sector: index,
    intervalMul: MAGAZINE_ASSAULT_TUNE.intervalMul,
    extraBudget: MAGAZINE_ASSAULT_TUNE.extraBudget,
  });
  // once the magazine is down the pressure is gone
  const magazine = game.targets.find(target => target.id === 'magazine');
  if (!magazine) throw new Error('the hand map has no magazine');
  magazine.hp = 0;
  expect(assaultPressure(game)).toBeNull();
  // the sector's budget runs past its own while the pressure stands
  magazine.hp = TARGET_HP.magazine;
  game.trickle!.spent[index] = M1_SECTORS[index].budget;
  game.trickle!.t = 0;
  // the mech stands in the field before the magazine, on the land side of the fortress like the band (SB-2331)
  game.mech.z = M1_SECTORS[index].seaZ;
  // a frame whose tries all miss waits retryT, so give it a few seconds
  for (let i = 0; i < 300 && game.trickle!.spent[index] <= M1_SECTORS[index].budget; i++) step(game, idle, DT);
  expect(game.trickle!.spent[index]).toBeGreaterThan(M1_SECTORS[index].budget);
});

test('an assault whose soldiers are all down gets a wave from the reserve to carry it on (SB-2312)', () => {
  const game = newBatteryGame();
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -230;
  game.battleTune = { ...game.battleTune, allyWaves: 0 };
  setMagazineFront(game);
  breakMainGuns(game);
  const fallen = soldierAt(MAGAZINE_ASSAULT_TUNE.doorX, MAGAZINE_ASSAULT_TUNE.doorZ + 20);
  fallen.alive = false;
  game.battle.crowd.soldiers = [fallen];
  game.reserve = SECTOR_TUNE.refill;
  step(game, idle, DT);
  expect(game.assault.active).toBe(true);
  expect(game.battle.crowd.soldiers.filter(soldier => soldier.alive).length).toBeGreaterThan(0);
  expect(game.reserve).toBe(0);
});
