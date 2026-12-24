// Mortar shells: a circle on the ground that no shield stops.
import { MORTAR } from '../data/tune.ts';
import { alive, blast, everyone, hurtMan, hurtMech } from './combat.ts';
import { between, roll } from './dice.ts';
import type { Game } from './types.ts';

function launch(g: Game): void {
  const men = alive(g);
  const at = men.length ? men[Math.floor(roll() * men.length)] : g.mech;
  // the squad goes where the mech goes, so it leads the shot by the mech's speed
  g.zones.push({
    x: at.x + between(-1.5, 1.5) + g.mech.vx * 0.7,
    z: at.z + between(-1.5, 1.5) + g.mech.vz * 0.7,
    r: MORTAR.r,
    t: 0,
    sec: MORTAR.sec,
  });
  g.emit('mortar', null);
}
export function stepMortars(g: Game, dt: number): void {
  const m = g.mech;
  const gunBusy = g.gun.st === 'aim' || g.gun.st === 'catch' || g.gun.st === 'hold';
  // it holds its fire while the shield is nearly full and while the sappers work, so those moments stay clear
  if (g.mortar.on && g.phase === 'play' && !gunBusy && m.press < 80 && !m.charge && !g.sappers && !g.blowing) {
    g.mortar.t -= dt;
    if (g.mortar.t <= 0) {
      g.mortar.t = g.mortar.every * between(0.8, 1.2);
      launch(g);
    }
  }
  let n = 0;
  for (const z of g.zones) {
    z.t += dt;
    if (z.t < z.sec) {
      g.zones[n++] = z;
      continue;
    }
    g.emit('boom', { x: z.x, z: z.z, s: 1.9, mortar: true });
    if (Math.hypot(m.x - z.x, m.z - z.z) < z.r + 0.8) hurtMech(g, 17, z.x, z.z);
    for (const p of everyone(g)) {
      const d = Math.hypot(p.x - z.x, p.z - z.z);
      if (d < z.r) hurtMan(g, p, d < z.r * 0.62 ? 60 : 14);
    }
    blast(g, { x: z.x, z: z.z, r: z.r, enemy: 60, men: 0 });
  }
  g.zones.length = n;
}
