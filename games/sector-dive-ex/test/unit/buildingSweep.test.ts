// The finished building, whatever the seed: everything on its floors can be walked to and used. The generator checks
// itself before the islands, the sunken food court and the atrium's pieces are put in; this looks after them. (A short
// run of a sweep over 12,000 buildings.)
import { expect, test } from 'vitest';
import { createFloors, tileWorldOf } from '@engine/world/index.ts';
import { floorReach } from '../../../../engine/src/world/floors.ts';
import type { FloorPlan } from '../../src/world/building.ts';
import { BIOMES } from '../../src/data/biomes.ts';
import { BOSS_ORDER } from '../../src/data/bosses.ts';
import { makeBuilding } from '../../src/world/building.ts';

const SEEDS = 12; // buildings of each sector

test('building: every free tile of every room can be walked to, and no hazard floor is where it must not be', () => {
  const bad: string[] = [];
  for (let seed = 1; seed <= SEEDS; seed++)
    for (const biome of BIOMES) {
      const b = makeBuilding(biome, BOSS_ORDER[seed % BOSS_ORDER.length]!, seed * 7919),
        W = b.plans[0]!.gen.W,
        spot = (floor: number, k: number) => ({ floor, i: k % W, j: Math.floor(k / W) }),
        world = (p: FloorPlan) => tileWorldOf(p.gen),
        // (the end of a stairwell or lift that is a floor tile on both floors)
        top = (strip: number[]) => strip[strip.length - 1]!,
        floors = createFloors(
          b.plans.map(world),
          b.grounds,
          b.links.map(l => ({ kind: l.kind, a: spot(l.upper, top(l.strip)), b: spot(l.lower, top(l.strip)) })),
        ),
        g = b.plans[0]!.gen,
        start = g.rooms[g.startIdx]!,
        reach = floorReach(floors, {
          floor: 0,
          i: Math.floor(start.x + start.w / 2),
          j: Math.floor(start.y + start.h / 2),
        }),
        say = (what: string, floor: number, k: number) =>
          bad.push(`${biome.code} seed ${seed * 7919} floor ${floor} tile ${k % W},${Math.floor(k / W)}: ${what}`);
      b.plans.forEach((p, n) => {
        const M = p.gen.maps,
          free = p.gen.rooms.map(() => 0);
        M.grid.forEach((v, k) => {
          const hot = p.gen.hazard[k] === 1;
          if (hot && (v !== 1 || M.cover[k] || M.ramp[k]! >= 0 || M.door?.[k])) say('hazard on no plain floor', n, k);
          if (v !== 1) return;
          if (!M.cover[k] && !reach[n]![k]) say('cannot be walked to', n, k);
          if (floors.grids[n]!.walkable(k) && !hot && M.roomOf[k]! >= 0) free[M.roomOf[k]!]!++;
        });
        free.forEach((count, room) => {
          if (count < 3) bad.push(`${biome.code} seed ${seed * 7919} floor ${n} room ${room}: ${count} free tiles`);
        });
      });
      for (const l of b.links)
        for (const n of [l.upper, l.lower])
          for (const k of [l.a, l.b]) {
            const p = b.plans[n]!;
            if (p.gen.maps.grid[k] !== 1 || p.gen.maps.cover[k] || p.gen.hazard[k]) say(`${l.kind} end not free`, n, k);
          }
    }
  expect(bad).toEqual([]);
});
