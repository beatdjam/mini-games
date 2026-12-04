// The boss's ground behind the seawall (SB-120): the mech drops off the seawall onto level ground, walks on to the
// battery's three parts, and shooting them down runs M1 to its cleared result. Walked and shot with inputs.
import { expect, test } from 'vitest';
import { MAGAZINE_CHARGE_POINT, MAGAZINE_CHARGE_TUNE } from '../../src/data/charge.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import { TARGET_HP, TARGET_SIZE } from '../../src/data/props.ts';
import { M1_SECTORS } from '../../src/data/sectors.ts';
import { MECH_TUNE } from '../../src/data/tune.ts';
import type { TargetPlace } from '../../src/data/types.ts';
import { rectDistance } from '../../src/logic/collide.ts';
import { magazinePressure, sendToScript, step, type GameInput, type GameModel } from '../../src/logic/game.ts';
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

// Stands at the magazine's charge point and holds use until the charge is on it.
function plantMagazine(game: GameModel): void {
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -241;
  for (let i = 0; i < 900 && !game.charges.some(charge => charge.blast === MAGAZINE_CHARGE_POINT); i++) {
    game.armor = MECH_TUNE.armor;
    step(game, { ...idle, use: true }, DT);
  }
  expect(game.charges.some(charge => charge.blast === MAGAZINE_CHARGE_POINT)).toBe(true);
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
  sendToScript(game, { kind: 'fortressDown' });
  sendToScript(game, { kind: 'skip' });
  expect(game.script.objective).toBe('silence-battery');
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = -140;
  step(game, idle, DT);
  expect(game.script.entered).toContain('fortress-out');
  expect(game.script.objective).toBe('silence-battery');
  // the shots are fired from the field before the guns
  game.mech.x = -30;
  game.mech.z = -200;
  shootDown(game, 'main-gun-1');
  expect(game.script.objective).toBe('silence-battery');
  game.mech.x = 30;
  game.mech.z = -200;
  shootDown(game, 'main-gun-2');
  expect(game.script.destroyed).toEqual(expect.arrayContaining(['main-gun-1', 'main-gun-2']));
  // the line hears that the magazine is the front; the objective is the charge, not shooting the magazine (SB-2306)
  sendToScript(game, { kind: 'front', sector: 'magazine' });
  expect(game.script.objective).toBe('plant-magazine');
  expect(game.cleared).toBe(false);
  const magazine = game.targets.find(item => item.id === 'magazine');
  if (!magazine) throw new Error('the hand map has no magazine');
  // the opened shutter no longer lets a shot hurt the magazine
  game.mech.x = 0;
  game.mech.z = -230;
  shootFor(game, 'magazine', 90);
  expect(magazine.hp).toBe(TARGET_HP.magazine);
  // the charge on its point brings it down
  plantMagazine(game);
  for (let i = 0; i < 600 && !game.cleared; i++) {
    game.armor = MECH_TUNE.armor;
    step(game, idle, DT);
  }
  expect(magazine.hp).toBe(0);
  expect(game.script.ended).toBe('cleared');
  expect(game.cleared).toBe(true);
});

test('the magazine’s trickle is pressed while the charge is worked on, and eases as the main guns fall (SB-2306)', () => {
  const game = newBatteryGame();
  const index = M1_SECTORS.findIndex(entry => entry.id === 'magazine');
  game.sectors!.phase.fill('stable');
  game.sectors!.phase[index] = 'advancing';
  game.plant = { blast: MAGAZINE_CHARGE_POINT, hold: 1 };
  const hot = magazinePressure(game);
  expect(hot).toEqual({
    sector: index,
    intervalMul: MAGAZINE_CHARGE_TUNE.pressureMul,
    extraBudget: MAGAZINE_CHARGE_TUNE.extraBudget,
  });
  // one gun down, then both, eases the pressure by gunRelief each time
  const gun1 = game.targets.find(target => target.id === 'main-gun-1');
  const gun2 = game.targets.find(target => target.id === 'main-gun-2');
  if (!gun1 || !gun2) throw new Error('the hand map has no main guns');
  gun1.hp = 0;
  expect(magazinePressure(game)?.intervalMul).toBeCloseTo(
    MAGAZINE_CHARGE_TUNE.pressureMul * MAGAZINE_CHARGE_TUNE.gunRelief,
    6,
  );
  gun2.hp = 0;
  expect(magazinePressure(game)?.intervalMul).toBeCloseTo(
    MAGAZINE_CHARGE_TUNE.pressureMul * MAGAZINE_CHARGE_TUNE.gunRelief ** 2,
    6,
  );
  // no hold yet: no pressure; once the charge is planted the pressure stays until it blows
  game.plant = null;
  expect(magazinePressure(game)).toBeNull();
  game.charges.push({ blast: MAGAZINE_CHARGE_POINT, left: 1, total: MAGAZINE_CHARGE_TUNE.fuse });
  expect(magazinePressure(game)).not.toBeNull();
  // the sector's budget runs past its own while the pressure stands
  game.trickle!.spent[index] = M1_SECTORS[index].budget;
  game.trickle!.t = 0;
  // the mech stands in the field before the magazine, on the land side of the fortress like the band (SB-2331)
  game.mech.z = M1_SECTORS[index].seaZ;
  // a frame whose tries all miss waits retryT, so give it a few seconds
  for (let i = 0; i < 300 && game.trickle!.spent[index] <= M1_SECTORS[index].budget; i++) step(game, idle, DT);
  expect(game.trickle!.spent[index]).toBeGreaterThan(M1_SECTORS[index].budget);
});
