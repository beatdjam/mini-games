// The radio queue's own rules (SB-2314): a line that has waited too long is dropped, a high line cuts ahead and is never
// dropped for age, a line about a sector is dropped once the front moves past it, and a delayed line does not hold up the
// ones behind it.
import { expect, test } from 'vitest';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { RADIO_TUNE } from '../../src/data/script.ts';
import { M1_SECTORS } from '../../src/data/sectors.ts';
import { newGame, queueRadio, stepRadio, type GameModel } from '../../src/logic/game.ts';
import { hudModel } from '../../src/logic/hud.ts';
import { seed } from '../../src/logic/rng.ts';

const DT = 1 / 60;

// A game with nothing on the band and no cutscene, so the queue is the only thing a test reads.
function quietGame(): GameModel {
  seed(7);
  const game = newGame(M1B_HAND);
  game.script.cutscene = null;
  game.radio = null;
  game.radioQueue = [];
  return game;
}

test('a normal line that has waited longer than staleSec is dropped', () => {
  const game = quietGame();
  queueRadio(game, 'm1.depot-hint');
  game.time = RADIO_TUNE.staleSec.normal;
  stepRadio(game, DT);
  expect(game.radio?.line).toBe('m1.depot-hint');

  game.radio = null;
  queueRadio(game, 'm1.depot-hint');
  game.time += RADIO_TUNE.staleSec.normal + 0.01;
  stepRadio(game, DT);
  expect(game.radio).toBeNull();
  expect(game.radioQueue).toHaveLength(0);
});

test('a low line is dropped sooner than a normal one', () => {
  expect(RADIO_TUNE.staleSec.low).toBeLessThan(RADIO_TUNE.staleSec.normal);
  const game = quietGame();
  queueRadio(game, 'm1.man-down');
  game.time = RADIO_TUNE.staleSec.low + 0.01;
  stepRadio(game, DT);
  expect(game.radio).toBeNull();
  expect(game.radioQueue).toHaveLength(0);
});

test('a high line cuts ahead of the waiting lines and is never dropped for age', () => {
  const game = quietGame();
  queueRadio(game, 'm1.depot-hint');
  queueRadio(game, 'm1.line2-hold', 0, 'm1.callout.line2-hold');
  stepRadio(game, DT);
  expect(game.radio?.line).toBe('m1.line2-hold');

  game.radio = null;
  game.radioQueue = [];
  queueRadio(game, 'm1.warden');
  game.time += RADIO_TUNE.staleSec.normal * 10;
  stepRadio(game, DT);
  expect(game.radio).toEqual({ line: 'm1.warden', time: game.time });
});

test('a full queue makes room for a high line by dropping the lightest, oldest wait', () => {
  const game = quietGame();
  for (let i = 0; i < RADIO_TUNE.maxPending; i++) {
    queueRadio(game, i === 0 ? 'm1.man-down' : 'm1.depot-hint');
  }
  queueRadio(game, 'm1.warden');
  expect(game.radioQueue).toHaveLength(RADIO_TUNE.maxPending);
  expect(game.radioQueue.some(entry => entry.line === 'm1.man-down')).toBe(false);
  expect(game.radioQueue[0].line).toBe('m1.warden');
});

test('a secured sector’s line waits behind another high line and is never dropped for age', () => {
  const game = quietGame();
  queueRadio(game, 'm1.warden');
  queueRadio(game, 'm1.sector-secured-counter', 0, undefined, M1_SECTORS[0].id);
  stepRadio(game, DT);
  expect(game.radio?.line).toBe('m1.warden');
  expect(game.radioQueue.some(entry => entry.line === 'm1.sector-secured-counter')).toBe(true);

  game.radio = null;
  game.time += RADIO_TUNE.staleSec.normal * 10;
  stepRadio(game, DT);
  expect(game.radio).toEqual({
    line: 'm1.sector-secured-counter',
    time: game.time,
    sector: M1_SECTORS[0].id,
  });
});

test('a queue of high lines only is not broken up for a normal line', () => {
  const game = quietGame();
  for (let i = 0; i < RADIO_TUNE.maxPending; i++) queueRadio(game, 'm1.warden');
  queueRadio(game, 'm1.depot-hint');
  expect(game.radioQueue).toHaveLength(RADIO_TUNE.maxPending);
  expect(game.radioQueue.every(entry => entry.line === 'm1.warden')).toBe(true);
});

test('a sector line is dropped once the front has moved past its sector', () => {
  const game = quietGame();
  const sectors = game.sectors;
  if (sectors === null) throw new Error('the game has no sectors');
  sectors.frontAt.fill(-1);
  sectors.frontAt[0] = 0;
  queueRadio(game, 'm1.sector-line-closed', 0, undefined, M1_SECTORS[0].id);
  expect(game.radioQueue[0].front).toBe(0);

  // the beach is secured: line 1 is the front now, and the beach's line is out of date
  sectors.frontAt[1] = 1;
  stepRadio(game, DT);
  expect(game.radio).toBeNull();
  expect(game.radioQueue).toHaveLength(0);
});

test('a secured sector’s line waits until the next sector is secured', () => {
  const game = quietGame();
  const sectors = game.sectors;
  if (sectors === null) throw new Error('the game has no sectors');
  sectors.frontAt.fill(-1);
  sectors.frontAt[0] = 0;
  sectors.frontAt[1] = 1; // the beach has just been secured, so line 1 is the front
  queueRadio(game, 'm1.sector-secured', 0, undefined, M1_SECTORS[0].id);
  expect(game.radioQueue[0].front).toBe(1);

  // a busy band keeps the line waiting; line 1's securing is what makes it old
  game.time = RADIO_TUNE.minSec;
  game.radio = { line: 'm1.depot-hint', time: game.time };
  stepRadio(game, DT);
  expect(game.radioQueue).toHaveLength(1);
  sectors.frontAt[2] = game.time;
  stepRadio(game, DT);
  expect(game.radioQueue).toHaveLength(0);
});

test('a sector line carries its sector for the HUD', () => {
  const game = quietGame();
  queueRadio(game, 'm1.sector-secured', 0, undefined, M1_SECTORS[0].id);
  stepRadio(game, DT);
  expect(hudModel(game).radio).toBe('m1.sector-secured');
  expect(hudModel(game).radioSector).toBe(M1_SECTORS[0].id);
});

test('a delayed line at the head does not hold up the lines behind it', () => {
  const game = quietGame();
  queueRadio(game, 'm1.line1-cheer', 30);
  queueRadio(game, 'm1.depot-hint');
  stepRadio(game, DT);
  expect(game.radio?.line).toBe('m1.depot-hint');
  expect(game.radioQueue.some(entry => entry.line === 'm1.line1-cheer')).toBe(true);
});

test('a delayed line is not stale while it is held off the band', () => {
  const game = quietGame();
  queueRadio(game, 'm1.line1-cheer', 2);
  game.time = 2 + RADIO_TUNE.staleSec.low - 0.1;
  stepRadio(game, DT);
  expect(game.radio?.line).toBe('m1.line1-cheer');
});

test('a full queue drops a new light line rather than a heavier wait', () => {
  const game = quietGame();
  for (let i = 0; i < RADIO_TUNE.maxPending; i++) queueRadio(game, 'm1.depot-hint');
  queueRadio(game, 'm1.man-down');
  expect(game.radioQueue.some(entry => entry.line === 'm1.man-down')).toBe(false);
  expect(game.radioQueue).toHaveLength(RADIO_TUNE.maxPending);
});
