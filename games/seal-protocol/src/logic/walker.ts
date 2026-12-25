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
    w.way = clearWalk(g.school, from, goal) ? [vec(goal)] : (findPath(g.school, from, goal) ?? []);
  }
  while (w.at < w.way.length && flat(from, w.way[w.at]) < AT) w.at++;
  if (w.at >= w.way.length) return w.way.length && flat(from, goal) < MOVED * 2 ? goal : null;
  // cut to a later corner that can be walked to directly
  const later = Math.min(w.way.length - 1, w.at + 3);
  if (later > w.at && clearWalk(g.school, from, w.way[later])) w.at = later;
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
  const x = body.x;
  const z = body.z;
  body.yaw = turnToward(body.yaw, yawToward(to.x - x, to.z - z), TURN * dt);
  moveBody(g.school, body, ((to.x - x) / d) * step, ((to.z - z) / d) * step, r);
  w.stuckT = Math.hypot(body.x - x, body.z - z) < step * 0.3 ? w.stuckT + dt : 0;
  return flat(body, goal);
}
