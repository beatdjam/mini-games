// The run and the base, driven through the page's own keys and buttons.
import { beforeEach, expect, test, vi } from 'vitest';
import { clickData, element, pointer, pressKey, releaseKey } from './page.ts';

vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
await import('../../src/main.ts');
const { update } = await import('../../src/flow/update.ts');
const { endRun, startRun, startStage } = await import('../../src/flow/run.ts');
const { goBase } = await import('../../src/flow/goBase.ts');
const flow = await import('../../src/flow/state.ts');
const actor = await import('../../src/actors/player.ts');
const { damagePlayer, hurtEnemy } = await import('../../src/actors/combat.ts');
const world = await import('../../src/world/entities.ts');
const { addPickup, enemies, spawnEnemy } = world;
const { newWeapon } = await import('../../src/actors/weapons.ts');
const { buildLevel } = await import('../../src/world/levelBuild.ts');
const { BIOMES } = await import('../../src/data/biomes.ts');
const tiles = await import('@engine/world/index.ts'); // its maps are replaced with every level: read them through this
const { T, blocked } = tiles;
const data = await import('../../src/core/save.ts');
const ui = await import('@engine/ui/index.ts');
const sound = await import('@engine/audio/audioCore.ts');

const FRAME = 1 / 60;
beforeEach(() => {
  vi.runAllTimers();
  if (flow.state !== 'base') goBase();
  data.setSave(data.defaultSave());
});

test('dying on top of a chip ends the run: no chip choice, the bits are paid once', () => {
  startRun();
  const { player, run } = actor;
  run.bits = 100;
  addPickup('chip', player.x, player.z);
  player.hp = 1;
  player.inv = 0;
  spawnEnemy('crawler', player.x + 0.5, player.z, -1, 1).active = true;
  update(FRAME);
  expect(player.hp).toBe(0);
  expect(flow.state).toBe('result');
  expect(data.save.bits).toBe(50);
});

test('two chips in reach are picked one after the other', () => {
  startRun();
  const { player, run } = actor;
  addPickup('chip', player.x, player.z);
  addPickup('chip', player.x, player.z);
  for (let n = 1; n <= 2; n++) {
    update(FRAME);
    expect(flow.state).toBe('perk');
    element('#perkList').children.slice(-1)[0]!.click();
    expect(run.perks).toHaveLength(n);
  }
});

test('a stash weapon equipped while a run is suspended survives the extraction', () => {
  data.save.stash.push({ id: 'rail', r: 2, plus: 9 });
  startRun();
  pressKey('Escape');
  element('#btnSuspend').click();
  clickData('#scrBase', 'stash', '0');
  expect(data.save.loadout[0]!.id).toBe('rail');
  clickData('#suspendBox', 'susp', 'resume');
  endRun('extract');
  expect(data.save.stash).toEqual([{ id: 'rail', r: 2, plus: 9 }]);
});

test('a held key acts once', () => {
  startRun();
  Object.assign(actor.player, { kits: 3, hp: 1, maxHp: 1000 });
  pressKey('KeyH');
  pressKey('KeyH', true);
  expect(actor.player.kits).toBe(2);
  pressKey('Tab');
  pressKey('Tab', true);
  expect(flow.state).toBe('bag');
  pressKey('Escape');
  pressKey('Escape', true); // the Esc that closed the bag must not open the pause screen
  expect(flow.state).toBe('play');
});

test('touch buttons pressed after the death do not carry over to the next run', () => {
  startRun();
  actor.player.inv = 0;
  damagePlayer(1e9);
  pointer('#btnDash', 'pointerdown');
  pointer('#btnFire', 'pointerdown');
  vi.runAllTimers();
  element('#btnBack').click();
  startRun();
  expect(ui.fireHeld).toBe(false);
  const stamina = actor.player.st;
  update(FRAME);
  expect(actor.player.st).toBe(stamina);
});

test('the data wipe puts the volumes back at once', () => {
  data.save.settings.bgm = 0;
  data.syncVolumes();
  element('#btnWipeGo').click();
  expect(sound.bgmVolume).toBe(data.save.settings.bgm);
});

test('a splitter shot against a wall leaves no half stuck in it', () => {
  startRun();
  buildLevel(BIOMES[0]!, true, 'core'); // an open arena: the floor starts at tile 4
  const splitter = spawnEnemy('splitter', 4 * T + 0.81, 10 * T, -1, 1);
  hurtEnemy(splitter, 1e9, false);
  const halves = enemies.filter(e => !e.dead);
  expect(halves).toHaveLength(2);
  expect(halves.filter(e => blocked(e.x, e.z, e.r))).toEqual([]);
});

test('a weapon swapped out on a raised walkway by the wall can be picked up again', () => {
  startRun();
  buildLevel(BIOMES[0]!, true, 'core');
  tiles.hgt.fill(2, 10 * 20 + 4, 10 * 20 + 16); // row 10 of the arena (20 tiles wide) raised like a walkway; the walls are 0
  const { player } = actor;
  Object.assign(player, { x: 4 * T + 0.46, z: 10.5 * T, fy: 2, weapons: [newWeapon('smg', 1), newWeapon('rail', 1)] });
  addPickup('weapon', player.x, player.z, { w: newWeapon('shotgun', 1) });
  update(FRAME);
  expect(player.fy).toBe(2);
  const random = vi.spyOn(Math, 'random').mockReturnValue(0); // the drop goes as far toward the wall as it can
  pressKey('KeyG');
  random.mockRestore();
  update(FRAME);
  expect(world.nearPickup?.w?.id).toBe('smg');
});

test('a boss that goes down after the player died gives nothing', () => {
  startRun();
  data.save.shortcut = 1;
  actor.run.stage = 7; // the boss of DEPTH 2
  startStage();
  vi.runAllTimers();
  const boss = world.boss!;
  Object.assign(boss, { spawnT: 0, invuln: false });
  actor.player.inv = 0;
  damagePlayer(1e9);
  hurtEnemy(boss, 1e12, false);
  expect(boss.dead).toBe(true);
  expect(data.save.shortcut).toBe(0);
  expect(data.save.bossKills).toBe(0);
});

test('fire held while the dive starts shoots at once', () => {
  pressKey('KeyF');
  startRun();
  const { mag } = actor.currentWeapon();
  update(FRAME);
  releaseKey('KeyF');
  expect(actor.currentWeapon().mag).toBe(mag - 1);
});
