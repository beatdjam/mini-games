// The machine points and the squad shoots: whoever stands nearest to the way it faces, held until the player clearly
// looks at another. It works behind the closed shield too, so the next volley can be chosen before it opens.
import { between } from './dice.ts';
import { angDiff, yawTo } from './math.ts';
import { sight } from './night.ts';
import type { Controls, Enemy, Game } from './types.ts';
import { clearShot } from './walls.ts';

const FAR = 48; // m
const CONE = 0.24; // rad to each side; near ones get a little more
const CONE_HELD = 0.34;

function bestTarget(g: Game, c: Controls, held: Enemy | null): Enemy | null {
  const m = g.mech;
  if (g.phase !== 'play' || m.charge || m.broken > 0) return null;
  const see = sight(g) + 6;
  let best: Enemy | null = null;
  let bestScore = 9;
  for (const e of g.enemies) {
    if (e.hp <= 0 || e.kind === 'ram' || e.doom) continue;
    const d = Math.hypot(e.x - m.x, e.z - m.z);
    if (d > FAR || d > see || !clearShot(g, m.z, e.z, m.x, e.x)) continue;
    const a = Math.abs(angDiff(c.yaw, yawTo(m.x, m.z, e.x, e.z)));
    if (a > (e === held ? CONE_HELD : CONE) + 0.5 / Math.max(3, d)) continue;
    const score = a + d * 0.003 + (e.kind === 'nest' ? 0.05 : 0) - (e === held ? 0.07 : 0) - (c.aim === e ? 0.06 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}
export function lockOn(g: Game, c: Controls): void {
  const held = g.mark ? g.mark.e : null;
  const e = bestTarget(g, c, held);
  if (!e) {
    g.mark = null;
    return;
  }
  if (e === held) return;
  g.mark = { e, ready: 0, at: g.t };
  if (g.mech.guard < 0.5)
    for (const m of g.men) if (m.task !== 'fetch' && m.task !== 'plant') m.cd = Math.min(m.cd, between(0.05, 0.35));
  g.emit('order', e);
}
