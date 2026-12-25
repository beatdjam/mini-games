// The boots stand on the ground that is drawn: the heights the men use are those of the triangles of the picture.
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { onDeck } from '../../src/logic/terrain.ts';
import { seenFootY } from '../../src/view/footing.ts';
import { U } from '../../src/view/world.ts';
import { makeGround } from '../../src/view/world/ground.ts';

const NEAR = 0.002; // m
test('a foot anywhere on the field is at the height of the drawn ground', () => {
  const scene = new THREE.Scene();
  makeGround(scene, U, false);
  expect(scene.children).toHaveLength(7);
  for (const mesh of scene.children as THREE.Mesh[]) {
    const at = mesh.geometry.attributes.position;
    const index = mesh.geometry.index!;
    let compared = 0;
    // the middle of every 37th triangle that men can reach
    for (let i = 0; i < index.count; i += 3 * 37) {
      const [a, b, c] = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(at, index.getX(i + k)));
      if ([a, b, c].some(p => Math.abs(p.x) > 34 || onDeck(p.x, p.z) || p.z > -2)) continue;
      const middle = a.add(b).add(c).divideScalar(3);
      expect(Math.abs(seenFootY(middle.x, middle.z) - middle.y), `${middle.x} ${middle.z}`).toBeLessThan(NEAR);
      compared++;
    }
    expect(compared).toBeGreaterThan(50);
  }
});
