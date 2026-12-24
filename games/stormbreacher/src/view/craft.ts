// A landing craft; the ramp is a separate group.
import * as THREE from 'three';
import { Build } from './geo.ts';

export interface CraftModel {
  root: THREE.Group;
  ramp: THREE.Group;
}

export function craft(mat: THREE.Material, glow: THREE.Material): CraftModel {
  const hullColor = '#4c555c';
  const hullDark = '#39414a';
  const build = new Build()
    .box(8.4, 0.5, 15, hullDark, 0, 0.4, 0, { c: 0.1 })
    .box(8.4, 3.0, 0.5, hullColor, 0, 1.9, 7.4, { c: 0.1 })
    .box(3.2, 2.6, 2.6, hullColor, 0, 4.0, 6.2, { c: 0.15 })
    .box(2.6, 0.5, 0.1, '#ffce80', 0, 4.4, 4.86, { glow: 1.6 });
  build.mirror(s => {
    build
      .box(0.55, 3.0, 15, hullColor, s * 4.2, 1.9, 0, { c: 0.1 })
      .box(0.8, 0.3, 15, hullDark, s * 4.2, 3.4, 0, { c: 0.05 });
    for (let i = 0; i < 6; i++) {
      build.box(0.2, 2.6, 0.3, hullDark, s * 4.5, 1.9, -6 + i * 2.4, { c: 0.03 });
    }
  });
  const root = build.mesh(mat, glow);
  const ramp = new THREE.Group();
  ramp.position.set(0, 0.55, -7.4);
  ramp.add(
    new Build()
      .box(8, 5.2, 0.35, hullColor, 0, 2.6, 0, { c: 0.08 })
      .box(7.4, 0.25, 0.5, hullDark, 0, 1.2, 0)
      .box(7.4, 0.25, 0.5, hullDark, 0, 2.6, 0)
      .box(7.4, 0.25, 0.5, hullDark, 0, 4.0, 0)
      .mesh(mat, glow),
  );
  root.add(ramp);
  return { root, ramp };
}
