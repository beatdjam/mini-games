// The turret and barrel every great gun of the marches carries. It points along +z at rest, and the muzzle glows
// before it fires.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build } from '../geo.ts';

export interface GunModel {
  root: THREE.Group;
  turret: THREE.Group; // turns about y
  barrel: THREE.Group; // lifts about x
  maw: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; // at the muzzle, black until it glows
}
export function gunOn(body: Build, y: number, length: number, mat: THREE.Material, glow: THREE.Material): GunModel {
  const root = new THREE.Group();
  root.add(body.mesh(mat, glow));
  const turret = new THREE.Group();
  turret.position.y = y - 0.9;
  turret.add(
    new Build()
      .box(3.6, 1.9, 4, COLOR.grey, 0, 0.7, -0.4, { taper: [0.8, 0.85], c: 0.25 })
      .cyl(1.7, 1.9, 0.5, COLOR.dark, 0, -0.35, 0, { seg: 16 })
      .mesh(mat, glow),
  );
  const barrel = new THREE.Group();
  barrel.position.set(0, 0.9, 1.2);
  barrel.add(
    new Build()
      .cyl(0.34, 0.46, length, COLOR.gunmetal, 0, 0, length / 2, { rx: Math.PI / 2, seg: 14 })
      .cyl(0.52, 0.52, 0.9, COLOR.dark, 0, 0, length - 0.4, { rx: Math.PI / 2, seg: 14 })
      .mesh(mat, glow),
  );
  const maw = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  maw.position.z = length;
  barrel.add(maw);
  turret.add(barrel);
  root.add(turret);
  return { root, turret, barrel, maw };
}
