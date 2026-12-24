// What the four marches are made of: who comes, from where, and what is asked for.
import { AREAS } from '../data/areas.ts';
import { MARCH, MAX_ENEMIES } from '../data/tune.ts';
import { liveCannons } from './cannon.ts';
import { count, say, spawnEnemy } from './combat.ts';
import { between } from './dice.ts';
import { clamp } from './math.ts';
import type { Game, March, Objective, Wall } from './types.ts';
import { nextWall } from './walls.ts';

// One part of a march. `enter` runs once, in its first step; `step` says what to do; it is over when `done` says so.
export interface Leg {
  enter: (g: Game, march: March) => void;
  step: (g: Game, march: March, dt: number) => Objective;
  done: (g: Game, march: March) => boolean;
}
export const half = (g: Game): number => AREAS[g.mission].half;

export function once(march: March, key: string, when: boolean, run: () => void): void {
  if (march.flags[key] || !when) return;
  march.flags[key] = true;
  run();
}
const LEAP = 22; // they come down from the line when it is this near to their places; else they walk in (m)
// grunts out of the dark ahead, but on this side of the next line
export function fromAhead(g: Game, n: number): void {
  const wall = nextWall(g);
  const m = g.mech;
  const side = half(g) - 1;
  for (let i = 0; i < n && g.enemies.length < MAX_ENEMIES; i++) {
    const x = between(-side, side);
    const z = Math.max(m.z - between(30, 40), wall ? wall.z + 5 : -Infinity);
    const gz = Math.max(m.z - between(15, 24), wall ? wall.z + 5 : -Infinity);
    const leaps = wall && gz - wall.z < LEAP;
    const drop = leaps ? { t: 0.8 + i * 0.13, sec: 0.8, fromX: x, fromZ: wall.z, height: wall.height } : undefined;
    spawnEnemy(g, 'grunt', x, z, {
      gx: clamp(x + between(-3, 3), -side, side),
      gz,
      drop,
      cd: between(1, 2),
      hp: MARCH.gruntHp,
    });
  }
}
// grunts from a side street
export function fromSide(g: Game, n: number, side: number, ahead = 6): void {
  const m = g.mech;
  const edge = half(g) + 3;
  const wall = nextWall(g);
  for (let i = 0; i < n && g.enemies.length < MAX_ENEMIES; i++) {
    const z = Math.max(m.z - ahead + between(-6, 6), wall ? wall.z + 5 : -Infinity);
    const gx = side * between(edge * 0.55, edge - 4);
    spawnEnemy(g, 'grunt', side * edge, z, { gx, gz: z + between(-3, 3), flank: side * 1.1, hp: MARCH.gruntHp });
  }
  g.emit('siege', { side, x: side * edge, z: m.z - ahead });
}
export function hounds(g: Game, n: number, side = 0): void {
  const m = g.mech;
  const edge = half(g) - 1;
  const wall = nextWall(g);
  for (let i = 0; i < n && g.enemies.length < MAX_ENEMIES; i++) {
    const x = side ? side * edge : between(-edge, edge);
    const z = m.z - (side ? between(6, 16) : between(30, 38));
    spawnEnemy(g, 'hound', x, Math.max(z, wall ? wall.z + 3 : -Infinity), { t: i * 0.3 });
  }
  if (side) g.emit('siege', { side, x: side * edge, z: m.z - 10 });
}
export function sendRam(g: Game): void {
  const wall = nextWall(g);
  const z = Math.max(g.mech.z - 40, wall ? wall.z + 3 : -Infinity);
  spawnEnemy(g, 'ram', clamp(between(-4, 4), -half(g) + 3, half(g) - 3), z);
  g.emit('ram', null);
}
export function snipersAt(g: Game, places: [x: number, z: number, y: number][]): void {
  for (const [x, z, y] of places) spawnEnemy(g, 'sniper', x, z, { lift: y, cd: between(1, 2.6) });
}
// Small waves every `every` seconds while fewer than `few` are about.
export function trickle(g: Game, march: March, dt: number, every: number, few: number, send: () => void): void {
  march.trickle -= dt;
  if (march.trickle > 0) return;
  march.trickle = every;
  if (count(g, 'grunt') < few) send();
}
export const reached = (g: Game, z: number): boolean => g.mech.z < z;
export const opened = (g: Game, index: number): boolean => !!g.walls[index].gap;
export const goTo = (key: Objective['key'], z: number, more: Partial<Objective> = {}): Objective => ({
  key,
  x: 0,
  z,
  ...more,
});
// the tank, while there is one
export function tankGoal(g: Game): Objective | null {
  const tank = g.enemies.find(e => e.kind === 'tank');
  return tank ? { key: 'tank', x: tank.x, z: tank.z, need: 50 } : null;
}
export const wallGoal = (w: Wall, key: Objective['key'] = 'barricade'): Objective => ({
  key,
  x: w.parts[0].cx,
  z: w.z,
  need: w.parts[0].need,
});
// while the sappers are at a wall the goal is theirs
export function sapperGoal(g: Game, w: Wall): Objective {
  const x = w.parts[0].cx;
  if (g.blowing) return g.blowing.lit ? { key: 'blast', x, z: w.z + 2 } : { key: 'sweep', x, z: w.z - 8 };
  if (g.sappers) return { key: 'sappers', x, z: w.z + 2, fuse: g.sappers.part.fuse };
  return { key: 'toCrack', x, z: w.z + 2 };
}
export function cannonGoal(g: Game, march: March): Objective {
  const live = liveCannons(g);
  const at = live.find(c => c.st === 'aim') ?? live[0] ?? march.cannons[0];
  const hits = march.cannons.reduce((a, c) => a + c.hits, 0);
  const key = g.mech.shell ? 'cannonBack' : at.st === 'aim' ? 'cannonAim' : 'cannon';
  return { key, x: at.x, y: at.y + 2.5, z: at.z, hits, hitsOf: march.cannons.reduce((a, c) => a + c.need, 0) };
}
export const tell = (g: Game, key: string, sec = 4): void => say(g, 'sergeant', key, sec, true);
export const order = (g: Game, key: string, sec = 4.4): void => say(g, 'hq', key, sec);
