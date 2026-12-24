// The great guns on both sides of the palace gate.
import type * as THREE from 'three';
import { Build } from '../geo.ts';
import { type GunModel, gunOn } from './gun.ts';

// a gun on a stone tower beside the palace gate, the muzzle 11 m up
export function palaceGun(mat: THREE.Material, glow: THREE.Material): GunModel {
  return gunOn(new Build().box(8, 9.8, 8, '#6a665c', 0, 4.9, 0, { taper: [0.86, 0.86], c: 0.3 }), 11, 6, mat, glow);
}
