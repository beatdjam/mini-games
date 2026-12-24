// Does what the drill asks, one lesson after the other.
import { DRILL } from '../../src/data/field.ts';
import { angDiff } from '../../src/logic/math.ts';
import type { Controls, Game } from '../../src/logic/types.ts';
import type { BotMind } from './beachBot.ts';

export function drillBot(g: Game, mind: BotMind, _skill: number): Controls {
  const m = g.mech;
  mind.n++;
  const c: Controls = { mx: 0, mz: 0, yaw: 0, fire: false, guard: true, dash: false, aim: null };
  const face = (x: number, z: number): number => Math.atan2(-(x - m.x), -(z - m.z));
  const toNest = face(DRILL.nestX, DRILL.nestZ);
  if (g.lesson.n === 1) c.yaw = toNest;
  if (g.lesson.n === 2) {
    // fills up at the gun, then turns to a board and lets go
    const board = g.enemies.find(e => e.kind === 'target' && e.hp > 0);
    c.yaw = m.took > 10 && board ? face(board.x, board.z) : toNest;
    c.guard = m.took <= 10 || Math.abs(angDiff(m.yaw, c.yaw)) > 0.1;
  }
  if (g.lesson.n === 3) {
    const ready = m.press >= DRILL.need;
    c.yaw = ready ? face(0, DRILL.wallZ) : toNest;
    const near = Math.hypot(m.x, m.z - DRILL.wallZ) < 14;
    if (ready && near && Math.abs(angDiff(m.yaw, c.yaw)) < 0.1) c.fire = mind.n % 2 === 0;
    else if (ready) c.mz = 1;
  }
  if (g.lesson.n === 4) {
    if (m.z > DRILL.wallZ - 8) c.mz = 1;
    if (m.shell) c.guard = false;
  }
  return c;
}
