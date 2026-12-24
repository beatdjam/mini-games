// Plays the four marches without a screen: it stands on the lines the great guns draw, gives the shells back, and
// charges what the pressure opens. The rest it does as on the beach.
import { angDiff } from '../../src/logic/math.ts';
import { chargeReach } from '../../src/logic/charge.ts';
import type { Controls, Enemy, Game, Objective } from '../../src/logic/types.ts';
import { type BotMind, bracing, faced, head, standAndFight, withSappers } from './beachBot.ts';

export function marchBot(g: Game, mind: BotMind, skill: number): Controls {
  const m = g.mech;
  const c: Controls = { mx: 0, mz: 0, yaw: m.yaw, fire: false, guard: false, dash: false, aim: null };
  mind.n++;
  mind.brace = bracing(g, skill);
  const every2 = mind.n % 2 === 0;
  const yawTo = (x: number, z: number): number => Math.atan2(-(x - m.x), -(z - m.z));
  const far = (e: { x: number; z: number }): number => Math.hypot(e.x - m.x, e.z - m.z);
  const go = (x: number, z: number): void => {
    const l = Math.hypot(x - m.x, z - m.z);
    if (l > 0.7) head(c, x - m.x, z - m.z, l);
  };
  const chargeAt = (x: number, z: number, reach: number): void => {
    c.guard = true;
    c.yaw = yawTo(x, z);
    if (far({ x, z }) > reach) go(x, z);
    else if (Math.abs(angDiff(m.yaw, c.yaw)) < 0.12) c.fire = every2;
  };
  const enemies = g.enemies.filter(e => e.hp > 0);
  const cannons = g.march?.cannons.filter(o => o.st !== 'dead') ?? [];
  if (m.shell) {
    const at = cannons.slice().sort((a, b) => far(a) - far(b))[0];
    if (at) c.yaw = yawTo(at.x, at.z);
    c.guard = !!at && Math.abs(angDiff(m.yaw, c.yaw)) > 0.12;
    return c;
  }
  const aims = cannons.find(o => o.st === 'aim');
  if (aims) {
    // steps onto the line, a little in front of what it aims at
    const l = Math.hypot(aims.x - aims.tx, aims.z - aims.tz);
    const ahead = Math.min(4, l * 0.3);
    c.yaw = yawTo(aims.x, aims.z);
    c.guard = true;
    go(aims.tx + ((aims.x - aims.tx) / l) * ahead, aims.tz + ((aims.z - aims.tz) / l) * ahead);
    return c;
  }
  if (g.blowing) {
    const { wall, part, lit } = g.blowing;
    c.guard = true;
    c.yaw = yawTo(part.cx, lit ? wall.z : wall.z - 9);
    if (lit) go(part.cx, wall.z + 15);
    else if (Math.abs(angDiff(m.yaw, c.yaw)) < 0.12 && m.press > 25) c.fire = every2;
    else c.mz = 1;
    return c;
  }
  const ram = enemies.filter(e => e.kind === 'ram').sort((a, b) => far(a) - far(b))[0];
  if (ram && m.press >= 22 && far(ram) < 24) {
    chargeAt(ram.x, ram.z, chargeReach(m.press) - 2);
    return c;
  }
  const nests = enemies.filter(e => (e.kind === 'nest' || e.kind === 'barge') && (e.firing || e.warm > 0));
  if (g.sappers) return withSappers(g, mind, c, enemies, nests);
  const o: Objective = g.objective ?? { key: 'march', x: 0, z: m.z - 20 };
  if (o.need && m.press >= o.need + 2) {
    chargeAt(o.x, o.z, chargeReach(m.press) - 1.5);
    return c;
  }
  const near = enemies.map((e): { e: Enemy; d: number } => ({ e, d: far(e) })).sort((a, b) => a.d - b.d)[0];
  // near enough to a line to charge it; anywhere else it walks on
  mind.back = o.need ? chargeReach(o.need) - 2 : 0;
  standAndFight(g, mind, c, skill, { enemies, nests, near: near ?? null, o });
  const locked = enemies.find(e => e.kind === 'sniper' && e.lock > 0);
  if (locked && !mind.brace) {
    c.guard = locked.lock < 1.2;
    c.yaw = yawTo(locked.x, locked.z);
  }
  const hot = enemies.some(e => e.lock > 0 || e.firing);
  if (!c.guard && m.guard > 0.5 && hot && m.took < 8) c.guard = true;
  c.aim = faced(g) ?? c.aim;
  return c;
}
