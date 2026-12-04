// The ground the allies hold and the front line on it (SB-2322): the secured sectors' bands appear as they are secured,
// and the line follows the infantry's waiting line.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import * as THREE from 'three';
import { scene } from '@engine/render/index.ts';
import { HELD_GROUND_TUNE } from '../../src/data/heldGround.ts';
import { M1_SECTORS } from '../../src/data/sectors.ts';
import { sendToScript } from '../../src/logic/game.ts';
import { sectorBand } from '../../src/logic/frontGauge.ts';
import { currentGame, startSortie } from '../../src/app/play.ts';
import { boot } from '../../src/app/boot.ts';
import { FRONT_LINE_MESH_NAME, HELD_GROUND_MESH_NAME } from '../../src/view/heldGround.ts';
import { steps } from './steps.ts';
// loads the language files and boots the page, as the real page does
import '../../src/main.ts';

beforeAll(async () => {
  await page.viewport(1280, 720);
  boot();
});

const matrix = new THREE.Matrix4();
const place = new THREE.Vector3();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();

// The held ground's mesh in the scene.
function heldGroundMesh(): THREE.InstancedMesh {
  const mesh = scene.getObjectByName(HELD_GROUND_MESH_NAME);
  if (!(mesh instanceof THREE.InstancedMesh)) throw new Error('the sortie has no held ground in the scene');
  return mesh;
}

// The front line's mesh in the scene.
function frontLineMesh(): THREE.Mesh {
  const line = scene.getObjectByName(FRONT_LINE_MESH_NAME);
  if (!(line instanceof THREE.Mesh)) throw new Error('the sortie has no front line in the scene');
  return line;
}

test('the sortie starts with no held ground and shows the beach band once it is secured', () => {
  startSortie();
  const game = currentGame();
  if (!game) throw new Error('the sortie has not started');
  const sectors = game.sectors;
  if (sectors === null) throw new Error('the sortie has no sectors');
  steps(1);
  const fills = heldGroundMesh();
  expect(fills.count, 'no sector is secured at the start').toBe(0);

  // Secure the beach: the wash spreads over its own band and no other.
  sectors.phase[0] = 'stable';
  sectors.securedAt[0] = game.time - HELD_GROUND_TUNE.fillSec;
  steps(1);
  expect(fills.count).toBe(1);
  fills.getMatrixAt(0, matrix);
  matrix.decompose(place, turn, scale);
  const beach = sectorBand(M1_SECTORS[0]);
  expect(scale.z).toBeCloseTo(beach.depth, 5);
  expect(place.z).toBeCloseTo(beach.seaZ - beach.depth / 2, 5);
  expect(scale.x).toBeCloseTo(game.map.bounds.maxX - game.map.bounds.minX, 5);
  expect(place.y).toBeCloseTo(HELD_GROUND_TUNE.lift, 5);

  // A sector that is no longer held loses its wash.
  sectors.phase[0] = 'idle';
  steps(1);
  expect(fills.count).toBe(0);
});

test('the front line sits at the waiting line and eases after it', () => {
  startSortie();
  const game = currentGame();
  if (!game) throw new Error('the sortie has not started');
  steps(1);
  sendToScript(game, { kind: 'skip' }); // the landing holds the battlefield still
  steps(1);
  const line = frontLineMesh();
  // the waiting line the game moved this frame; sectorHold itself is not called here, as it moves the sweep
  const waitingZ = (): number => {
    const z = game.battle.crowd.holdZ;
    if (z === null) throw new Error('the infantry waits nowhere');
    return z;
  };
  expect(line.visible).toBe(true);
  expect(line.position.z).toBeCloseTo(waitingZ(), 5);
  expect(line.scale.x).toBeCloseTo(game.map.bounds.maxX - game.map.bounds.minX, 5);

  // The beach is secured, so the next sector is the front: its waiting line is inland of the start, and the line eases
  // after it instead of jumping.
  const sectors = game.sectors;
  if (sectors === null) throw new Error('the sortie has no sectors');
  const before = line.position.z;
  sectors.phase[0] = 'stable';
  steps(1);
  const target = waitingZ();
  expect(line.position.z).toBeLessThan(before);
  expect(line.position.z).toBeGreaterThan(target);
  steps(400);
  expect(line.position.z).toBeCloseTo(waitingZ(), 2);
});
