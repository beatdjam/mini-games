import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { MECH_TUNE } from '../../src/data/tune.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { step, type GameInput } from '../../src/logic/game.ts';
import { playLogText } from '../../src/logic/playLog.ts';
import { seed } from '../../src/logic/rng.ts';
import { clearInfantry, holdAlliesFire, newPlayGame } from './playGame.ts';

const DT = 1 / 60;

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

test('the mech’s main gun and an ally’s shot are counted as their own killers', () => {
  seed(7);
  const game = newPlayGame(M1B_HAND);
  clearInfantry(game);
  holdAlliesFire(game);
  game.enemies = [];
  const mainFoe = newEnemy('log-main', 'log-wave', 'grunt', 0, 150);
  mainFoe.hp = 1;
  game.enemies.push(mainFoe);
  const aim = { ox: 0, oy: game.mech.y + MECH_TUNE.chestHeight, oz: game.mech.z, dx: 0, dy: 0, dz: -1 };
  for (let i = 0; i < 240 && mainFoe.hp > 0; i++) step(game, { ...idle, fire: true, aim }, DT);
  expect(mainFoe.hp).toBe(0);
  expect(game.playLog.kills['mech-main']).toBe(1);
  expect(game.playLog.sectors[0].kills['mech-main']).toBe(1);

  // one ally shoots the next enemy: the others keep their fire back, so only this shot can take it down
  game.enemies = [];
  const ally = game.allies.find(entry => !entry.down);
  if (!ally) throw new Error('the sortie has no standing ally');
  ally.fireT = 0;
  const allyFoe = newEnemy('log-ally', 'log-wave', 'grunt', ally.x, ally.z - 5);
  allyFoe.hp = 1;
  allyFoe.awake = true;
  game.enemies.push(allyFoe);
  for (let i = 0; i < 10 && allyFoe.hp > 0; i++) step(game, idle, DT);
  expect(allyFoe.hp).toBe(0);
  expect(game.playLog.kills.ally).toBe(1);
});

test('securing a sector puts its time in the sector table', () => {
  const game = newPlayGame(M1B_HAND);
  if (game.sectors === null) throw new Error('the sortie has no sectors');
  game.sectors.phase[0] = 'advancing';
  for (const soldier of game.battle.crowd.soldiers) {
    soldier.alive = true;
    soldier.post = null;
    soldier.z = 130;
  }
  step(game, idle, DT);
  expect(game.sectors.securedAt[0]).toBeGreaterThanOrEqual(0);
  expect(game.playLog.sectors[0].securedAt).toBe(game.sectors.securedAt[0]);
  expect(game.playLog.sectors[1].frontAt).toBe(game.sectors.frontAt[1]);
  const text = playLogText(game.playLog, {
    version: null,
    mission: 'M1',
    outcome: 'cleared',
    time: game.time,
    retries: 0,
  });
  expect(text).toContain('| 浜 | 0:00 | 0:00 | — | 0 | 0 | 0 |');
  expect(text).toContain('| 第1線 | 0:00 | — | — | 0 | 0 | 0 |');
});
