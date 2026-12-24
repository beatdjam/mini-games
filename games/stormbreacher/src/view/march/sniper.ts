// The man at the window. Metres; he stands on y = 0, the front is -z.
import { COLOR } from '../../data/colors.ts';
import { Build, type BuildGeometries } from '../geo.ts';

export const sniper = (): BuildGeometries =>
  new Build()
    .box(0.6, 0.8, 0.4, COLOR.greyDark, 0, 1, 0, { c: 0.08 })
    .box(0.3, 0.32, 0.32, COLOR.grey, 0, 1.55, 0, { c: 0.08 })
    .box(0.22, 0.06, 0.05, COLOR.enemyEye, 0, 1.56, -0.17, { glow: 7, c: 0.01 })
    .box(0.09, 0.1, 1.5, COLOR.dark, 0.2, 1.38, -0.7, { c: 0.02 })
    .geos();
