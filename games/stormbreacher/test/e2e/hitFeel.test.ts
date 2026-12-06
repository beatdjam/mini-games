// The hit flash and the kill mark in the page (SB-2400): a mech's shot lights the enemy's copy for the flash's seconds,
// and a kill the mech made leaves a mark that spreads and goes. The game is drawn by hand, as impact.test does.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { boot } from '../../src/app/boot.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { HIT_FEEL_TUNE } from '../../src/data/tune.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { newGame, type GameEvent } from '../../src/logic/game.ts';
import { buildPlayView, drawPlay } from '../../src/view/play.ts';
// loads the language files and boots the page, as the real page does
import '../../src/main.ts';

beforeAll(async () => {
  await page.viewport(1280, 720);
  boot();
});

const hitOf = (id: string, x: number, z: number): GameEvent => ({
  kind: 'hit',
  x,
  y: 1,
  z,
  weapon: 'autocannon',
  target: null,
  prop: null,
  enemy: id,
  mech: false,
  deflected: false,
});

test('a hit enemy lights up for the flash and a kill leaves a mark that goes', () => {
  const game = newGame(M1B_HAND);
  const enemy = newEnemy('flash-target', 'test', 'grunt', game.mech.x, game.mech.z - 6);
  game.enemies = [enemy];
  const view = buildPlayView(game);

  // the copy of the one grunt on screen; the instance's colour is the one the frame wrote
  const litMesh = () => {
    const part = view.enemies.grunt.parts.find(candidate => candidate.mesh.count > 0);
    if (part === undefined) throw new Error('the grunt was not drawn');
    return part.mesh;
  };
  const colour = (): { r: number; g: number; b: number } => {
    const buffer = litMesh().instanceColor;
    if (buffer === null) throw new Error('the grunt mesh has no instance colours');
    return { r: buffer.getX(0), g: buffer.getY(0), b: buffer.getZ(0) };
  };

  game.events = [];
  drawPlay(view, game, 0);
  // as painted: the instance colour multiplies by white and leaves the shape's own colours
  expect(colour()).toEqual({ r: 1, g: 1, b: 1 });

  // the shot lands: the copy's colour lifts toward white
  game.events = [hitOf(enemy.id, enemy.x, enemy.z)];
  drawPlay(view, game, 0);
  expect(colour().r).toBeGreaterThan(1);

  // the flash is gone once its seconds have passed
  game.time += HIT_FEEL_TUNE.flashSec;
  game.events = [];
  drawPlay(view, game, 0);
  expect(colour()).toEqual({ r: 1, g: 1, b: 1 });

  // the mech's killing shot leaves a mark, and the mark has gone after its own seconds
  game.events = [hitOf(enemy.id, enemy.x, enemy.z), { kind: 'enemyDown', id: enemy.id, x: enemy.x, y: 0, z: enemy.z }];
  drawPlay(view, game, 0);
  expect(view.killMarks.marks).toHaveLength(1);
  game.events = [];
  drawPlay(view, game, HIT_FEEL_TUNE.killMark.sec);
  expect(view.killMarks.marks).toHaveLength(0);
});
