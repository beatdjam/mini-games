// The mid boss's third stage throws the front plate's pieces (SB-2341): they come into the scene on the frame the stage
// goes up and are gone a few seconds later.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import * as THREE from 'three';
import { scene } from '@engine/render/index.ts';
import { boot } from '../../src/app/boot.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { WARDEN_STAGE_FX, WARDEN_TUNE } from '../../src/data/warden.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { newGame, step, type GameInput } from '../../src/logic/game.ts';
import { buildPlayView, drawPlay } from '../../src/view/play.ts';
import { WARDEN_STAGE_MESH_NAME } from '../../src/view/wardenStage.ts';
// loads the language files and boots the page, as the real page does
import '../../src/main.ts';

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

beforeAll(async () => {
  await page.viewport(1280, 720);
  boot();
});

test('the third stage throws plates that show, then go within a few seconds', () => {
  const game = newGame(M1B_HAND);
  game.enemies = [newEnemy('warden-1', 'warden', 'warden', 0, -118)];
  game.trickle = null;
  const warden = game.enemies[0];
  warden.hp = ENEMIES.warden.hp * (WARDEN_TUNE.stage3At - 0.01);
  const view = buildPlayView(game);

  // one frame of the game lets the stage go up; the view draws that same frame's event
  step(game, IDLE, DT);
  expect(game.events.some(event => event.kind === 'wardenStage' && event.stage === 3)).toBe(true);
  drawPlay(view, game, DT);
  const plates = scene.getObjectByName(WARDEN_STAGE_MESH_NAME);
  if (!(plates instanceof THREE.InstancedMesh)) throw new Error('the stage plates are not in the scene');
  expect(plates.count).toBe(WARDEN_STAGE_FX.fragment.count);
  expect(plates.visible).toBe(true);

  // the plates fall to the ground and go in fragment.life seconds
  const frames = Math.ceil(WARDEN_STAGE_FX.fragment.life / DT) + 30;
  for (let i = 0; i < frames; i++) {
    game.events = [];
    drawPlay(view, game, DT);
  }
  expect(plates.count).toBe(0);
  expect(plates.visible).toBe(false);
});
