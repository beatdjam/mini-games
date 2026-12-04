// The shot's path: a ray against the target boxes, as a pure function (slab method). No three, so a node test can run
// it. A candidate to move into the engine (D-23): it reads no game table, so every value comes in as an argument.
export interface Aabb {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

// The distance along the ray at which it enters the box, or null when it misses or enters past `range` (m).
function entryDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  range: number,
  box: Aabb,
): number | null {
  // The slab test of each axis, written out (no closure per call: this runs for every box of every ray).
  let near = 0;
  let far = range;
  if (Math.abs(dx) < 1e-12) {
    if (!(ox >= box.minX && ox <= box.maxX)) return null;
  } else {
    let t0 = (box.minX - ox) / dx;
    let t1 = (box.maxX - ox) / dx;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (!(near <= far)) return null;
  }
  if (Math.abs(dy) < 1e-12) {
    if (!(oy >= box.minY && oy <= box.maxY)) return null;
  } else {
    let t0 = (box.minY - oy) / dy;
    let t1 = (box.maxY - oy) / dy;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (!(near <= far)) return null;
  }
  if (Math.abs(dz) < 1e-12) {
    if (!(oz >= box.minZ && oz <= box.maxZ)) return null;
  } else {
    let t0 = (box.minZ - oz) / dz;
    let t1 = (box.maxZ - oz) / dz;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (!(near <= far)) return null;
  }
  return near <= far ? near : null;
}

const SEGMENT_SLACK = 1e-6; // m

export interface RayHit {
  index: number; // the box's place in the list
  dist: number; // how far along the ray the box starts (m)
}

// The first box a ray from (ox, oy, oz) toward (dx, dy, dz) meets within `range` m, with the distance to it, or null.
// The direction does not have to be normalized; every target is a box.
export function fireRayHit(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  range: number,
  targets: readonly Aabb[],
  skip: Aabb | null = null, // a box in the list that the ray ignores (the same object), instead of a filtered copy
): RayHit | null {
  const length = Math.hypot(dx, dy, dz);
  if (length < 1e-12 || range <= 0) return null;
  const nx = dx / length;
  const ny = dy / length;
  const nz = dz / length;
  // The box that holds the whole segment (with a little slack): a target outside it cannot be met, so the slab test
  // is left out for it. An unbounded range has no such box, and then every target is tested.
  const bounded = Number.isFinite(range);
  const ex = ox + nx * range;
  const ey = oy + ny * range;
  const ez = oz + nz * range;
  const lowX = Math.min(ox, ex) - SEGMENT_SLACK;
  const highX = Math.max(ox, ex) + SEGMENT_SLACK;
  const lowY = Math.min(oy, ey) - SEGMENT_SLACK;
  const highY = Math.max(oy, ey) + SEGMENT_SLACK;
  const lowZ = Math.min(oz, ez) - SEGMENT_SLACK;
  const highZ = Math.max(oz, ez) + SEGMENT_SLACK;
  let bestIndex = -1;
  let bestDist = 0;
  for (let i = 0; i < targets.length; i++) {
    const box = targets[i];
    if (box === skip) continue;
    if (
      bounded &&
      (box.maxX < lowX ||
        box.minX > highX ||
        box.maxY < lowY ||
        box.minY > highY ||
        box.maxZ < lowZ ||
        box.minZ > highZ)
    ) {
      continue;
    }
    const dist = entryDistance(ox, oy, oz, nx, ny, nz, range, box);
    if (dist !== null && (bestIndex < 0 || dist < bestDist)) {
      bestIndex = i;
      bestDist = dist;
    }
  }
  return bestIndex < 0 ? null : { index: bestIndex, dist: bestDist };
}

// The index of the first box a ray meets within `range` m, or -1.
export function fireRay(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  range: number,
  targets: readonly Aabb[],
): number {
  return fireRayHit(ox, oy, oz, dx, dy, dz, range, targets)?.index ?? -1;
}
