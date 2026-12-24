// The enemies that come at the beach.
import { MAX_ENEMIES } from '../data/tune.ts';
import { spawnEnemy } from './combat.ts';
import { between, roll } from './dice.ts';
import { clamp } from './math.ts';
import type { Game } from './types.ts';
import { frontZ } from './walls.ts';

export interface GruntWave {
  landZ?: number; // where they come down (default: just inside the front line)
  fromZ?: number;
  height?: number;
  flank?: number;
}
export function gruntWave(g: Game, n: number, o: GruntWave = {}): void {
  const front = frontZ(g);
  for (let i = 0; i < n; i++) {
    if (g.enemies.length > MAX_ENEMIES) return;
    const x = clamp(between(-19, 19) + between(-4, 4), -23, 23);
    const land = o.landZ ?? front + between(8, 20);
    const sec = between(0.75, 1.05);
    const fromX = x + between(-2, 2);
    const gz = land + between(-2, 2);
    const flank = o.flank ? o.flank * between(0.9, 1.3) : between(-0.25, 0.25);
    const drop = { t: sec + i * 0.13, sec, fromX, fromZ: o.fromZ ?? front, height: o.height ?? 5.4 };
    spawnEnemy(g, 'grunt', x, land, { gx: x, gz, drop, lift: 5, flank });
  }
}
export function houndWave(g: Game, n: number, fixedSide?: number): void {
  const front = frontZ(g);
  for (let i = 0; i < n; i++) {
    if (g.enemies.length > MAX_ENEMIES) return;
    const side = fixedSide ?? (roll() < 0.5 ? -1 : 1);
    const x = side * between(21, 24);
    spawnEnemy(g, 'hound', x, clamp(g.mech.z - between(18, 34), front + 3, 40));
  }
}
