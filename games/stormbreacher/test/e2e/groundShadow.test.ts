import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import * as THREE from 'three';
import { scene } from '@engine/render/index.ts';
import { currentGame, startSortie } from '../../src/app/play.ts';
import { boot } from '../../src/app/boot.ts';
import { newEnemy } from '../../src/logic/enemies.ts';
import { sendToScript } from '../../src/logic/game.ts';
import { groundShadowMeshName, type GroundShadowMeshKind } from '../../src/view/groundShadow.ts';
import { steps } from './steps.ts';
// loads the language files and boots the page, as the real page does
import '../../src/main.ts';

// The tests share one page: this starts the sortie again directly.
beforeAll(async () => {
  await page.viewport(1280, 720);
  boot();
});

function game() {
  const current = currentGame();
  if (!current) throw new Error('the sortie has not started');
  return current;
}

function shadow(kind: GroundShadowMeshKind): THREE.InstancedMesh {
  const mesh = scene.getObjectByName(groundShadowMeshName(kind));
  if (!(mesh instanceof THREE.InstancedMesh)) throw new Error(`the ${kind} shadow is not in the scene`);
  return mesh;
}

const place = new THREE.Vector3();
const matrix = new THREE.Matrix4();

// The follow eases from the cutscene's camera, out at sea, to the quarter view behind the mech; two seconds of the game's
// time take it to the play pose.
const SETTLE_STEPS = 120;

test('the contact shadows follow the scene’s mechs and enemies', () => {
  startSortie();
  game().trickle = null;
  steps(1);
  sendToScript(game(), { kind: 'skip' });
  steps(SETTLE_STEPS);
  const current = game();

  // one shadow under the player's mech, at the place the model was put
  expect(shadow('mech').count).toBe(1);
  shadow('mech').getMatrixAt(0, matrix);
  place.setFromMatrixPosition(matrix);
  expect(place.x).toBeCloseTo(current.mech.x, 4);
  expect(place.z).toBeCloseTo(current.mech.z, 4);

  // one under every enemy of the scene: the soldiers and the nests in one mesh, the mid boss in its own
  expect(shadow('enemy').count + shadow('warden').count).toBe(current.enemies.length);
  expect(shadow('warden').count).toBe(current.enemies.filter(enemy => enemy.kind === 'warden').length);
  shadow('enemy').getMatrixAt(0, matrix);
  place.setFromMatrixPosition(matrix);
  expect(place.x).toBeCloseTo(current.enemies[0].x, 4);
  expect(place.z).toBeCloseTo(current.enemies[0].z, 4);

  // the map's large things keep one shadow each: the pillboxes' count comes from the map
  expect(shadow('pillbox').count).toBe(current.map.targets.filter(target => target.kind === 'pillbox').length);

  // a mid boss put out beside the mech takes its own shadow, and the two enemy meshes still cover every enemy
  const before = shadow('warden').count;
  current.enemies.push(newEnemy('shadow-warden', 'warden', 'warden', current.mech.x, current.mech.z - 12));
  steps(1);
  expect(shadow('warden').count).toBe(before + 1);
  expect(shadow('enemy').count + shadow('warden').count).toBe(game().enemies.length);
});
