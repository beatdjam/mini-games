// Walking to a goal: straight when nothing is in the way, and else by the corners of a found way
import { turnToward, yawToward } from '@engine/core/index.ts';
import { flat, vec } from './geom.ts';
import type { Walker } from './mind.ts';
import { clearWalk, findPath } from './path.ts';
import { moveBody } from './space.ts';
import type { Game, Vec } from './types.ts';

const AGAIN = 0.7; // s between two looks for a way
const MOVED = 1.2; // m: a goal that moved this much needs a new way
const TURN = 7; // rad/s
const STUCK = 0.6; // s without getting on before the way is looked for anew
const CUT = 0.15; // s between two looks for a short cut
const GAIN = 0.1; // m: less than this is not getting on
const AT = 0.25; // m: a corner counts as reached

// the point to head for now, or null when there is no way
export function headFor(g: Game, w: Walker, from: Vec, goal: Vec, dt: number): Vec | null {
  w.waitT -= dt;
  const stale = !w.goal || flat(w.goal, goal) > MOVED || Math.abs(w.goal.y - goal.y) > 1;
  if (w.waitT <= 0 && (stale || w.at >= w.way.length || w.stuckT > STUCK)) {
    w.goal = vec(goal);
    w.waitT = AGAIN;
    w.stuckT = 0;
    w.at = 0;
    w.nearest = Infinity;
    w.way = clearWalk(g.school, from, goal) ? [vec(goal)] : (findPath(g.school, from, goal) ?? []);
  }
  while (w.at < w.way.length && flat(from, w.way[w.at]) < AT) {
    w.at++;
    w.nearest = Infinity;
  }
  if (w.at >= w.way.length) return w.way.length && flat(from, goal) < MOVED * 2 ? goal : null;
  // no nearer to the corner for a while: pushed off the way, and against something
  const d = flat(from, w.way[w.at]);
  if (d < w.nearest - GAIN) {
    w.nearest = d;
    w.stuckT = 0;
  } else w.stuckT += dt;
  // cut to a later corner that can be walked to directly
  w.cutT -= dt;
  if (w.cutT > 0) return w.way[w.at];
  w.cutT = CUT;
  const later = Math.min(w.way.length - 1, w.at + 3);
  if (later > w.at && clearWalk(g.school, from, w.way[later])) {
    w.at = later;
    w.nearest = Infinity;
  }
  return w.way[w.at];
}
// Moves a body toward the goal; returns how far it is still (flat)
export function walkTo(
  g: Game,
  body: Vec & { yaw: number },
  w: Walker,
  goal: Vec,
  speed: number,
  r: number,
  dt: number,
): number {
  const to = headFor(g, w, body, goal, dt);
  if (!to || speed <= 0) return flat(body, goal);
  const d = flat(body, to);
  if (d < 1e-4) return flat(body, goal);
  const step = Math.min(d, speed * dt);
  body.yaw = turnToward(body.yaw, yawToward(to.x - body.x, to.z - body.z), TURN * dt);
  moveBody(g.school, body, ((to.x - body.x) / d) * step, ((to.z - body.z) / d) * step, r);
  return flat(body, goal);
}
