// The mid boss in the game (SB-1850): it comes out of the land gate after the yard's three waves, its front, flank and
// back take different shares of the same shots, a charge stopped by a wall opens its back, and its three seconds of smoke
// end in one `wardenDown`.
import { expect, test } from 'vitest';
import { ENEMIES } from '../../src/data/enemies.ts';
import { YARD_TUNE } from '../../src/data/fortress.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { SECTOR_TUNE, SUPPORT_TUNE } from '../../src/data/sectors.ts';
import { MECH_TUNE } from '../../src/data/tune.ts';
import { RADIO_WEIGHT } from '../../src/data/script.ts';
import { WARDEN_INTRO, WARDEN_STAGE_FX, WARDEN_TUNE } from '../../src/data/warden.ts';
import { newEnemy, type EnemyState } from '../../src/logic/enemies.ts';
import { sendToScript, step, type GameEvent, type GameInput, type GameModel } from '../../src/logic/game.ts';
import { supportDamage } from '../../src/logic/support.ts';
import { newPlayGame } from './playGame.ts';

const DT = 1 / 60;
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
const LONG = 15000;

// One step with nothing else on the field hurting the mech.
function run(game: GameModel, frames: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < frames; i++) {
    game.armor = MECH_TUNE.armor;
    game.barrages = [];
    game.shells = [];
    game.aimed = null;
    game.battery.on = false;
    game.mines = [];
    step(game, IDLE, DT);
    events.push(...game.events);
  }
  return events;
}

// A game with only the warden on an open field, the mech far enough away that its turning does not matter; its own phase
// is frozen in `stagger` with no exposure, so a test can hit one chosen side.
function fightAt(yaw: number): { game: GameModel; warden: EnemyState } {
  const game = newPlayGame(M1B_HAND);
  game.mech.x = 40;
  game.mech.z = 40;
  game.mech.y = 0;
  game.mech.grounded = true;
  game.rects = [];
  game.propBoxes = [];
  game.targets = [];
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, -30)];
  const warden = game.enemies[0];
  if (!warden.warden) throw new Error('the warden has no state');
  warden.yaw = yaw;
  warden.warden.phase = 'stagger';
  warden.warden.timer = 999;
  warden.warden.exposed = 0;
  return { game, warden };
}

// Fires `shots` autocannon rounds into the warden from the ground direction (dx, dz) and returns its health left.
// `exposed` opens the back plate for the frame.
function shootFrom(yaw: number, dx: number, dz: number, shots: number, exposed = 0): number {
  const { game, warden } = fightAt(yaw);
  if (!warden.warden) throw new Error('the warden has no state');
  warden.warden.exposed = exposed;
  const dist = ENEMIES.warden.radius + 4;
  const x = warden.x - dx * dist;
  const z = warden.z - dz * dist;
  for (let i = 0; i < shots; i++) {
    game.bullets.push({ weapon: 'autocannon', x, y: 3, z, dx, dy: 0, dz, left: 20 });
  }
  run(game, 1);
  return warden.hp;
}

const yardOf = (game: GameModel, wave: string) => game.enemies.filter(enemy => enemy.wave === wave);
const downYard = (game: GameModel, wave: string): void => {
  for (const enemy of yardOf(game, wave)) enemy.hp = 0;
};

// The seconds of frames a wait of `sec` seconds takes, with a couple of frames of slack for the script's own step.
const framesOf = (sec: number): number => Math.ceil(sec / DT) + 2;

// Takes the mech into the yard's middle and clears its three waves, as the sortie does.
function clearYard(game: GameModel): void {
  game.armor = MECH_TUNE.armor;
  game.mech.x = 0;
  game.mech.z = -80;
  game.mech.y = 0;
  game.mech.grounded = true;
  run(game, 1);
  expect(yardOf(game, 'yard-1')).toHaveLength(3);
  downYard(game, 'yard-1');
  run(game, 1);
  // yard-2 comes one gap after the cue that sent yard-1
  run(game, Math.round(60 * (YARD_TUNE.waveGapSec + 0.2)));
  expect(yardOf(game, 'yard-2')).toHaveLength(2);
  downYard(game, 'yard-2');
  run(game, 1);
  downYard(game, 'yard-3');
}

test('the yard clearing the three waves alone does not send the warden out (SB-2318)', () => {
  const game = newPlayGame(M1B_HAND);
  clearYard(game);
  const events = run(game, 1);
  expect(yardOf(game, 'warden')).toHaveLength(0);
  expect(game.script.fired['yard-clear']).toBeTypeOf('number');
  expect(game.script.fired['warden-warn']).toBeUndefined();
  expect(
    events.some(
      event => event.kind === 'script' && event.event.kind === 'radio' && event.event.line === 'm1.yard-clear',
    ),
  ).toBe(true);
});

test('the yard’s securing warns for warnDelay and then warnSec, and the warden comes out facing the mech (SB-2318)', () => {
  const game = newPlayGame(M1B_HAND);
  game.armor = MECH_TUNE.armor;
  game.mech.x = 0;
  game.mech.z = -80;
  game.mech.y = 0;
  game.mech.grounded = true;
  run(game, 1);
  // the infantry has taken the yard
  sendToScript(game, { kind: 'sectorSecured', sector: 'yard' });
  expect(game.script.fired['yard-secured']).toBeTypeOf('number');

  // the warning waits warnDelay after the securing
  let warned: GameEvent[] = [];
  for (let i = 0; i < framesOf(WARDEN_INTRO.warnDelay + 0.5) && game.script.fired['warden-warn'] === undefined; i++) {
    warned = run(game, 1);
  }
  expect(game.script.fired['warden-warn']).toBeTypeOf('number');
  const delay = (game.script.fired['warden-warn'] ?? 0) - (game.script.fired['yard-secured'] ?? 0);
  expect(delay).toBeCloseTo(WARDEN_INTRO.warnDelay, 1);
  expect(warned.some(event => event.kind === 'wardenWarn')).toBe(true);
  expect(
    warned.some(
      event => event.kind === 'script' && event.event.kind === 'radio' && event.event.line === 'm1.warden-warn',
    ),
  ).toBe(true);
  expect(yardOf(game, 'warden')).toHaveLength(0);

  // it comes out warnSec after the warning starts
  for (let i = 0; i < framesOf(WARDEN_INTRO.warnSec + 0.5) && yardOf(game, 'warden').length === 0; i++) {
    run(game, 1);
  }
  const warden = yardOf(game, 'warden');
  expect(warden).toHaveLength(1);
  const warn = (game.script.fired['warden-out'] ?? 0) - (game.script.fired['warden-warn'] ?? 0);
  expect(warn).toBeCloseTo(WARDEN_INTRO.warnSec, 1);
  expect(warden[0]).toMatchObject({ kind: 'warden', hp: ENEMIES.warden.hp });
  expect({ x: warden[0].x, z: warden[0].z }).toEqual(M1B_HAND.spawns['warden'][0]);
  expect(game.script.spawned).toContain('warden');
  // its front starts on the mech, not on the land behind it
  expect(warden[0].yaw).toBeCloseTo(Math.atan2(warden[0].x - game.mech.x, warden[0].z - game.mech.z), 3);
});

test('an ally’s shot turns the warden toward that ally when it stands nearer than the mech (SB-2318)', () => {
  const game = newPlayGame(M1B_HAND);
  game.armor = MECH_TUNE.armor;
  game.mech.x = 0;
  game.mech.z = -40;
  game.mech.y = 0;
  game.mech.grounded = true;
  game.rects = [];
  game.propBoxes = [];
  game.targets = [];
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, -30)];
  const warden = game.enemies[0];
  if (!warden.warden) throw new Error('the warden has no state');
  warden.warden.phase = 'burst';
  warden.warden.burstLeft = 0;
  warden.warden.timer = 999;
  warden.warden.mortarT = 999;
  // one ally stands 5 m off its flank, nearer than the mech 10 m away, and shoots
  const ally = game.allies.find(entry => entry.id === 'cover-b1');
  if (ally === undefined) throw new Error('the game has no cover-b1');
  game.allies = [ally];
  ally.x = -5;
  ally.z = -30;
  ally.way = [{ x: -5, z: -30 }];
  ally.next = 1;
  ally.fireT = 0;
  const before = warden.hp;
  run(game, 1);
  expect(warden.hp).toBeLessThan(before);
  // it turns from the mech (yaw 0) toward the ally on -x (yaw pi / 2)
  run(game, Math.round(0.8 / DT));
  expect(warden.yaw).toBeGreaterThan(0.5);
  // the ally's shot stops holding it: it turns back to the mech
  ally.fireT = 999;
  warden.warden.allyT = 0;
  run(game, Math.round(1.5 / DT));
  expect(Math.abs(warden.yaw)).toBeLessThan(0.1);
});

test('a support shot from the warden’s front takes its front share and the allies’ own (SB-2318)', () => {
  const game = newPlayGame(M1B_HAND);
  game.sectors = null;
  game.trickle = null;
  game.armor = Number.MAX_SAFE_INTEGER;
  const hold = SECTOR_TUNE.startHoldZ;
  game.battle.crowd.holdZ = hold;
  game.battle.crowd.soldiers.forEach((soldier, i) => {
    soldier.alive = i < 12;
    soldier.z = hold;
    soldier.x = 0;
  });
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, hold - 30)];
  const warden = game.enemies[0];
  if (!warden.warden) throw new Error('the warden has no state');
  // it faces the infantry line (+z), so their shot lands on the front plate; it stands still in a stagger
  warden.yaw = Math.PI;
  warden.warden.phase = 'stagger';
  warden.warden.timer = 999;
  warden.warden.exposed = 0;
  game.allies = [];
  game.supportT = 0;
  const full = warden.hp;
  step(game, IDLE, DT);
  expect(game.events.some(event => event.kind === 'supportFire')).toBe(true);
  // twelve arrived soldiers make the factor 1
  // the share is of WARDEN_TUNE.allyRefHp, not of its full health, so its health does not scale the infantry's shots
  const expected = supportDamage(WARDEN_TUNE.allyRefHp, 1) * WARDEN_TUNE.frontMul * WARDEN_TUNE.allyDamageMul;
  expect(full - warden.hp).toBeCloseTo(expected, 6);
  // the shot left its attention on the infantry
  expect(warden.warden.allyT).toBe(WARDEN_TUNE.allyAggroSec);
  expect(warden.warden.allyZ).toBe(hold);
  // the suppression the other enemies get is set too
  expect(warden.suppressT).toBeCloseTo(SUPPORT_TUNE.suppressSec, 6);
});

// How long the infantry's twelve shooters alone leave the warden standing while it faces them (s)
const INFANTRY_ALONE_SEC = 25;

test('the infantry alone does not bring the warden down while it faces them (SB-2318)', () => {
  const game = newPlayGame(M1B_HAND);
  game.sectors = null;
  game.trickle = null;
  const hold = SECTOR_TUNE.startHoldZ;
  game.battle.crowd.holdZ = hold;
  game.battle.crowd.soldiers.forEach((soldier, i) => {
    soldier.alive = i < 12;
    soldier.z = hold;
    soldier.x = (i - 6) * 1.5;
  });
  game.allies = [];
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, hold - 30)];
  const warden = game.enemies[0];
  if (!warden.warden) throw new Error('the warden has no state');
  // it faces the line (+z) and stands still in a stagger, so every shot lands on its front plate
  warden.yaw = Math.PI;
  warden.warden.phase = 'stagger';
  warden.warden.timer = 999;
  warden.warden.exposed = 0;
  game.mech.x = 0;
  game.mech.z = hold + 60;
  for (let i = 0; i < Math.round(INFANTRY_ALONE_SEC / DT); i++) {
    game.armor = MECH_TUNE.armor;
    game.shells = [];
    game.barrages = [];
    game.aimed = null;
    step(game, IDLE, DT);
  }
  expect(warden.hp).toBeGreaterThan(0);
  expect(warden.hp).toBeLessThan(ENEMIES.warden.hp);
});

test('the same shots leave more health from the front than from the closed back (SB-2360)', () => {
  const shots = 4;
  const front = shootFrom(0, 0, 1, shots);
  const back = shootFrom(0, 0, -1, shots);
  expect(front).toBeGreaterThan(back);
  // 10 a shot: a quarter from the front, the whole from the back while the plate is closed
  expect(front).toBe(ENEMIES.warden.hp - shots * 10 * 0.25);
  expect(back).toBe(ENEMIES.warden.hp - shots * 10 * WARDEN_TUNE.sideMul);
});

test('the flank takes the whole share and the open back doubles it (SB-2360)', () => {
  const shots = 4;
  const hit = (dx: number, dz: number, exposed = 0): number => ENEMIES.warden.hp - shootFrom(0, dx, dz, shots, exposed);
  // 10 a shot: the flank takes it whole, and while the plate is open the back doubles it
  expect(hit(1, 0)).toBe(shots * 10 * WARDEN_TUNE.sideMul);
  expect(hit(-1, 0)).toBe(shots * 10 * WARDEN_TUNE.sideMul);
  expect(hit(0, -1, 1)).toBe(shots * 10 * WARDEN_TUNE.backMul);
});

test('a charge stopped by a wall exposes the back for its stagger', () => {
  const game = newPlayGame(M1B_HAND);
  game.mech.x = 0;
  game.mech.z = 0;
  game.mech.y = 0;
  game.mech.grounded = true;
  game.propBoxes = [];
  game.targets = [];
  game.rects = [{ x: 0, z: -20, halfW: 20, halfD: 1, yaw: 0, top: 6 }];
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, -30)];
  const warden = game.enemies[0];
  if (!warden.warden) throw new Error('the warden has no state');
  warden.yaw = Math.PI;
  warden.warden.phase = 'charge';
  warden.warden.timer = 0;
  warden.warden.chargeLeft = 25;

  let exposedAt = -1;
  for (let i = 0; i < Math.round(2 / DT) && exposedAt < 0; i++) {
    run(game, 1);
    if ((warden.warden?.exposed ?? 0) > 0) exposedAt = i;
  }
  expect(exposedAt).toBeGreaterThanOrEqual(0);
  expect(warden.warden?.phase).toBe('stagger');
  expect(warden.warden?.exposed).toBeCloseTo(WARDEN_TUNE.charge.stagger, 6);
  // it stopped at the wall's face and did not go through
  expect(warden.z).toBeGreaterThan(-24);
  // it stays exposed for the whole stagger, then chooses again
  for (let i = 0; i < Math.round(WARDEN_TUNE.charge.stagger / DT) - 1; i++) run(game, 1);
  expect(warden.warden?.exposed).toBeGreaterThan(0);
  for (let i = 0; i < 3 && String(warden.warden?.phase) === 'stagger'; i++) run(game, 1);
  expect(warden.warden?.exposed).toBeLessThan(1e-9);
  expect(warden.warden?.phase).not.toBe('stagger');
});

test('the frame the second stage comes slows the world and queues its radio line (SB-2341)', () => {
  const { game, warden } = fightAt(0);
  game.slow = null;
  // keep an earlier line on the band, so this frame's line waits in the queue
  game.radio = { line: 'm1.warden', time: game.time };
  game.radioQueue = [];
  warden.hp = ENEMIES.warden.hp * (WARDEN_TUNE.stage2At - 0.01);
  const events = run(game, 1);
  expect(events.some(event => event.kind === 'wardenStage' && event.stage === 2)).toBe(true);
  expect(game.slow).toEqual({ left: WARDEN_STAGE_FX.slowSec, scale: WARDEN_STAGE_FX.slowScale });
  expect(game.radioQueue.some(entry => entry.line === 'm1.warden-stage2')).toBe(true);
  expect(RADIO_WEIGHT['m1.warden-stage2']).toBe('high');
});

test('the third stage slows and queues its line, but a stronger slow already running stays (SB-2341)', () => {
  const first = fightAt(0);
  first.game.slow = null;
  first.game.radio = { line: 'm1.warden', time: first.game.time };
  first.game.radioQueue = [];
  first.warden.hp = ENEMIES.warden.hp * (WARDEN_TUNE.stage3At - 0.01);
  const events = run(first.game, 1);
  expect(events.some(event => event.kind === 'wardenStage' && event.stage === 3)).toBe(true);
  expect(first.game.slow).toEqual({ left: WARDEN_STAGE_FX.slowSec, scale: WARDEN_STAGE_FX.slowScale });
  expect(first.game.radioQueue.some(entry => entry.line === 'm1.warden-stage3')).toBe(true);
  expect(RADIO_WEIGHT['m1.warden-stage3']).toBe('high');

  const second = fightAt(0);
  second.game.slow = { left: 1, scale: 0.1 };
  second.game.radio = { line: 'm1.warden', time: second.game.time };
  second.game.radioQueue = [];
  second.warden.hp = ENEMIES.warden.hp * (WARDEN_TUNE.stage3At - 0.01);
  run(second.game, 1);
  // the frame takes its own share off the clock, but the stronger slow is not replaced
  expect(second.game.slow?.scale).toBe(0.1);
  expect(second.game.slow?.left).toBeCloseTo(1 - DT, 6);
  expect(second.game.radioQueue.some(entry => entry.line === 'm1.warden-stage3')).toBe(true);
});

test(
  'the warden smokes for three seconds and reports one `wardenDown`',
  () => {
    const { game, warden } = fightAt(0);
    warden.hp = 0;
    const downs: GameEvent[] = [];
    for (let i = 0; i < Math.round(4 / DT); i++) {
      game.armor = MECH_TUNE.armor;
      game.shells = [];
      step(game, IDLE, DT);
      downs.push(...game.events.filter(event => event.kind === 'wardenDown'));
      if (i < Math.round(2.5 / DT)) expect(game.events.some(event => event.kind === 'wardenDown')).toBe(false);
    }
    expect(downs).toHaveLength(1);
    expect(downs[0]).toMatchObject({ kind: 'wardenDown', id: 'warden-1', x: warden.x, z: warden.z });
  },
  LONG,
);

test('a shot from the front takes the back plate’s double while the warden is exposed', () => {
  const open = (exposed: number): number => {
    const { game, warden } = fightAt(0);
    if (!warden.warden) throw new Error('the warden has no state');
    warden.warden.exposed = exposed;
    const z = warden.z - (ENEMIES.warden.radius + 4);
    game.bullets.push({ weapon: 'autocannon', x: warden.x, y: 3, z, dx: 0, dy: 0, dz: 1, left: 20 });
    run(game, 1);
    return ENEMIES.warden.hp - warden.hp;
  };
  expect(open(0)).toBe(10 * WARDEN_TUNE.frontMul);
  expect(open(1)).toBe(10 * WARDEN_TUNE.backMul);
});

test('a charge that meets the mech takes charge.damage off its armour and pushes it aside once', () => {
  const game = newPlayGame(M1B_HAND);
  game.mech.x = 0;
  game.mech.z = -12;
  game.mech.y = 0;
  game.mech.grounded = true;
  // the mech stands past the front, where the trickle would come out ahead of it (SB-2331); only the charge hurts here
  game.trickle = null;
  game.rects = [];
  game.propBoxes = [];
  game.targets = [];
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, -30)];
  const warden = game.enemies[0];
  if (!warden.warden) throw new Error('the warden has no state');
  warden.yaw = Math.PI;
  warden.warden.phase = 'charge';
  warden.warden.timer = 0;
  warden.warden.chargeLeft = WARDEN_TUNE.charge.distance;
  let hits = 0;
  let pushedTo = -1;
  for (let i = 0; i < Math.round(2 / DT); i++) {
    game.shells = [];
    game.barrages = [];
    game.aimed = null;
    game.battery.on = false;
    game.mines = [];
    const before = game.armor;
    game.mech.x = pushedTo < 0 ? 0 : game.mech.x;
    game.mech.z = -12;
    step(game, IDLE, DT);
    if (game.armor < before) {
      hits++;
      expect(before - game.armor).toBe(WARDEN_TUNE.charge.damage);
      expect(game.events.some(event => event.kind === 'damaged' && event.amount === WARDEN_TUNE.charge.damage)).toBe(
        true,
      );
      pushedTo = Math.abs(game.mech.x);
    }
  }
  expect(hits).toBe(1);
  expect(pushedTo).toBeCloseTo(WARDEN_TUNE.charge.push, 3);
});

test('the game steps a warden through stepWarden only: it does not wake, and it does not fire during its walk-out', () => {
  const game = newPlayGame(M1B_HAND);
  game.mech.x = 0;
  game.mech.z = 0;
  game.mech.y = 0;
  game.mech.grounded = true;
  game.rects = [];
  game.propBoxes = [];
  game.targets = [];
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, -30)];
  const warden = game.enemies[0];
  let bullets = 0;
  for (let i = 0; i < Math.round((WARDEN_TUNE.walkOutSec - 0.3) / DT); i++) {
    run(game, 1);
    bullets += game.bullets.filter(bullet => 'enemy' in bullet && bullet.enemy === 'warden').length;
  }
  expect(warden.warden?.phase).toBe('walkout');
  expect(bullets).toBe(0);
  // stepEnemy is what sets `awake` (and what would have fired at this range), and it never ran
  expect(warden.awake).toBe(false);
});
