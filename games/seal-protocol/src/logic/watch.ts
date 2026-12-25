// Whether the player has the anomaly in view. Told by the way the player faces, not by the camera.
import { ANOMALY, MIKAERI } from '../data/tune.ts';
import { above, eyeOf, flat, offAngle } from './geom.ts';
import { mindOf } from './mind.ts';
import { sees } from './space.ts';
import type { Game } from './types.ts';

export const isOut = (g: Game): boolean => !['hidden', 'sign', 'gone', 'sealed'].includes(g.anomaly.state);
export function watched(g: Game): boolean {
  const a = g.anomaly;
  if (!isOut(g) || mindOf(g).blinkT > 0) return false;
  if (flat(g.p, a) > MIKAERI.sight || offAngle(g.p, a) > MIKAERI.cone) return false;
  const eye = eyeOf(g.p);
  return sees(g.school, eye, above(a, ANOMALY.tall * 0.85)) || sees(g.school, eye, above(a, ANOMALY.tall * 0.5));
}
// 0..1: how near the player's eyes are to closing, from looking at mikaeri: for the picture to tell it beforehand
export const stare = (g: Game): number => Math.min(1, mindOf(g).anomaly.stareT / MIKAERI.stareSec);
