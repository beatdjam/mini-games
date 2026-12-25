// Which rooms the camera can see: it looks through every door and window of its own room, and from there on through
// theirs, as long as something of the opening is left on the screen.
import * as THREE from 'three';
import { LEVEL_HEIGHT, type School } from '../../data/school/types.ts';
import { floorOf, holds, roomAt, roomOf } from './plan.ts';

interface Portal {
  to: number;
  corners: THREE.Vector3[];
  window: boolean;
  far: number; // seen from no further than this (m)
}
const DEPTH = 7; // rooms one behind the other
const INTO_WINDOW = 17; // m: from the yard, the dark behind a window further away shows nothing
type Clip = [x0: number, y0: number, x1: number, y1: number];

export interface Sight {
  // the rooms in sight; the last number, beyond the grounds, is there when the sky is
  look: (camera: THREE.PerspectiveCamera) => Set<number>;
}
export function createSight(school: School): Sight {
  const portals: Portal[][] = school.rooms.map(() => []);
  const isYard = (i: number): boolean => school.rooms[i].kind === 'yard';
  const join = (a: number, b: number, corners: THREE.Vector3[], window: boolean): void => {
    if (a === b || a < 0 || b < 0) return;
    portals[a].push({ to: b, corners, window, far: window && isYard(a) && !isYard(b) ? INTO_WINDOW : 999 });
    portals[b].push({ to: a, corners, window, far: window && isYard(b) && !isYard(a) ? INTO_WINDOW : 999 });
  };
  const opening = (
    level: 0 | 1,
    alongX: boolean,
    a: number,
    e: number,
    at: number,
    low: number,
    high: number,
    window: boolean,
  ): void => {
    const y = floorOf(level);
    const middle = (a + e) / 2;
    const corners = [
      [a, low],
      [e, low],
      [e, high],
      [a, high],
    ].map(([k, h]) => (alongX ? new THREE.Vector3(k, y + h, at) : new THREE.Vector3(at, y + h, k)));
    const [one, two] = [0.3, -0.3].map(s =>
      alongX ? roomAt(school, level, middle, at + s) : roomAt(school, level, at + s, middle),
    );
    join(one, two, corners, window);
  };
  for (const w of school.walls)
    if (w.window)
      if (w.z0 === w.z1) opening(w.level, true, w.x0, w.x1, w.z0, w.low, w.high, true);
      else opening(w.level, false, w.z0, w.z1, w.x0, w.low, w.high, true);
  for (const d of school.doors) {
    const alongX = d.along === 'x';
    const middle = alongX ? d.x : d.z;
    const high = 2.8;
    opening(d.level, alongX, middle - d.wide / 2, middle + d.wide / 2, alongX ? d.z : d.x, 0, high, false);
  }
  // openings that are no doors
  const index = (id: string): number => school.rooms.findIndex(r => r.id === id);
  const wide = (a: string, b: string, corners: [number, number, number][]): void =>
    join(
      index(a),
      index(b),
      corners.map(c => new THREE.Vector3(...c)),
      false,
    );
  wide('walk', 'garden', [
    [17, 0, -20],
    [17, 0, -6],
    [17, 2.8, -6],
    [17, 2.8, -20],
  ]);
  wide('court', 'garden', [
    [-17, 0, -6],
    [17, 0, -6],
    [17, 9, -6],
    [-17, 9, -6],
  ]);
  // the wells of the stairs: over the rail one looks down, and up
  for (const [side, x0, x1] of [
    ['W', -28, -22],
    ['E', 22, 28],
  ] as const) {
    wide(`stair${side}1`, `stair${side}2`, [
      [x0, LEVEL_HEIGHT, -6],
      [x1, LEVEL_HEIGHT, -6],
      [x1, LEVEL_HEIGHT, 0],
      [x0, LEVEL_HEIGHT, 0],
    ]);
    wide(`stair${side}2`, 'hall2', [
      [x0, LEVEL_HEIGHT, 0],
      [x1, LEVEL_HEIGHT, 0],
      [x1, 6.6, 0],
      [x0, 6.6, 0],
    ]);
  }

  const seen = new Set<number>();
  const eye = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const p = new THREE.Vector4();
  let last = 0;
  // the part of the screen that an opening covers, within what is left of it
  function project(portal: Portal, clip: Clip): Clip | null {
    let [x0, y0, x1, y1] = [9, 9, -9, -9];
    let behind = 0;
    for (const corner of portal.corners) {
      p.set(corner.x, corner.y, corner.z, 1).applyMatrix4(matrix);
      if (p.w < 0.05) {
        behind++;
        continue;
      }
      [x0, y0] = [Math.min(x0, p.x / p.w), Math.min(y0, p.y / p.w)];
      [x1, y1] = [Math.max(x1, p.x / p.w), Math.max(y1, p.y / p.w)];
    }
    if (behind === portal.corners.length) return near(portal) ? clip : null;
    if (behind) return clip; // it goes past the camera
    const left: Clip = [Math.max(x0, clip[0]), Math.max(y0, clip[1]), Math.min(x1, clip[2]), Math.min(y1, clip[3])];
    return left[2] > left[0] && left[3] > left[1] ? left : null;
  }
  const near = (portal: Portal): boolean => distance(portal) < 0.7;
  function distance(portal: Portal): number {
    const [a, , c] = portal.corners;
    const d = (v: number, k: number, e: number): number => Math.max(Math.min(k, e) - v, 0, v - Math.max(k, e));
    return Math.hypot(d(eye.x, a.x, c.x), d(eye.y, a.y, c.y), d(eye.z, a.z, c.z));
  }
  function flood(room: number, clip: Clip, depth: number, from: number, inside = !isYard(room)): void {
    seen.add(room);
    if (isYard(room)) seen.add(school.rooms.length);
    if (depth >= DEPTH) return;
    for (const portal of portals[room]) {
      if (portal.to === from || distance(portal) > portal.far) continue;
      // from a room, across a yard and through one more window there is only darkness
      if (inside && portal.window && isYard(room) && !isYard(portal.to)) continue;
      const left = project(portal, clip);
      if (left) flood(portal.to, left, depth + 1, room, inside);
    }
  }
  return {
    look(camera) {
      seen.clear();
      eye.setFromMatrixPosition(camera.matrixWorld);
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const here = roomOf(school, eye.x, eye.y, eye.z);
      if (here >= 0) last = here;
      flood(last, [-1, -1, 1, 1], 0, -1);
      // a camera that brushes a wall may stand in the next room already
      school.rooms.forEach((r, i) => {
        if (r.level === (eye.y > LEVEL_HEIGHT - 0.35 ? 1 : 0) && i !== last && holds(r, eye.x, eye.z, 0.4))
          flood(i, [-1, -1, 1, 1], 0, -1);
      });
      return seen;
    },
  };
}
