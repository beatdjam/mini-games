// The way from one place to another, through doors and over the stairs. The school is cut into small squares on two
// layers (the ground with the stairs, and the upper floor); the links between them are worked out once per school.
import type { School } from '../data/school/types.ts';
import { LEVEL_HEIGHT } from '../data/school/types.ts';
import { BODY } from '../data/tune.ts';
import { floorsAt, inRect, indexOf, isClear } from './space.ts';
import type { Vec } from './types.ts';

const CELL = 0.4; // m: narrower than what a 1.6 m door leaves free
const ROOMY = BODY.r + 0.04; // the squares keep this far from walls
const TIGHT = BODY.r - 0.03; // what a body really needs
const BRINK = [
  [0.1, 0],
  [-0.1, 0],
  [0, 0.1],
  [0, -0.1],
] as const;
const RINGS = 8; // squares: how far off a place to stand is looked for
const POCKET = 60; // squares: a patch smaller than this is not a place
const STEP_MAX = 0.45; // m: how much two linked squares may differ in height
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

interface Nav {
  school: School;
  x0: number;
  z0: number;
  nx: number;
  nz: number;
  size: number; // squares of one layer
  height: Float32Array; // by node (layer * size + cell); NaN where no one can stand
  links: Int32Array; // 8 per node, -1 for none
  part: Int32Array; // nodes that can reach one another share a number
  // the search's own notes, kept to spare the memory
  cost: Float32Array;
  from: Int32Array;
  seen: Int32Array;
  shut: Int32Array;
  round: number;
}
const navs = new WeakMap<School, Nav>();

function build(school: School): Nav {
  const { x0, z0, nx: wide, nz: deep } = indexOf(school);
  const nx = Math.ceil(wide / CELL);
  const nz = Math.ceil(deep / CELL);
  const size = nx * nz;
  const height = new Float32Array(size * 2).fill(NaN);
  // no square with its middle on the brink: a body a hair beside it would find another floor there
  const steady = (x: number, z: number, f: number): boolean =>
    BRINK.every(([dx, dz]) => floorsAt(school, x + dx, z + dz).some(o => Math.abs(o - f) <= BODY.stepUp));
  for (let c = 0; c < size; c++) {
    const x = x0 + ((c % nx) + 0.5) * CELL;
    const z = z0 + (Math.floor(c / nx) + 0.5) * CELL;
    for (const f of floorsAt(school, x, z)) {
      // the upper floor has a layer of its own; the ground and every ramp share the other
      const layer = Math.abs(f - LEVEL_HEIGHT) < 1e-6 ? 1 : 0;
      if (isClear(school, x, z, f, ROOMY) && steady(x, z, f)) height[layer * size + c] = f;
    }
  }
  // which stair a square is on: a stair is entered along its axis only, never over its side
  const stairs = new Int16Array(size);
  for (let c = 0; c < size; c++) {
    const x = x0 + ((c % nx) + 0.5) * CELL;
    const z = z0 + (Math.floor(c / nx) + 0.5) * CELL;
    stairs[c] = school.stairs.findIndex(s => inRect(s, x, z));
  }
  const overSide = (a: number, b: number, dx: number, dz: number): boolean => {
    if (stairs[a] === stairs[b]) return false;
    return [stairs[a], stairs[b]].some(i => i >= 0 && (school.stairs[i].axis === 'x' ? dz : dx) !== 0);
  };
  const links = new Int32Array(size * 16).fill(-1);
  const linkTo = (n: number, cx: number, cz: number): number => {
    if (cx < 0 || cz < 0 || cx >= nx || cz >= nz) return -1;
    const c = cz * nx + cx;
    for (const m of [c, c + size]) if (Math.abs(height[m] - height[n]) <= STEP_MAX) return m;
    return -1;
  };
  for (let n = 0; n < size * 2; n++) {
    if (Number.isNaN(height[n])) continue;
    const cx = (n % size) % nx;
    const cz = Math.floor((n % size) / nx);
    DIRS.forEach(([dx, dz], k) => {
      // no cutting of corners
      if (dx && dz && (linkTo(n, cx + dx, cz) < 0 || linkTo(n, cx, cz + dz) < 0)) return;
      const to = linkTo(n, cx + dx, cz + dz);
      if (to >= 0 && !overSide(n % size, to % size, dx, dz)) links[n * 8 + k] = to;
    });
  }
  const part = new Int32Array(size * 2).fill(-1);
  for (let n = 0, id = 0; n < size * 2; n++) {
    if (Number.isNaN(height[n]) || part[n] >= 0) continue;
    const open = [n];
    const all = [n];
    part[n] = id;
    for (let at = open.pop(); at !== undefined; at = open.pop())
      for (let k = 0; k < 8; k++) {
        const to = links[at * 8 + k];
        if (to < 0 || part[to] >= 0) continue;
        part[to] = id;
        open.push(to);
        all.push(to);
      }
    // a gap between furniture that only a step off the squares leads into: no one is sent there, and whoever stands in it
    // starts from the nearest square outside
    if (all.length < POCKET) for (const at of all) height[at] = NaN;
    id++;
  }
  return {
    ...{ school, x0, z0, nx, nz, size, height, links, part, round: 0 },
    cost: new Float32Array(size * 2),
    from: new Int32Array(size * 2),
    seen: new Int32Array(size * 2),
    shut: new Int32Array(size * 2),
  };
}
function navOf(school: School): Nav {
  let nav = navs.get(school);
  if (!nav) {
    nav = build(school);
    navs.set(school, nav);
  }
  return nav;
}
const xOf = (n: Nav, node: number): number => n.x0 + (((node % n.size) % n.nx) + 0.5) * CELL;
const zOf = (n: Nav, node: number): number => n.z0 + (Math.floor((node % n.size) / n.nx) + 0.5) * CELL;

// whether a body can be pushed straight from p to the middle of a square
function freeLine(n: Nav, p: Vec, node: number): boolean {
  const dx = xOf(n, node) - p.x;
  const dz = zOf(n, node) - p.z;
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.15);
  for (let i = 1; i <= steps; i++)
    if (!isClear(n.school, p.x + (dx * i) / steps, p.z + (dz * i) / steps, p.y, TIGHT)) return false;
  return true;
}
// The square someone at p stands on, or the nearest one that can be stood on. Someone in a gap too narrow for the
// squares gets the nearest one that is not behind furniture.
function nodeAt(n: Nav, p: Vec): number {
  const cx = Math.floor((p.x - n.x0) / CELL);
  const cz = Math.floor((p.z - n.z0) / CELL);
  const stands = isClear(n.school, p.x, p.z, p.y, TIGHT);
  let nearest = -1;
  for (let ring = 0; ring <= RINGS; ring++) {
    let best = -1;
    let bestD = Infinity;
    for (let dz = -ring; dz <= ring; dz++)
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const ax = cx + dx;
        const az = cz + dz;
        if (ax < 0 || az < 0 || ax >= n.nx || az >= n.nz) continue;
        for (const node of [az * n.nx + ax, az * n.nx + ax + n.size]) {
          const dy = Math.abs(n.height[node] - p.y);
          if (!(dy < 1)) continue;
          const d = Math.hypot(xOf(n, node) - p.x, zOf(n, node) - p.z) + dy;
          if (d >= bestD || (ring > 0 && stands && !freeLine(n, p, node))) {
            if (nearest < 0) nearest = node;
            continue;
          }
          best = node;
          bestD = d;
        }
      }
    if (best >= 0) return best;
    if (!stands && nearest >= 0) return nearest;
  }
  return nearest;
}

// A small heap of nodes by their cost so far plus the guess
class Heap {
  private readonly nodes: number[] = [];
  private readonly keys: number[] = [];
  get size(): number {
    return this.nodes.length;
  }
  push(node: number, key: number): void {
    let i = this.nodes.length;
    this.nodes.push(node);
    this.keys.push(key);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.keys[up] <= key) break;
      this.nodes[i] = this.nodes[up];
      this.keys[i] = this.keys[up];
      i = up;
    }
    this.nodes[i] = node;
    this.keys[i] = key;
  }
  pop(): number {
    const top = this.nodes[0];
    const node = this.nodes.pop() ?? -1;
    const key = this.keys.pop() ?? 0;
    const len = this.nodes.length;
    if (!len) return top;
    let i = 0;
    for (;;) {
      let kid = i * 2 + 1;
      if (kid >= len) break;
      if (kid + 1 < len && this.keys[kid + 1] < this.keys[kid]) kid++;
      if (this.keys[kid] >= key) break;
      this.nodes[i] = this.nodes[kid];
      this.keys[i] = this.keys[kid];
      i = kid;
    }
    this.nodes[i] = node;
    this.keys[i] = key;
    return top;
  }
}

// Fills `from` and `cost`; true when `goal` was reached. A goal of -1 floods everything within `max`.
function search(n: Nav, start: number, goal: number, max = Infinity): boolean {
  if (start < 0 || (goal >= 0 && n.part[start] !== n.part[goal])) return false;
  n.round++;
  const aimed = goal >= 0;
  const gx = aimed ? xOf(n, goal) : 0;
  const gz = aimed ? zOf(n, goal) : 0;
  const gy = aimed ? n.height[goal] : 0;
  // a floor between costs more than the straight line says
  const guess = (node: number): number =>
    aimed ? Math.max(Math.hypot(xOf(n, node) - gx, zOf(n, node) - gz), Math.abs(n.height[node] - gy)) : 0;
  const heap = new Heap();
  n.cost[start] = 0;
  n.from[start] = -1;
  n.seen[start] = n.round;
  heap.push(start, guess(start));
  while (heap.size) {
    const at = heap.pop();
    if (at === goal) return true;
    if (n.shut[at] === n.round) continue;
    n.shut[at] = n.round;
    for (let k = 0; k < 8; k++) {
      const to = n.links[at * 8 + k];
      if (to < 0 || n.shut[to] === n.round) continue;
      const cost = n.cost[at] + (k < 4 ? CELL : CELL * Math.SQRT2);
      if (cost > max || (n.seen[to] === n.round && n.cost[to] <= cost)) continue;
      n.seen[to] = n.round;
      n.cost[to] = cost;
      n.from[to] = at;
      heap.push(to, cost + guess(to));
    }
  }
  return false;
}
// whether a straight walk from a to b stays on linked squares
export function clearWalk(school: School, a: Vec, b: Vec): boolean {
  const n = navOf(school);
  let at = nodeAt(n, a);
  if (at < 0 || Math.abs(n.height[at] - a.y) > BODY.stepUp) return false;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.ceil(len / (CELL * 0.35));
  for (let i = 1; i <= steps; i++) {
    const cx = Math.floor((a.x + ((b.x - a.x) * i) / steps - n.x0) / CELL);
    const cz = Math.floor((a.z + ((b.z - a.z) * i) / steps - n.z0) / CELL);
    const here = at % n.size;
    if (cz * n.nx + cx === here) continue;
    const dx = cx - (here % n.nx);
    const dz = cz - Math.floor(here / n.nx);
    const k = DIRS.findIndex(d => d[0] === dx && d[1] === dz);
    at = k < 0 ? -1 : n.links[at * 8 + k];
    if (at < 0) return false;
  }
  return Math.abs(n.height[at] - b.y) < 0.6;
}
// The corners to walk by, the goal last; null when there is no way
export function findPath(school: School, a: Vec, b: Vec): Vec[] | null {
  const n = navOf(school);
  const goal = nodeAt(n, b);
  if (goal < 0 || !search(n, nodeAt(n, a), goal)) return null;
  const nodes: number[] = [];
  for (let at = goal; at >= 0; at = n.from[at]) nodes.push(at);
  nodes.reverse();
  const way: Vec[] = [];
  let last = -1;
  nodes.forEach((node, i) => {
    const next = nodes[i + 1];
    const dir = next === undefined ? -2 : next - node;
    // a corner, or a place every few squares, so that a body pushed aside finds back
    if (dir !== last || i % 5 === 0) way.push({ x: xOf(n, node), y: n.height[node], z: zOf(n, node) });
    last = dir;
  });
  return way;
}
// how far it is to walk; Infinity when there is no way
export function walkLength(school: School, a: Vec, b: Vec): number {
  const n = navOf(school);
  const goal = nodeAt(n, b);
  return goal >= 0 && search(n, nodeAt(n, a), goal) ? n.cost[goal] : Infinity;
}
// How far each of many places is to walk from here, for one look at the whole school; Infinity beyond `max`
export function walkLengths(school: School, from: Vec, to: readonly Vec[], max = Infinity): number[] {
  const n = navOf(school);
  search(n, nodeAt(n, from), -1, max);
  return to.map(p => {
    const node = nodeAt(n, p);
    return node >= 0 && n.seen[node] === n.round ? n.cost[node] : Infinity;
  });
}
export const canStand = (school: School, p: Vec): boolean => {
  const n = navOf(school);
  const node = nodeAt(n, p);
  return node >= 0 && Math.hypot(xOf(n, node) - p.x, zOf(n, node) - p.z) < 1;
};
