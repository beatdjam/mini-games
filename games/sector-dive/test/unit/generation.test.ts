// The generated maps of every sector over many seeds: every floor tile can be reached from the start and left again.
import { expect, test } from 'vitest';
import { createRng } from '@engine/core/index.ts';
import { SIDE_STEP, createTileGrid } from '@engine/world/tiles.ts';
import { tileWorldOf } from '@engine/world/dungeonGen.ts';
import { BIOMES } from '../../src/data/biomes.ts';
import { generateLevel } from '../../src/world/levelGen.ts';

const SEEDS = 200;

test.each(BIOMES.map(b => [b.code, b] as const))('%s: no floor is cut off, hazards lie on plain floor', (_, biome) => {
  for (let seed = 0; seed < SEEDS; seed++) {
    const { W, H, maps, rooms, hazard, startIdx } = generateLevel(biome, false, null, createRng(seed));
    const tiles = createTileGrid(tileWorldOf({ W, H, maps, rooms }));
    const room = rooms[startIdx]!;
    const inStart = (k: number) => tiles.walkable(k) && maps.roomOf[k] === startIdx;
    const start = Array.from(maps.grid.keys()).find(inStart)!;
    expect(start, `seed ${seed}: no start in ${JSON.stringify(room)}`).toBeDefined();
    // the flow field holds the ways back to the start; `reached` the ways out from it
    tiles.computeFlow(start % W, Math.floor(start / W));
    const reached = new Set([start]);
    for (const k of reached)
      SIDE_STEP.forEach(([i, j], side) => {
        const next = k + i + j * W;
        if (tiles.passable(k, next, side)) reached.add(next);
      });
    const cutOff = Array.from(maps.grid.keys()).filter(
      k => maps.grid[k] && !maps.cover[k] && (!reached.has(k) || tiles.world.flow[k] < 0),
    );
    expect(cutOff, `seed ${seed}`).toEqual([]);
    const oddHazards = Array.from(hazard.keys()).filter(k => hazard[k] && (!tiles.walkable(k) || maps.hgt[k] !== 0));
    expect(oddHazards, `seed ${seed}`).toEqual([]);
  }
});
