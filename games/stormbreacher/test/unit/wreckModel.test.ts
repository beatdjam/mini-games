// The wrecks' three shapes (SB-2411): the hand map's places give a truck, a boat and an armoured car, each built at its
// own size inside PROP_SIZE.wreck's box and cheap enough to keep three instanced meshes.
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { M1B_HAND } from '../../src/data/maps/m1b-hand.ts';
import { PROP_SIZE } from '../../src/data/props.ts';
import { buildOutdoor } from '../../src/view/outdoor.ts';

const WRECK_TRIANGLES = 600; // the most one shape may cost (the old single shape was 36)

test('the hand map gives three wreck shapes, each inside the box and under the triangle budget', () => {
  const group = buildOutdoor(M1B_HAND.props, { chunk: 0, chunkMin: 0 }).group;
  const wrecks = group.children.filter(
    (child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh && child.name === 'wreck',
  );
  expect(wrecks).toHaveLength(3);
  const size = new THREE.Vector3();
  for (const mesh of wrecks) {
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox?.getSize(size);
    const triangles =
      (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.getAttribute('position').count) / 3;
    console.log(`wreck shape: ${mesh.count} copies, ${triangles} triangles`);
    expect(size.x).toBeLessThanOrEqual(PROP_SIZE.wreck.w);
    expect(size.y).toBeLessThanOrEqual(PROP_SIZE.wreck.h);
    expect(size.z).toBeLessThanOrEqual(PROP_SIZE.wreck.d);
    expect(triangles).toBeLessThanOrEqual(WRECK_TRIANGLES);
  }
});
