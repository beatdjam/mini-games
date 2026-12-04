import { expect, test } from 'vitest';
import { ENEMIES } from '../../src/data/enemies.ts';
import { CHARGE_TUNE } from '../../src/data/charge.ts';
import { AIMED_MORTAR } from '../../src/data/hazards.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { M1 } from '../../src/data/missions/m1.ts';
import { CALLOUT_TUNE, RADIO_TUNE, CUTSCENE_SEC } from '../../src/data/script.ts';
import { M1_SECTORS } from '../../src/data/sectors.ts';
import { GAUGE_TUNE, HUD_TUNE, MECH_TUNE, RESERVE_TUNE } from '../../src/data/tune.ts';
import type { TargetKind, TargetPlace } from '../../src/data/types.ts';
import { WARDEN_TUNE } from '../../src/data/warden.ts';
import { WEAPONS } from '../../src/data/weapons.ts';
import {
  newGame,
  queueRadio,
  sendToScript,
  step,
  stepRadio,
  type GameInput,
  type GameModel,
  type TargetState,
} from '../../src/logic/game.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { gaugeRatio, gaugeSpan } from '../../src/logic/frontGauge.ts';
import { hudModel } from '../../src/logic/hud.ts';
import { sectorHold } from '../../src/logic/sectors.ts';
import { newPlayGame } from './playGame.ts';

// A target at `deg` from the mech's front (+ to the right) and `dist` metres away, with the mech at the origin facing -z.
function atAngle(id: string, kind: TargetKind, deg: number, dist: number): TargetPlace {
  const rad = (deg * Math.PI) / 180;
  return { id, kind, x: Math.sin(rad) * dist, z: -Math.cos(rad) * dist, yaw: 0 };
}

function targetAt(game: GameModel, id: string): TargetState {
  const target = game.targets.find(placed => placed.id === id);
  if (!target) throw new Error(`the map has ${id}`);
  return target;
}

// Puts the mech at the origin, facing the land.
function atOrigin(game: GameModel): void {
  game.mech.x = 0;
  game.mech.z = 0;
  game.mech.yaw = 0;
}

test('the boost and the sub ammo follow the game', () => {
  const game = newGame(M1B_HAND);
  game.mech.gauge = 0.4;
  game.sub.ammo = 3;

  const hud = hudModel(game);
  expect(hud.boost).toBe(0.4);
  expect(hud.sub).toEqual({ id: 'heavyGun', ammo: 3, max: WEAPONS.heavyGun.ammo });
  expect(hud.armor).toBe(1);
});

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

// M1B_HAND with the battery's two main guns added, so the silence-battery objective has something to count.
// M1's B with both main guns: the hand map has them past the fortress (SB-120); the check keeps that true.
function withGuns(): GameModel {
  const guns = M1B_HAND.targets.filter(target => target.kind === 'gun');
  expect(guns.map(target => target.id).sort()).toEqual(['main-gun-1', 'main-gun-2']);
  return newGame(M1B_HAND);
}

// M1's B with the battery's guns taken off, for an objective that counts targets the map does not have.
function withoutGuns(): GameModel {
  return newGame({ ...M1B_HAND, targets: M1B_HAND.targets.filter(target => target.kind !== 'gun') });
}

test('the objective follows the script', () => {
  const game = newGame(M1B_HAND);
  expect(hudModel(game).objective).toBeNull();

  step(game, idle, 1 / 60);
  expect(hudModel(game).objective?.key).toBe('obj.reach-pillboxes');

  sendToScript(game, { kind: 'enter', area: 'b-line' });
  expect(hudModel(game).objective?.key).toBe('obj.break-pillboxes');
});

test('a counted objective shows done and total', () => {
  const game = newGame(M1B_HAND);
  step(game, idle, 1 / 60);
  sendToScript(game, { kind: 'enter', area: 'b-line' });
  expect(hudModel(game).objective).toEqual({ key: 'obj.break-pillboxes', count: { done: 0, total: 2 } });

  targetAt(game, 'pillbox-1').hp = 0;
  expect(hudModel(game).objective?.count).toEqual({ done: 1, total: 2 });

  targetAt(game, 'depot').hp = 0;
  expect(hudModel(game).objective?.count).toEqual({ done: 1, total: 2 });

  targetAt(game, 'pillbox-2').hp = 0;
  expect(hudModel(game).objective?.count).toEqual({ done: 2, total: 2 });
});

test('the battery objective counts the main guns', () => {
  const game = withGuns();
  game.script.objective = 'silence-battery';
  expect(hudModel(game).objective).toEqual({ key: 'obj.silence-battery', count: { done: 0, total: 2 } });
  targetAt(game, 'main-gun-2').hp = 0;
  expect(hudModel(game).objective?.count).toEqual({ done: 1, total: 2 });
});

test('the fortress-gun objective counts the one nest on the sea wall', () => {
  const game = newGame(M1B_HAND);
  game.script.objective = 'stop-fortress-gun';
  expect(hudModel(game).objective).toEqual({ key: 'obj.stop-fortress-gun', count: { done: 0, total: 1 } });
  targetAt(game, 'fortress-gun').hp = 0;
  expect(hudModel(game).objective?.count).toEqual({ done: 1, total: 1 });
});

test('a counted objective leaves out the targets the map does not have', () => {
  const game = withoutGuns();
  game.script.objective = 'silence-battery';
  expect(hudModel(game).objective).toEqual({ key: 'obj.silence-battery', count: null });
});

test('an objective that is not counted shows no count', () => {
  const game = newGame(M1B_HAND);
  step(game, idle, 1 / 60);
  expect(hudModel(game).objective).toEqual({ key: 'obj.reach-pillboxes', count: null });
  game.script.objective = 'hit-magazine';
  expect(hudModel(game).objective).toEqual({ key: 'obj.hit-magazine', count: null });
});

test('two radio lines come up in turn, each for RADIO_TUNE.minSec', () => {
  const game = newGame(M1B_HAND);
  step(game, idle, 1 / 60);
  sendToScript(game, { kind: 'skip' }); // the opening cutscene hides the HUD, and no line comes up behind it
  expect(hudModel(game).radio).toBeNull();

  // the same frame brings two lines: the b-line's radio and one queued behind it
  sendToScript(game, { kind: 'enter', area: 'b-line' });
  queueRadio(game, 'm1.pillboxes-down');
  step(game, idle, 1 / 60);
  expect(game.radio?.line).toBe('m1.depot-hint');
  expect(hudModel(game).radio).toBe('m1.depot-hint');

  game.time += RADIO_TUNE.minSec - 0.1;
  stepRadio(game, 1 / 60);
  expect(hudModel(game).radio).toBe('m1.depot-hint');
  game.time += 0.1;
  stepRadio(game, 1 / 60);
  expect(game.radio?.line).toBe('m1.pillboxes-down');
  expect(hudModel(game).radio).toBe('m1.pillboxes-down');

  game.time += RADIO_TUNE.minSec;
  stepRadio(game, 1 / 60);
  expect(game.radio).toBeNull();
  expect(hudModel(game).radio).toBeNull();
});

test('the radio queue does not move while a cutscene hides the HUD', () => {
  const game = newGame(M1B_HAND);
  step(game, idle, 1 / 60);
  sendToScript(game, { kind: 'skip' });
  // the wave 2 line is on screen as its cutscene starts, and the bars hide the HUD for the whole cutscene; a second line waits
  game.radio = { line: 'm1.wave2-lost', time: game.time };
  game.radioQueue = [{ line: 'm1.pillboxes-down', queuedAt: game.time }];
  game.script.cutscene = { id: 'wave2-sinks', left: CUTSCENE_SEC['wave2-sinks'] };
  // the cutscene is longer than RADIO_TUNE.minSec, so the queue would move on if the clock ran while it plays
  expect(CUTSCENE_SEC['wave2-sinks']).toBeGreaterThan(RADIO_TUNE.minSec);
  const age = game.time - game.radio.time;
  for (let i = 0; i < 500 && game.script.cutscene !== null; i++) {
    step(game, idle, 1 / 60);
    if (game.script.cutscene !== null) {
      expect(game.radio?.line).toBe('m1.wave2-lost');
      expect(game.radioQueue.some(entry => entry.line === 'm1.pillboxes-down')).toBe(true);
    }
  }
  expect(game.script.cutscene).toBeNull();
  // the line has aged by at most the frame the cutscene ended in
  expect(game.time - (game.radio?.time ?? 0) - age).toBeLessThan(2 / 60);
  expect(hudModel(game).radio).toBe('m1.wave2-lost');
  // the waiting line was put in before the cutscene: by the time the HUD is back it is stale, so it is dropped (SB-2314)
  expect(game.radioQueue.some(entry => entry.line === 'm1.pillboxes-down')).toBe(false);

  // the line then gets its full RADIO_TUNE.minSec once the HUD is back
  for (let i = 0; i < 150; i++) step(game, idle, 1 / 60); // 2.5 s
  expect(hudModel(game).radio).toBe('m1.wave2-lost');
  for (let i = 0; i < 60; i++) step(game, idle, 1 / 60); // 1 s more (3.5 s)
  expect(hudModel(game).radio).not.toBe('m1.wave2-lost');
});

test('the lock box is the box of the target or enemy the aim is pulled toward', () => {
  const game = newGame({ ...M1B_HAND, targets: [{ id: 'near', kind: 'depot', x: 0, z: -50, yaw: 0 }] });
  atOrigin(game);
  expect(hudModel(game).lock).toBeNull();

  game.aimTarget = 'near';
  expect(hudModel(game).lock).toBe(targetAt(game, 'near').box);

  targetAt(game, 'near').hp = 0;
  expect(hudModel(game).lock).toBeNull();

  const grunt = newEnemy('w-1', 'w', 'grunt', 5, -30);
  game.enemies.push(grunt);
  game.aimTarget = 'w-1';
  const box = hudModel(game).lock;
  expect(box).not.toBeNull();
  expect(box?.maxY).toBe(ENEMIES.grunt.height);
  expect((box?.minX ?? 0) + (box?.maxX ?? 0)).toBeCloseTo(10, 6);
});

test('the enemy is the living target the aim is pulled toward', () => {
  const targets: TargetPlace[] = [
    { id: 'near', kind: 'pillbox', x: 0, z: -50, yaw: 0 },
    { id: 'far', kind: 'depot', x: 0, z: -100, yaw: 0 },
  ];
  const game = newGame({ ...M1B_HAND, targets });
  atOrigin(game);

  // a pillbox only a charge breaks has no bar, even if it were named (SB-2043)
  game.aimTarget = 'near';
  expect(hudModel(game).enemy).toBeNull();
  expect(hudModel(game).lock).toBeNull();

  game.aimTarget = 'far';
  expect(hudModel(game).enemy).toEqual({ kind: 'depot', ratio: 1 });

  targetAt(game, 'far').hp = 0;
  expect(hudModel(game).enemy).toBeNull();
});

test('with no aim target there is no enemy', () => {
  const game = newGame({ ...M1B_HAND, targets: [atAngle('inside', 'depot', 0, 100)] });
  atOrigin(game);
  expect(game.aimTarget).toBeNull();
  expect(hudModel(game).enemy).toBeNull();

  game.aimTarget = 'inside';
  expect(hudModel(game).enemy).toEqual({ kind: 'depot', ratio: 1 });
});

test('the radar turns with the mech', () => {
  const game = newGame({ ...M1B_HAND, targets: [{ id: 'ahead', kind: 'pillbox', x: 0, z: -100, yaw: 0 }] });
  atOrigin(game);

  let radar = hudModel(game).radar;
  expect(radar).toHaveLength(1);
  expect(radar[0].angle).toBeCloseTo(0, 6);
  expect(radar[0].dist).toBeCloseTo(100 / HUD_TUNE.radarRange, 6);

  game.mech.yaw = Math.PI / 2;
  radar = hudModel(game).radar;
  expect(radar[0].angle).toBeCloseTo(90, 6);

  const side = newGame({ ...M1B_HAND, targets: [{ id: 'side', kind: 'pillbox', x: 50, z: 0, yaw: 0 }] });
  atOrigin(side);
  expect(hudModel(side).radar[0].angle).toBeCloseTo(90, 6);
});

test('the radar turns with the screen when the view gives its azimuth', () => {
  const game = newGame({ ...M1B_HAND, targets: [{ id: 'inland', kind: 'pillbox', x: 0, z: -30, yaw: 0 }] });
  atOrigin(game);
  game.mech.yaw = Math.PI / 2; // the mech faces -x, so inland (-z) is its right

  // without the view's yaw the radar is from the mech's front, as before
  expect(hudModel(game).radar[0].angle).toBeCloseTo(90, 6);
  // with the fixed screen's azimuth (pi/4), inland is up-right on the screen
  expect(hudModel(game, Math.PI / 4).radar[0].angle).toBeCloseTo(45, 6);
});

test('the radar leaves out dead and far targets', () => {
  const targets: TargetPlace[] = [
    { id: 'near', kind: 'pillbox', x: 0, z: -50, yaw: 0 },
    { id: 'dead', kind: 'depot', x: 10, z: -50, yaw: 0 },
    { id: 'far', kind: 'gun', x: 0, z: -(HUD_TUNE.radarRange + 50), yaw: 0 },
  ];
  const game = newGame({ ...M1B_HAND, targets });
  atOrigin(game);
  targetAt(game, 'dead').hp = 0;

  const radar = hudModel(game).radar;
  expect(radar).toHaveLength(1);
  expect(radar[0].kind).toBe('pillbox');
  expect(radar[0].angle).toBeCloseTo(0, 6);
  expect(radar[0].dist).toBeCloseTo(50 / HUD_TUNE.radarRange, 6);
});

test('the armour follows the mech’s armour left', () => {
  const game = newGame(M1B_HAND);
  expect(hudModel(game).armor).toBe(1);
  game.armor = MECH_TUNE.armor / 4;
  expect(hudModel(game).armor).toBe(0.25);
  game.armor = 0;
  expect(hudModel(game).armor).toBe(0);
});

test('the enemy is an enemy the aim is pulled toward, with its health', () => {
  const game = newGame({ ...M1B_HAND, targets: [] });
  atOrigin(game);
  const grunt = newEnemy('w-1', 'w', 'grunt', 0, -50);
  game.enemies.push(grunt);
  game.aimTarget = 'w-1';
  expect(hudModel(game).enemy).toEqual({ kind: 'grunt', ratio: 1 });

  grunt.hp = ENEMIES.grunt.hp / 4;
  expect(hudModel(game).enemy).toEqual({ kind: 'grunt', ratio: 0.25 });

  grunt.hp = 0;
  expect(hudModel(game).enemy).toBeNull();
});

test('the radar shows the living enemies and leaves out the fallen and the far', () => {
  const game = newGame({ ...M1B_HAND, targets: [] });
  atOrigin(game);
  game.enemies.push(
    newEnemy('ahead', 'w', 'grunt', 0, -50),
    newEnemy('fallen', 'w', 'grunt', 10, -50),
    newEnemy('far', 'w', 'grunt', 0, -(HUD_TUNE.radarRange + 50)),
  );
  game.enemies[1].hp = 0;
  const radar = hudModel(game).radar;
  expect(radar).toHaveLength(1);
  expect(radar[0].kind).toBe('grunt');
  expect(radar[0].angle).toBeCloseTo(0, 6);
  expect(radar[0].dist).toBeCloseTo(50 / HUD_TUNE.radarRange, 6);
});

// SB-2342: the mid boss's gauge waits for it to walk out, follows its health and its stage marks, keeps a 0 bar through
// its fall, and goes once it has blown.
test('the mid boss gauge comes up when it walks out and goes when it blows', () => {
  const game = newGame({ ...M1B_HAND, targets: [] });
  atOrigin(game);
  expect(hudModel(game).boss).toBeNull();

  const warden = newEnemy('warden-1', 'warden', 'warden', 0, -50);
  game.enemies.push(warden);
  if (warden.warden === undefined) throw new Error('the warden has its state');
  // still in its walkout: not out of the gate yet
  expect(hudModel(game).boss).toBeNull();

  warden.warden.phase = 'burst';
  expect(hudModel(game).boss).toEqual({
    name: 'hud.boss.warden',
    ratio: 1,
    marks: [WARDEN_TUNE.stage2At, WARDEN_TUNE.stage3At],
  });

  warden.hp = ENEMIES.warden.hp * WARDEN_TUNE.stage2At;
  expect(hudModel(game).boss?.ratio).toBeCloseTo(WARDEN_TUNE.stage2At, 6);

  // the fall keeps a 0 gauge until the smoke ends
  warden.hp = 0;
  warden.warden.phase = 'dying';
  warden.warden.dying = 1;
  expect(hudModel(game).boss?.ratio).toBe(0);
  warden.warden.dying = -1;
  expect(hudModel(game).boss).toBeNull();
});

test('the use prompt comes up near a blast point and follows the hold', () => {
  const game = newGame(M1B_HAND);
  const blast = game.blasts.find(place => place.id === 'l1-b');
  if (!blast) throw new Error('the map has no l1-b');
  game.mech.x = blast.x;
  game.mech.z = blast.z + 2;
  expect(hudModel(game).use).toEqual({ key: 'hud.use', progress: 0 });

  game.plant = { blast: blast.id, hold: CHARGE_TUNE.holdSec / 2 };
  expect(hudModel(game).use?.progress).toBeCloseTo(0.5, 6);

  game.mech.z = blast.z + CHARGE_TUNE.reach + 1;
  expect(hudModel(game).use).toBeNull();
});

test('a planted charge shows its fuse left and full length', () => {
  const game = newGame(M1B_HAND);
  const blast = game.blasts.find(place => place.id === 'l1-b');
  if (!blast) throw new Error('the map has no l1-b');
  game.mech.x = blast.x;
  game.mech.z = blast.z + 2;
  game.charges.push({ blast: blast.id, left: CHARGE_TUNE.fuse / 2, total: CHARGE_TUNE.fuse });
  expect(hudModel(game).charge).toEqual({ left: CHARGE_TUNE.fuse / 2, total: CHARGE_TUNE.fuse });
});

test('the optional depot mark comes once the shelling has started and goes when the depot is down', () => {
  const game = newGame(M1B_HAND);
  atOrigin(game);
  expect(hudModel(game).optional).toBeNull();

  // the shelling has started: the side goal shows, with the distance on the ground
  game.script.fired['shelling-start'] = 0;
  const depot = targetAt(game, 'depot');
  const cx = (depot.box.minX + depot.box.maxX) / 2;
  const cz = (depot.box.minZ + depot.box.maxZ) / 2;
  const shown = hudModel(game).optional;
  expect(shown).toEqual({ key: 'hud.optional.depot', distance: Math.hypot(cx, cz) });
  game.mech.x = cx;
  game.mech.z = cz + 30;
  expect(hudModel(game).optional?.distance).toBeCloseTo(30, 6);

  // broken, or out of the way: no mark
  game.script.flags.push('depot-down');
  expect(hudModel(game).optional).toBeNull();
  game.script.flags = game.script.flags.filter(flag => flag !== 'depot-down');
  depot.hp = 0;
  expect(hudModel(game).optional).toBeNull();
});

test('the radar keeps the depot’s own mark', () => {
  const game = newGame(M1B_HAND);
  atOrigin(game);
  const radar = hudModel(game).radar.filter(mark => mark.kind === 'depot');
  expect(radar).toHaveLength(1);
  expect(radar[0].dist).toBeGreaterThan(0);
});

test('a warned aimed shell inside its circle shows the shell warning', () => {
  const game = newGame(M1B_HAND);
  // the mech's old start on the sand, clear of the map's props and off the craft, which holds the barrage
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = 166;
  game.mech.yaw = 0;
  // one step short of a full stay, so the next frame's warning lands on the mech
  game.aimed = { anchor: { x: game.mech.x, z: game.mech.z }, still: AIMED_MORTAR.stillSec - 0.1 };
  step(game, idle, 0.2);
  expect(game.shells).toHaveLength(1);
  expect(hudModel(game).warning).toBe('shell');
  game.mech.x = AIMED_MORTAR.radius + 1;
  expect(hudModel(game).warning).toBeNull();
});

test('a radio line with a callout puts the short order near the aim for CALLOUT_TUNE.sec (SB-2028)', () => {
  const game = newGame(M1B_HAND);
  step(game, idle, 1 / 60);
  sendToScript(game, { kind: 'skip' });
  expect(hudModel(game).callout).toBeNull();

  // the script's own line: line 2's approach says "now" and carries its order
  sendToScript(game, { kind: 'enter', area: 'line2-approach' });
  step(game, idle, 1 / 60);
  expect(game.radio?.line).toBe('m1.line2-support');
  expect(hudModel(game).callout).toBe('m1.callout.line2-support');
  expect(hudModel(game).radio).toBe('m1.line2-support');

  game.time += CALLOUT_TUNE.sec - 0.1;
  expect(hudModel(game).callout).toBe('m1.callout.line2-support');
  game.time += 0.2;
  expect(hudModel(game).callout).toBeNull();
  // the radio band still holds the line after the order has gone
  expect(hudModel(game).radio).toBe('m1.line2-support');
});

test('a radio line without a callout shows no order, and the order follows its own line in the queue', () => {
  const game = newGame(M1B_HAND);
  step(game, idle, 1 / 60);
  sendToScript(game, { kind: 'skip' });
  // a callout line is high (SB-2314): it comes up before the plain line waiting behind it
  queueRadio(game, 'm1.line2-hold', 0, 'm1.callout.line2-hold');
  queueRadio(game, 'm1.depot-hint');
  stepRadio(game, 1 / 60);
  expect(game.radio?.line).toBe('m1.line2-hold');
  expect(hudModel(game).callout).toBe('m1.callout.line2-hold');
  game.time += RADIO_TUNE.minSec;
  stepRadio(game, 1 / 60);
  expect(game.radio?.line).toBe('m1.depot-hint');
  expect(hudModel(game).callout).toBeNull();
});

test('the shell warning takes the place of the callout while it shows (SB-2028)', () => {
  const game = newGame(M1B_HAND);
  game.mech.x = 0;
  game.mech.y = 0;
  game.mech.z = 166;
  game.mech.yaw = 0;
  game.aimed = { anchor: { x: game.mech.x, z: game.mech.z }, still: AIMED_MORTAR.stillSec - 0.1 };
  step(game, idle, 0.2);
  game.radio = { line: 'm1.line2-hold', time: game.time, callout: 'm1.callout.line2-hold' };
  expect(hudModel(game).warning).toBe('shell');
  expect(hudModel(game).callout).toBeNull();
  // out of the circle, the order comes back for the rest of its seconds
  game.mech.x = AIMED_MORTAR.radius + 1;
  expect(hudModel(game).warning).toBeNull();
  expect(hudModel(game).callout).toBe('m1.callout.line2-hold');
});

test('the sortie’s HUD has a front gauge from the sea’s edge to the pillbox line', () => {
  const game = newPlayGame(M1B_HAND);
  const gauge = hudModel(game).gauge;
  expect(gauge).not.toBeNull();
  if (gauge === null) throw new Error('the sortie has a front gauge');
  const span = gaugeSpan(M1_SECTORS);
  expect(gauge.mech).toBeCloseTo(gaugeRatio(game.mech.z, span.fromZ, span.toZ), 6);
  const hold = sectorHold(game.sectors, game.mech.z, game.enemies, game.script.blasts, game.map.blasts ?? []);
  expect(gauge.front).toBeCloseTo(gaugeRatio(hold.holdZ, span.fromZ, span.toZ), 6);
  // the mech steps off the craft at the sea's edge, ahead of the infantry's first line
  expect(gauge.mech).toBeGreaterThan(0);
  expect(gauge.mech).toBeLessThan(gauge.front);
  // every sector starts as the enemy's land, and the ten boundaries stand between the eleven
  expect(gauge.fills).toHaveLength(11);
  expect(gauge.fills.map(fill => fill.fill)).toEqual(M1_SECTORS.map(() => 'enemy'));
  expect(gauge.marks).toHaveLength(10);
  expect(gauge.marks).toHaveLength(M1_SECTORS.length - 1);
});

// SB-2320: the front gauge's foot carries the living infantry, the reserve, and the front sector's need while it is
// still to be cleared.
test('the HUD shows the living infantry, the reserve and the front sector’s need', () => {
  const game = newPlayGame(M1B_HAND);
  const hud = hudModel(game);
  expect(hud.infantry).not.toBeNull();
  const alive = game.battle.crowd.soldiers.filter(soldier => soldier.alive).length;
  expect(hud.infantry?.alive).toBe(alive);
  expect(hud.infantry?.reserve).toBe(RESERVE_TUNE.start);
  expect(hud.infantry?.need).toBe(M1_SECTORS[0].need);
  game.reserve = 0;
  expect(hudModel(game).infantry?.reserve).toBe(0);
  // a secured sector needs no more soldiers at the line; the next sector is the front once it is stable
  game.sectors!.phase[0] = 'counter';
  expect(hudModel(game).infantry?.need).toBeNull();
  game.sectors!.phase[0] = 'stable';
  expect(hudModel(game).infantry?.need).toBe(M1_SECTORS[1].need);
  expect(hudModel(newGame(M1B_HAND, M1, { sectors: false })).infantry).toBeNull();
});

// SB-2320: "N more to secure" counts the soldiers that walk with the line, as the securing does. Soldiers posted in an
// earlier sector hold their ground and do not make up the line's need.
test('the HUD counts the walking soldiers, not the posted ones, against the need of a sector being secured', () => {
  const game = newPlayGame(M1B_HAND);
  const need = M1_SECTORS[0].need;
  game.sectors!.phase[0] = 'advancing';
  game.battle.crowd.soldiers.forEach((soldier, index) => {
    soldier.alive = index < need + 4;
    soldier.post = index < 6 ? { x: 0, z: 0 } : null;
  });
  const walking = need + 4 - 6;
  expect(hudModel(game).infantry?.short).toBe(Math.max(0, need - walking));
  expect(hudModel(game).infantry?.short).toBeGreaterThan(0);
  // every living soldier walks: nothing is short
  for (const soldier of game.battle.crowd.soldiers) soldier.post = null;
  expect(hudModel(game).infantry?.short).toBe(0);
});

test('a latter sector fills as secured and stable, and the mech in the magazine is near the gauge’s top', () => {
  const game = newPlayGame(M1B_HAND);
  const sectors = game.sectors;
  if (sectors === null) throw new Error('the sortie has sectors');
  const last = M1_SECTORS.length - 1;
  const magazine = M1_SECTORS[last];
  expect(hudModel(game).gauge?.fills[last].fill).toBe('enemy');
  sectors.phase[last] = 'counter';
  expect(hudModel(game).gauge?.fills[last].fill).toBe('secured');
  sectors.phase[last] = 'stable';
  expect(hudModel(game).gauge?.fills[last].fill).toBe('stable');

  // the magazine is the gauge's land end, so a mech inside it sits near the top
  game.mech.z = (magazine.seaZ + magazine.landZ) / 2;
  const gauge = hudModel(game).gauge;
  if (gauge === null) throw new Error('the sortie has a front gauge');
  expect(gauge.mech).toBeGreaterThan(0.95);
  expect(gauge.mech).toBeLessThan(1);
});

test('a secured sector fills as secured, and a stable one as stable', () => {
  const game = newPlayGame(M1B_HAND);
  const sectors = game.sectors;
  if (sectors === null) throw new Error('the sortie has sectors');
  expect(hudModel(game).gauge?.fills[0].fill).toBe('enemy');
  sectors.phase[0] = 'counter';
  expect(hudModel(game).gauge?.fills[0].fill).toBe('secured');
  sectors.phase[0] = 'stable';
  expect(hudModel(game).gauge?.fills[0].fill).toBe('stable');
  // an advancing sector is still the enemy's land
  sectors.phase[1] = 'advancing';
  expect(hudModel(game).gauge?.fills[1].fill).toBe('enemy');
});

test('the mech 60 m inland of the front is isolated', () => {
  const game = newPlayGame(M1B_HAND);
  const sectors = game.sectors;
  if (sectors === null) throw new Error('the sortie has sectors');
  sectors.phase[0] = 'advancing';
  const hold = sectorHold(sectors, game.mech.z, game.enemies, game.script.blasts, game.map.blasts ?? []);
  game.mech.z = hold.holdZ - (GAUGE_TUNE.isolatedGap + 3);
  expect(hudModel(game).gauge?.isolation).toBe('isolated');
  game.mech.z = hold.holdZ - (GAUGE_TUNE.warnGap + 1);
  expect(hudModel(game).gauge?.isolation).toBe('warn');
  game.mech.z = hold.holdZ + 1;
  expect(hudModel(game).gauge?.isolation).toBe('near');
});

test('the plaza has no front gauge', () => {
  const game = newGame(M1B_HAND, M1, { sectors: false });
  expect(hudModel(game).gauge).toBeNull();
});
