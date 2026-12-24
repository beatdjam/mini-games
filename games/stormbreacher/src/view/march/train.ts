// The armoured train. Metres; the wheels stand on y = 0.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build } from '../geo.ts';
import { type GunModel, gunOn } from './gun.ts';

// a gun car of the armoured train; it runs along z, 16 m long, the muzzle 5 m up
export function trainCar(mat: THREE.Material, glow: THREE.Material): GunModel {
  const car = new Build()
    .box(4, 2.4, 16, COLOR.grey, 0, 2.2, 0, { c: 0.2 })
    .box(4.3, 0.5, 16.2, COLOR.red, 0, 1.2, 0, { c: 0.05 });
  car.mirror(s => {
    for (const z of [-5.6, -4, 4, 5.6]) car.cyl(0.55, 0.55, 0.3, COLOR.dark, s * 1.7, 0.55, z, { rz: Math.PI / 2 });
  });
  return gunOn(car, 5, 5.4, mat, glow);
}
