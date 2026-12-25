// How far something can go from one point towards another before it meets a wall, a ceiling, a floor or a tall piece of
// furniture. The camera over the shoulder uses it, and so does the torch.
import { LEVEL_HEIGHT, type School } from '../../data/school/types.ts';
import type { Vec } from '../../logic/types.ts';
import { HALF_WALL, floorOf, roomOf } from './plan.ts';

interface Box {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}
export interface CameraBlock {
  // 0..1 of the way from `from` to `to`; `radius` is kept clear (m)
  reach: (from: Vec, to: Vec, radius?: number) => number;
}
const LOW = 0.75; // m: the camera looks over furniture lower than this

export function createCameraBlock(school: School): CameraBlock {
  const boxes: Box[] = [
    ...school.walls.map(w => {
      const y = floorOf(w.level);
      return {
        x0: w.x0 - HALF_WALL,
        z0: w.z0 - HALF_WALL,
        x1: w.x1 + HALF_WALL,
        z1: w.z1 + HALF_WALL,
        y0: y + w.low,
        y1: y + w.high,
      };
    }),
    ...school.blocks
      .filter(b => b.top > LOW && b.look !== 'tree')
      .map(b => ({ x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, y0: floorOf(b.level), y1: floorOf(b.level) + b.top })),
  ];
  return {
    reach(from, to, radius = 0.18) {
      const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
      let free = 1;
      const slab = (at: number, way: number, low: number, high: number, range: [number, number]): boolean => {
        if (Math.abs(way) < 1e-6) return at > low && at < high;
        const [a, b] = [(low - at) / way, (high - at) / way];
        range[0] = Math.max(range[0], Math.min(a, b));
        range[1] = Math.min(range[1], Math.max(a, b));
        return range[0] <= range[1];
      };
      for (const b of boxes) {
        const range: [number, number] = [0, 1];
        if (!slab(from.x, dx, b.x0 - radius, b.x1 + radius, range)) continue;
        if (!slab(from.z, dz, b.z0 - radius, b.z1 + radius, range)) continue;
        if (!slab(from.y, dy, b.y0 - radius, b.y1 + radius, range)) continue;
        // (a head that is already inside the margin of a wall may still look away from it)
        if (range[0] > 0) free = Math.min(free, range[0]);
      }
      // the floor and the ceiling of the room it starts in
      const room = school.rooms[roomOf(school, from.x, from.y, from.z)];
      if (room && room.kind !== 'stairs' && Math.abs(dy) > 1e-6) {
        const y = floorOf(room.level);
        const limit = dy > 0 ? (room.high ? y + room.high - radius : Infinity) : y + radius;
        const t = (limit - from.y) / dy;
        if (t >= 0) free = Math.min(free, t);
      } else if (room && dy > 0) free = Math.min(free, Math.max(0, (LEVEL_HEIGHT * 2 - 0.6 - radius - from.y) / dy));
      return Math.max(0, free);
    },
  };
}
