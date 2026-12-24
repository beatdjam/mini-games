// A great gun's shell, stopped on the shield. It follows the two rules of every other shot: letting the shield go throws
// it back, and the pressure it gave stays for a charge.
import { DRILL, GATE_Z } from '../data/field.ts';
import { SHELL } from '../data/tune.ts';
import { angDiff, forward, yawTo } from './math.ts';
import type { Cannon, Game } from './types.ts';

export function catchShell(g: Game): void {
  const m = g.mech;
  m.shell = true;
  m.press = Math.min(99, m.press + SHELL.pressure);
}
// of the guns that still fire, the one the mech faces
function aimedCannon(g: Game): Cannon | null {
  const m = g.mech;
  const off = (c: Cannon): number => Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, c.x, c.z)));
  return (
    g.march?.cannons
      .filter(c => c.st !== 'dead')
      .reduce<Cannon | null>((a, c) => (a && off(a) <= off(c) ? a : c), null) ?? null
  );
}
// what the shell can break: the battery that walks, the fortress gate, or the old gun of the drill
function goalOf(g: Game): { x: number; z: number } | null {
  if (g.mission === 'church') return g.night.walker;
  if (g.march) return aimedCannon(g);
  return { x: 0, z: g.mission === 'drill' ? DRILL.cannonZ : GATE_Z };
}
// Sends it the way the mech faces. `g.thrown` runs down until it lands (null: it missed).
export function throwShell(g: Game): void {
  const m = g.mech;
  const goal = goalOf(g);
  m.shell = false;
  m.push = 9;
  if (!goal) return;
  const d = Math.hypot(goal.x - m.x, goal.z - m.z);
  const ok = Math.abs(angDiff(m.yaw, yawTo(m.x, m.z, goal.x, goal.z))) < SHELL.aim;
  const [fx, fz] = forward(m.yaw);
  g.thrown = ok ? d / SHELL.speed : null;
  if (g.march) g.march.thrownAt = aimedCannon(g);
  g.emit('shellBack', { ok, fx, fz, d });
}
// true in the step in which it lands
export function shellLands(g: Game, dt: number): boolean {
  if (g.thrown === null) return false;
  g.thrown -= dt;
  if (g.thrown > 0) return false;
  g.thrown = null;
  return true;
}
