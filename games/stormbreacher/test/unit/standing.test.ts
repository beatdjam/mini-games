// What the picture keeps from one try to the next: broken walls stand again, and a gun does not begin as a wreck.
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { addCannon } from '../../src/logic/cannon.ts';
import { newSortie } from '../../src/logic/sortie.ts';
import type { Game } from '../../src/logic/types.ts';
import type { Ctx } from '../../src/view/ctx.ts';
import { createMarchGuns } from '../../src/view/marchGuns.ts';
import { modelOf, standWalls } from '../../src/view/standWalls.ts';
import { makeMarchWalls } from '../../src/view/world/walls.ts';

const mat = new THREE.MeshBasicMaterial();

test('a barricade the rules have closed again is seen again, an open one is not', () => {
  const models = makeMarchWalls(new THREE.Scene(), { steelMat: mat, conc: mat, glow: mat });
  const g = newSortie('bridge', () => {});
  const meshes = g.walls.map(w => modelOf(models, w, w.parts[0])?.mesh);
  for (const mesh of meshes) {
    expect(mesh).toBeDefined();
    if (mesh) mesh.visible = false;
  }
  g.walls[0].parts[0].alive = false;
  standWalls(models, g.walls);
  expect(meshes.map(m => m?.visible)).toEqual([false, true]);
});

test('the gunboat of a new sortie does not come up out of the wreck of the last one', () => {
  const scene = new THREE.Scene();
  // (the guns need only these parts of what the whole picture shares)
  const draws = (g: Game): Ctx =>
    ({
      g,
      t: 0,
      stage: { scene },
      mats: { foe: mat, glow: mat, hero: mat },
      fx: { smoke: () => {}, fire: () => {}, dust: () => {} },
    }) as unknown as Ctx;
  const withBoat = (): Game => {
    const g = newSortie('bridge', () => {});
    if (g.march) addCannon(g.march, 'boat', { x: 30, y: 6, z: -1552 }, 2);
    return g;
  };
  const first = withBoat();
  const guns = createMarchGuns(draws(first));
  guns.draw(draws(first), 0.01);
  const boat = scene.children.find(o => o.visible && o.position.x === 30);
  const [y, tilt] = [boat?.position.y ?? 0, boat?.rotation.z];
  expect(y).toBeLessThan(-4);
  first.march!.cannons[0].st = 'dead';
  for (let i = 0; i < 200; i++) guns.draw(draws(first), 0.05);
  expect(boat?.position.y).toBeLessThan(y - 1);
  guns.draw(draws(withBoat()), 0.01);
  expect(boat?.position.y).toBeCloseTo(y, 1);
  expect(boat?.rotation.z).toBeCloseTo(tilt ?? 0, 2);
});
