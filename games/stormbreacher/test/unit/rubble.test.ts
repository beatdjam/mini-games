// The rubble and the scorch a broken thing leaves (SB-2412): they share the props' surface materials, so every mesh
// that draws with one of those materials must carry the same instance-colour set-up; the buried copy must sit below the
// ground; and each material's shape must cover the object's foot without growing past the draw budget.
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { PROP_SIZE } from '../../src/data/props.ts';
import { RUBBLE_DETAIL, type RubbleMaterial } from '../../src/data/rubble.ts';
import type { Prop } from '../../src/data/types.ts';
import {
  BROKEN_SCALE_Y,
  BROKEN_SINK,
  breakPropSlot,
  buildOutdoor,
  RubbleSet,
  type OutdoorBuild,
} from '../../src/view/outdoor.ts';

const MATERIALS: RubbleMaterial[] = ['concrete', 'iron', 'wood'];

function beach(): Prop[] {
  const items: Prop[] = [];
  for (let i = 0; i < 4; i++) {
    items.push({ kind: 'hedgehog', x: i * 5, z: 0, yaw: 0, scale: 1 });
    items.push({ kind: 'block', x: i * 5, z: 10, yaw: 0, scale: 1 });
    items.push({ kind: 'wreck', x: i * 5, z: 20, yaw: 0, scale: 1 });
  }
  items[0].breakable = true;
  items[4].breakable = true;
  items[8].breakable = true;
  return items;
}

function build(): OutdoorBuild {
  return buildOutdoor(beach(), { chunk: 0, chunkMin: 0, rubble: new RubbleSet({ concrete: 4, iron: 4, wood: 4 }) });
}

function instancedMeshes(group: THREE.Group): THREE.InstancedMesh[] {
  const meshes: THREE.InstancedMesh[] = [];
  group.traverse(child => {
    if (child instanceof THREE.InstancedMesh) meshes.push(child);
  });
  return meshes;
}

test('every mesh that shares a material carries the same instance colour', () => {
  const built = build();
  const byMaterial = new Map<THREE.Material, THREE.InstancedMesh[]>();
  for (const mesh of instancedMeshes(built.group)) {
    const list = byMaterial.get(mesh.material as THREE.Material);
    if (list) list.push(mesh);
    else byMaterial.set(mesh.material as THREE.Material, [mesh]);
  }
  for (const [material, meshes] of byMaterial) {
    const colored = meshes.filter(mesh => mesh.instanceColor !== null).length;
    expect(colored === 0 || colored === meshes.length, material.type).toBe(true);
  }
  // the rubble and the scorch are the meshes that share a prop material without being the props themselves
  for (const mesh of instancedMeshes(built.rubble!.group)) {
    expect(mesh.instanceColor, mesh.name).not.toBeNull();
    expect(mesh.instanceColor!.count).toBeGreaterThanOrEqual(mesh.instanceMatrix.count);
  }
});

test('a broken hedgehog sinks below the ground and leaves one iron pile and one scorch', () => {
  const built = buildOutdoor(beach(), {
    chunk: 0,
    chunkMin: 0,
    rubble: new RubbleSet({ concrete: 0, iron: 4, wood: 0 }),
  });
  const [prop, slot] = [...built.slots].find(([item]) => item.kind === 'hedgehog')!;
  breakPropSlot(slot, built.rubble);
  const at = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    size = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  slot.mesh.getMatrixAt(slot.index, matrix);
  matrix.decompose(at, turn, size);
  expect(prop.kind).toBe('hedgehog');
  expect(size.y).toBeCloseTo(BROKEN_SCALE_Y, 6);
  // the squashed copy's own top (its base sits at `at`) is below the ground, so none of it shows under the pile
  expect(at.y + PROP_SIZE.hedgehog.h * size.y).toBeLessThan(0);
  expect(at.y).toBeCloseTo(-PROP_SIZE.hedgehog.h * (BROKEN_SCALE_Y + BROKEN_SINK), 6);
  const rubble = built.rubble!;
  const iron = rubble.group.getObjectByName('rubble-iron') as THREE.InstancedMesh;
  const scorch = rubble.group.getObjectByName('rubble-scorch') as THREE.InstancedMesh;
  expect(iron.count).toBe(1);
  expect(iron.visible).toBe(true);
  expect(scorch.count).toBe(1);
  expect(scorch.visible).toBe(true);
});

test('each material covers the foot of the thing it replaces within 600 triangles', () => {
  const rubble = new RubbleSet({ concrete: 1, iron: 1, wood: 1 });
  for (const material of MATERIALS) {
    const mesh = rubble.group.getObjectByName(`rubble-${material}`) as THREE.InstancedMesh;
    const geometry = mesh.geometry;
    const triangles = geometry.index ? geometry.index.count / 3 : geometry.getAttribute('position').count / 3;
    expect(triangles, material).toBeLessThanOrEqual(600);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    const foot = size.clone().multiplyScalar(RUBBLE_DETAIL.spread);
    expect(foot.x, material).toBeGreaterThanOrEqual(0.7);
    expect(foot.z, material).toBeGreaterThanOrEqual(0.7);
    expect(size.y, material).toBeGreaterThanOrEqual(0.2);
  }
});
