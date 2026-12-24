// The convoy's lorry. Metres; the wheels stand on y = 0, the front is -z.
import type * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build } from '../geo.ts';

export function lorry(mat: THREE.Material, glow: THREE.Material): THREE.Group {
  const b = new Build()
    .box(2.3, 0.4, 6, COLOR.oliveDark, 0, 0.9, 0, { c: 0.05 })
    .box(2.2, 1.5, 1.7, COLOR.olive, 0, 1.8, -1.6, { c: 0.12 })
    .box(2.4, 1.9, 3.4, '#6a6a4e', 0, 2.1, 1.2, { taper: [0.85, 1], c: 0.2 });
  b.mirror(s => {
    for (const z of [-2, 1.1, 2.2]) b.cyl(0.5, 0.5, 0.35, COLOR.dark, s * 1.05, 0.5, z, { rz: Math.PI / 2, seg: 12 });
  });
  return b.mesh(mat, glow);
}
