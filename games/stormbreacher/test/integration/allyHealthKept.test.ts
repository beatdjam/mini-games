// An ally's health, and whether it has called that it is hit, survive a suspend and a checkpoint (SB-2302, 2303): a mech the
// enemy has worn down must come back worn down, and must not call "hit" a second time, whether the player resumes the
// sortie or retries from a checkpoint.
import { expect, test } from 'vitest';
import { ALLY_HP_TUNE } from '../../src/data/allies.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { retryFromCheckpoint, sendToScript, step, type GameInput, type GameModel } from '../../src/logic/game.ts';
import { restoreSuspend, suspendOf } from '../../src/logic/suspend.ts';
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
const WORN = 13; // the health the test leaves a mech with (the same for each so the compare reads plainly)

// Breaks both pillboxes, which fires cp1 and takes the checkpoint.
function breakPillboxes(game: GameModel): void {
  for (const id of ['pillbox-1', 'pillbox-2']) {
    const target = game.targets.find(t => t.id === id);
    if (!target) throw new Error(`the map has no ${id}`);
    target.hp = 0;
    sendToScript(game, { kind: 'destroyed', target: id });
  }
}

test('a suspend keeps each ally’s health, the worn-down one and the whole one', () => {
  const game = newPlayGame(M1B_HAND);
  step(game, IDLE, DT);
  const worn = game.allies.find(ally => ally.id === 'cover-b1');
  if (!worn) throw new Error('the sortie has no cover-b1');
  worn.hp = WORN;
  worn.hurtCalled = true;
  const back = restoreSuspend(JSON.parse(JSON.stringify(suspendOf(game))));
  if (!back) throw new Error('the suspend did not read back');
  expect(back.allies.find(ally => ally.id === 'cover-b1')?.hp).toBe(WORN);
  expect(back.allies.find(ally => ally.id === 'cover-b1')?.hurtCalled).toBe(true);
  expect(back.allies.find(ally => ally.id === 'cover-b3')?.hurtCalled).toBe(false);
  expect(back.allies.find(ally => ally.id === 'cover-b3')?.hp).toBe(ALLY_HP_TUNE.scout);
});

test('a checkpoint keeps each ally’s health as it was when taken, and retrying brings it back', () => {
  const game = newPlayGame(M1B_HAND);
  step(game, IDLE, DT);
  const worn = game.allies.find(ally => ally.id === 'cover-b2');
  if (!worn) throw new Error('the sortie has no cover-b2');
  worn.hp = WORN;
  worn.hurtCalled = true;
  breakPillboxes(game);
  // health lost after the checkpoint does not reach the checkpoint's copy
  worn.hp = 1;
  worn.hurtCalled = false;
  expect(game.checkpoint?.allies.find(ally => ally.id === 'cover-b2')?.hp).toBe(WORN);
  const again = retryFromCheckpoint(game);
  expect(again.allies.find(ally => ally.id === 'cover-b2')?.hp).toBe(WORN);
  expect(again.allies.find(ally => ally.id === 'cover-b2')?.hurtCalled).toBe(true);
});
