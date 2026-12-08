import { expect, test } from 'vitest';
import * as THREE from 'three';
import {
  buildGroundShadow,
  drawGroundShadow,
  groundShadowMeshName,
  removeGroundShadowView,
  type GroundShadowDef,
} from '../src/render/groundShadow.ts';
import { scene } from '../src/render/render.ts';

// A small definition: one kind that follows a moving thing (room for two copies) and one that stands where it is put.
const def: GroundShadowDef<'walker' | 'prop'> = {
  name: 'testShadow',
  kinds: ['walker', 'prop'],
  moving: ['walker'],
  opacity: 0.5,
  lift: 0.1,
  color: 0x000000,
  capacity: kind => (kind === 'walker' ? 2 : 1),
  staticSpots: kind => (kind === 'prop' ? [{ x: 3, y: 1, z: 4, radius: 2 }] : []),
};

const position = (mesh: THREE.InstancedMesh, index: number) => {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return new THREE.Vector3().setFromMatrixPosition(matrix).toArray();
};
const scale = (mesh: THREE.InstancedMesh, index: number) => {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return new THREE.Vector3().setFromMatrixScale(matrix).toArray();
};
const near = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 4));

test('groundShadow: a plate per kind, static kinds placed at once, moving kinds drawn each frame', () => {
  const view = buildGroundShadow(def);
  try {
    expect(groundShadowMeshName('testShadow', 'walker')).toBe('testShadow-walker');
    expect(view.group.name, 'the group is named for the game').toBe('testShadow');
    expect(scene.getObjectByName('testShadow'), 'the group is in the scene').toBe(view.group);
    const walker = view.meshes.walker,
      prop = view.meshes.prop;
    expect(walker.name).toBe('testShadow-walker');
    expect(walker.instanceMatrix.count, 'room for the two copies').toBe(2);
    expect(walker.frustumCulled, 'the copies move, so no bounding sphere culls them').toBe(false);
    expect([walker.count, walker.visible], 'a moving kind starts empty').toEqual([0, false]);
    // the static kind is placed when built: the spot, the lift and the radius (twice for a scale)
    expect([prop.count, prop.visible]).toEqual([1, true]);
    near(position(prop, 0), [3, 1.1, 4]);
    near(scale(prop, 0), [4, 4, 4]);

    // a frame with two moving spots draws both, at the spot and its lift
    drawGroundShadow(view, {
      walker: [
        { x: 1, y: 0, z: 2, radius: 0.5 },
        { x: 5, y: 1, z: 6, radius: 1 },
      ],
    });
    expect([walker.count, walker.visible]).toEqual([2, true]);
    near(position(walker, 0), [1, 0.1, 2]);
    near(scale(walker, 0), [1, 1, 1]);
    near(position(walker, 1), [5, 1.1, 6]);
    near(scale(walker, 1), [2, 2, 2]);

    // no more spots than the kind has room for; a frame with none hides the mesh again
    drawGroundShadow(view, {
      walker: [
        { x: 0, y: 0, z: 0, radius: 1 },
        { x: 0, y: 0, z: 0, radius: 1 },
        { x: 0, y: 0, z: 0, radius: 1 },
      ],
    });
    expect(walker.count, 'the third copy has no room').toBe(2);
    drawGroundShadow(view, {});
    expect([walker.count, walker.visible]).toEqual([0, false]);
    expect(prop.count, 'the static kind keeps its place').toBe(1);
  } finally {
    removeGroundShadowView(view);
  }
  expect(scene.getObjectByName('testShadow'), 'the group is gone from the scene').toBeUndefined();
});
