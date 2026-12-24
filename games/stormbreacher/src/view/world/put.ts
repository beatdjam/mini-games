import * as THREE from 'three';
import { groundY } from '../../logic/terrain.ts';
import type { Build } from '../geo.ts';

export function put<T extends THREE.Object3D>(
  scene: THREE.Scene,
  mesh: T,
  x: number,
  z: number,
  y = groundY(x, z),
  ry = 0,
): T {
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  scene.add(mesh);
  return mesh;
}

export function solidGeometry(build: Build): THREE.BufferGeometry {
  const solid = build.geos().solid;
  if (!solid) throw new Error('the build has no solid geometry');
  return solid;
}
