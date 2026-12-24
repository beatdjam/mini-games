// The enemy on the river. Metres; y = 0 is the waterline.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build, type BuildGeometries } from '../geo.ts';
import { type GunModel, gunOn } from './gun.ts';

// on the river; y = 0 is the waterline, the gun stands 11 m above it to clear the bridge
export function gunboat(mat: THREE.Material, glow: THREE.Material): GunModel {
  const hull = new Build()
    .box(8, 4, 26, COLOR.greyDark, 0, 0.6, 0, { c: 0.8 })
    .box(5.4, 5.6, 9, COLOR.grey, 0, 5, -1, { c: 0.3 })
    .cyl(2.4, 2.8, 2.6, COLOR.dark, 0, 8.8, 0, { seg: 14 });
  return gunOn(hull, 11, 5.4, mat, glow);
}
// a gun barge; y = 0 is the waterline, the gunner's floor is 5 m up; the front is -z
export const barge = (): BuildGeometries => {
  const b = new Build()
    .box(5, 1.8, 11, COLOR.greyDark, 0, 0.3, 0, { c: 0.4 })
    .box(3.2, 3.6, 3.6, COLOR.grey, 0, 2.8, 0, { taper: [0.8, 0.8], c: 0.2 })
    .box(3.4, 1.1, 0.3, COLOR.red, 0, 5.4, -1.4, { c: 0.05 });
  return b.box(0.24, 0.24, 2.2, COLOR.dark, 0, 6.3, -1.6, { c: 0.03 }).geos();
};
