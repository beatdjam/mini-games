// Floors, walls, ceilings, stairs and the roof: flat faces cut into a grid (the soft light is baked into its corners),
// one group for each room and each material.
import * as THREE from 'three';
import {
  LEVEL_HEIGHT,
  type Level,
  type Room,
  type RoomKind,
  type School,
  type Stair,
  type Wall,
} from '../../data/school/types.ts';
import type { Vec3 } from '../geo.ts';
import { PAINT } from './paints.ts';
import { HALF_WALL, floorOf, holds, roomAt } from './plan.ts';
import type { SkinId } from './textures.ts';

const GRID = 0.55; // m between the corners of the grid

export class Faces {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly uv: number[] = [];
  private readonly room: number[] = [];
  private readonly index: number[] = [];

  // a rectangle from `o` along `u` and `v`; `at` is where it starts on its texture (m). `upright` turns the texture, so
  // that the boards of a wall stand
  rect(
    o: Vec3,
    u: Vec3,
    v: Vec3,
    color: number,
    room: number,
    metres: number,
    at: [number, number] = [0, 0],
    upright = false,
  ): void {
    const [lu, lv] = [Math.hypot(...u), Math.hypot(...v)];
    const [nu, nv] = [Math.max(1, Math.ceil(lu / GRID)), Math.max(1, Math.ceil(lv / GRID))];
    const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize();
    const c = new THREE.Color(color).convertSRGBToLinear();
    const first = this.room.length;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [a, b] = [i / nu, j / nv];
        this.position.push(o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b);
        this.normal.push(n.x, n.y, n.z);
        this.color.push(c.r, c.g, c.b);
        const [s, t] = [(at[0] + lu * a) / metres, (at[1] + lv * b) / metres];
        this.uv.push(upright ? t : s, upright ? s : t);
        this.room.push(room);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = first + j * (nu + 1) + i;
        this.index.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1);
      }
  }
  geometry(): THREE.BufferGeometry {
    const made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    made.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    made.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    made.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    made.setAttribute('aRoom', new THREE.Float32BufferAttribute(this.room, 1));
    made.setIndex(this.index);
    return made;
  }
}

type Band = { to: number; skin: SkinId; color: number };
interface Look {
  floor: { skin: SkinId; color: number; metres?: number } | null;
  walls: Band[]; // from the floor up
  ceiling: { skin: SkinId; color: number } | null;
}
const TOP = 99;
const boarded = (color: number, to = 1, skin: SkinId = 'plaster'): Band[] => [
  { to, skin: 'wood', color: PAINT.boards },
  { to: TOP, skin, color },
];
const painted = (low: number, high: number, to = 1.1): Band[] => [
  { to, skin: 'plaster', color: low },
  { to: TOP, skin: 'plaster', color: high },
];
const white: Look['ceiling'] = { skin: 'board', color: PAINT.ceiling };
const vinyl = { skin: 'vinyl' as const, color: PAINT.floorTiles };
const LOOKS: Record<RoomKind, Look> = {
  corridor: { floor: { skin: 'wood', color: PAINT.floorHall }, walls: boarded(PAINT.wallWarm), ceiling: white },
  class: { floor: { skin: 'wood', color: PAINT.floorClass }, walls: boarded(PAINT.wallWarm), ceiling: white },
  office: { floor: vinyl, walls: painted(PAINT.wallGreen, PAINT.wallWarm), ceiling: white },
  infirmary: { floor: vinyl, walls: painted(PAINT.wallBlue, PAINT.wallWarm), ceiling: white },
  science: { floor: vinyl, walls: painted(PAINT.wallGreen, PAINT.wallWarm), ceiling: white },
  // (the holes in the walls of a music room are those of its ceiling)
  music: {
    floor: { skin: 'wood', color: PAINT.floorClass },
    walls: boarded(PAINT.wallCream, 0.9, 'board'),
    ceiling: white,
  },
  library: { floor: { skin: 'wood', color: PAINT.floorHall }, walls: boarded(PAINT.wallCream), ceiling: white },
  art: { floor: vinyl, walls: boarded(PAINT.wallWarm), ceiling: white },
  broadcast: {
    floor: vinyl,
    walls: [{ to: TOP, skin: 'board', color: PAINT.wallCream }],
    ceiling: white,
  },
  toilet: {
    floor: { skin: 'tile', color: PAINT.floorToilet },
    walls: [
      { to: 1.6, skin: 'tile', color: PAINT.wallTile },
      { to: TOP, skin: 'plaster', color: PAINT.wallBlue },
    ],
    ceiling: { skin: 'plaster', color: PAINT.wallWarm },
  },
  entrance: {
    floor: { skin: 'concrete', color: PAINT.floorBare },
    walls: painted(PAINT.wallGreen, PAINT.wallWarm),
    ceiling: white,
  },
  gym: {
    floor: { skin: 'wood', color: PAINT.floorGym },
    walls: [
      { to: 2.6, skin: 'wood', color: PAINT.boards },
      { to: TOP, skin: 'plaster', color: PAINT.wallWarm },
    ],
    ceiling: { skin: 'plaster', color: PAINT.slab },
  },
  stairs: {
    floor: null,
    walls: [{ to: TOP, skin: 'plaster', color: PAINT.wallWarm }],
    ceiling: { skin: 'plaster', color: PAINT.wallWarm },
  },
  yard: {
    floor: { skin: 'ground', color: PAINT.earth },
    walls: [
      { to: 0.5, skin: 'concrete', color: PAINT.outsideLow },
      { to: TOP, skin: 'concrete', color: PAINT.outside },
    ],
    ceiling: null,
  },
};
const METRES: Record<SkinId, number> = {
  wood: 1.6,
  plaster: 3.2,
  board: 1.82,
  concrete: 2.4,
  tile: 1,
  vinyl: 2.4,
  ground: 3.4,
  grunge: 1.3,
};
// (the covered walk has bare walls, and concrete under the feet)
const lookOf = (room: Room): Look =>
  room.id === 'walk'
    ? {
        floor: { skin: 'concrete', color: PAINT.floorBare },
        walls: [{ to: TOP, skin: 'concrete', color: PAINT.wallBare }],
        ceiling: { skin: 'concrete', color: PAINT.slab },
      }
    : LOOKS[room.kind];

export const GATE_HIGH = 1.9; // m: the only walls of this height are the two gates
export const STEPS = 12; // in a flight

// Every face of the building, by room (its number, or -1 beyond the grounds) and material.
export function buildShell(school: School): Map<number, Map<SkinId, Faces>> {
  const all = new Map<number, Map<SkinId, Faces>>();
  const last = school.rooms.length;
  const faces = (room: number, skin: SkinId): Faces => {
    const group = all.get(room) ?? new Map<SkinId, Faces>();
    all.set(room, group);
    const made = group.get(skin) ?? new Faces();
    group.set(skin, made);
    return made;
  };
  const put = (
    room: number,
    skin: SkinId,
    color: number,
    o: Vec3,
    u: Vec3,
    v: Vec3,
    at: [number, number],
    m?: number,
  ) => faces(room, skin).rect(o, u, v, color, room < 0 ? last : room, m ?? METRES[skin], at);

  // ---- walls: both faces, cut where the room beside them changes, and in bands of colour
  const side = (w: Wall, alongX: boolean, a: number, b: number, s: 1 | -1): void => {
    const at = alongX ? w.z0 : w.x0;
    const middle = (a + b) / 2;
    const inside: [number, number] = alongX ? [middle, at + s * 0.3] : [at + s * 0.3, middle];
    const index = roomAt(school, w.level, ...inside);
    const room = school.rooms[index];
    const outside = !room || room.kind === 'yard';
    const floor = floorOf(w.level);
    const roof = room && !outside && room.kind !== 'stairs' ? room.high : TOP;
    const top = Math.min(w.high, roof);
    const garden = outside && w.high < 3; // the block wall around the grounds
    const bands: Band[] = garden
      ? [{ to: TOP, skin: 'concrete', color: PAINT.blockWall }]
      : outside && w.level === 1
        ? [{ to: TOP, skin: 'concrete', color: PAINT.outside }]
        : outside
          ? LOOKS.yard.walls
          : lookOf(room).walls;
    let y = w.low;
    for (const band of bands) {
      const to = Math.min(band.to, top);
      if (to <= y) continue;
      const face = at + s * HALF_WALL;
      // u runs so that the face looks to its side
      const o: Vec3 = alongX ? [s > 0 ? a : b, floor + y, face] : [face, floor + y, s > 0 ? b : a];
      const u: Vec3 = alongX ? [s * (b - a), 0, 0] : [0, 0, -s * (b - a)];
      const start = s > 0 ? a : -b;
      if (band.skin === 'wood') {
        faces(index, 'wood').rect(o, u, [0, to - y, 0], band.color, index, METRES.wood, [start, y], true);
      } else put(index, band.skin, band.color, o, u, [0, to - y, 0], [start, y + floor]);
      y = to;
    }
    // the thickness, seen in windows and doorways: half of it goes with each side
    const trim = outside ? PAINT.outside : PAINT.wallWarm;
    const skin: SkinId = outside ? 'concrete' : 'plaster';
    const [near, far] = s > 0 ? [at, at + HALF_WALL] : [at - HALF_WALL, at];
    const h = top - w.low;
    // (where the wall goes on, its end is not seen)
    const goesOn = (end: number): boolean =>
      school.walls.some(
        o =>
          o !== w &&
          !o.window &&
          o.level === w.level &&
          o.low <= w.low &&
          o.high >= Math.min(w.high, top) &&
          (alongX
            ? o.z0 === at && o.z1 === at && (o.x0 === end || o.x1 === end)
            : o.x0 === at && o.x1 === at && (o.z0 === end || o.z1 === end)),
      ) ||
      (end !== (alongX ? w.x0 : w.z0) && end !== (alongX ? w.x1 : w.z1));
    const [capA, capB] = [!goesOn(a), !goesOn(b)];
    if (alongX) {
      if (capA) put(index, skin, trim, [a, floor + w.low, near], [0, 0, far - near], [0, h, 0], [0, 0]);
      if (capB) put(index, skin, trim, [b, floor + w.low, far], [0, 0, near - far], [0, h, 0], [0, 0]);
      put(index, skin, trim, [a, floor + top, far], [b - a, 0, 0], [0, 0, near - far], [a, 0]);
      if (w.low) put(index, skin, trim, [a, floor + w.low, near], [b - a, 0, 0], [0, 0, far - near], [a, 0]);
    } else {
      if (capA) put(index, skin, trim, [far, floor + w.low, a], [near - far, 0, 0], [0, h, 0], [0, 0]);
      if (capB) put(index, skin, trim, [near, floor + w.low, b], [far - near, 0, 0], [0, h, 0], [0, 0]);
      put(index, skin, trim, [near, floor + top, b], [far - near, 0, 0], [0, 0, a - b], [a, 0]);
      if (w.low) put(index, skin, trim, [near, floor + w.low, a], [far - near, 0, 0], [0, 0, b - a], [a, 0]);
    }
  };
  // (the edge of the stage and the sides of its steps)
  const inGym = (w: Wall): boolean =>
    w.high <= 1 && w.low === 0 && school.rooms.some(r => r.kind === 'gym' && holds(r, w.x0, w.z0));
  // drawn with the stairs, or as a gate
  const railing = (w: Wall): boolean => (w.x0 === w.x1 && Math.abs(w.x0) === 25) || w.high === GATE_HIGH || inGym(w);
  for (const w of school.walls) {
    if (w.window || railing(w)) continue;
    const alongX = w.z0 === w.z1;
    const [from, to] = alongX ? [w.x0, w.x1] : [w.z0, w.z1];
    const cuts = new Set([from, to]);
    for (const r of school.rooms)
      for (const edge of alongX ? [r.x0, r.x1] : [r.z0, r.z1]) if (edge > from && edge < to) cuts.add(edge);
    const list = [...cuts].sort((a, b) => a - b);
    for (let i = 1; i < list.length; i++) {
      side(w, alongX, list[i - 1], list[i], 1);
      side(w, alongX, list[i - 1], list[i], -1);
    }
  }

  // ---- floors and ceilings
  school.rooms.forEach((r, i) => {
    const look = lookOf(r);
    const [w, d, y] = [r.x1 - r.x0, r.z1 - r.z0, floorOf(r.level)];
    if (look.floor) {
      const { skin, color, metres } = look.floor;
      put(i, skin, color, [r.x0, y, r.z1], [w, 0, 0], [0, 0, -d], [r.x0, -r.z1], metres);
    }
    if (look.ceiling && r.high && !(r.kind === 'stairs' && r.level === 0))
      put(i, look.ceiling.skin, look.ceiling.color, [r.x0, y + r.high, r.z0], [w, 0, 0], [0, 0, d], [r.x0, r.z0]);
  });

  // ---- stairs
  for (const s of school.stairs) stair(s);
  function stair(s: Stair): void {
    const middle = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2] as const;
    const index = school.rooms.findIndex(r => r.level === 0 && holds(r, ...middle));
    const gym = school.rooms[index].kind === 'gym';
    const [skin, color]: [SkinId, number] = gym ? ['wood', PAINT.floorGym] : ['concrete', PAINT.floorBare];
    const [w, d] = [s.x1 - s.x0, s.z1 - s.z0];
    const along: Vec3 = [w, 0, 0];
    if (s.y0 === s.y1) {
      put(index, skin, color, [s.x0, s.y0, s.z1], along, [0, 0, -d], [s.x0, -s.z1]);
      return;
    }
    const steps = Math.round((s.y1 - s.y0) / (LEVEL_HEIGHT / 2 / STEPS));
    const rise = (s.y1 - s.y0) / steps;
    for (let i = 0; i < steps; i++) {
      const y = s.y0 + rise * (i + 1);
      if (s.axis === 'z') {
        const run = d / steps;
        // (climbing to -z shows the front of a step to the south)
        const front = s.up < 0 ? s.z1 - run * i : s.z0 + run * i;
        const u: Vec3 = s.up < 0 ? [w, 0, 0] : [-w, 0, 0];
        const x = s.up < 0 ? s.x0 : s.x1;
        put(index, skin, color, [x, y - rise, front], u, [0, rise, 0], [0, 0]);
        put(index, skin, color, [x, y, front], u, [0, 0, s.up * run], [0, i * run]);
      } else {
        const run = w / steps;
        const front = s.up < 0 ? s.x1 - run * i : s.x0 + run * i;
        const u: Vec3 = s.up < 0 ? [0, 0, -d] : [0, 0, d];
        const z = s.up < 0 ? s.z1 : s.z0;
        put(index, skin, color, [front, y - rise, z], u, [0, rise, 0], [0, 0]);
        put(index, skin, color, [front, y, z], u, [s.up * run, 0, 0], [0, i * run]);
        // its open sides
        for (const t of [1, -1]) {
          const face = t > 0 ? s.z1 : s.z0;
          const o: Vec3 = [t > 0 ? s.x0 : front, y - rise, face];
          put(index, skin, PAINT.boards, o, [t * (front - s.x0), 0, 0], [0, rise, 0], [0, 0]);
        }
      }
    }
  }
  // the front of the stage in the gym
  const gym = school.rooms.findIndex(r => r.kind === 'gym');
  const boards = school.stairs.find(s => s.y0 === s.y1 && s.y0 < 1);
  if (boards)
    put(
      gym,
      'wood',
      PAINT.timberDark,
      [boards.x1, 0, boards.z1],
      [0, 0, boards.z0 - boards.z1],
      [0, boards.y0, 0],
      [0, 0],
    );
  return all;
}

// Everything that keeps out the moonlight, as one plain shape: walls, slabs, the roof.
export function buildCaster(school: School, extra: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const position: number[] = [];
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void => {
    const shape = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed();
    shape.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    position.push(...Array.from(shape.getAttribute('position').array));
  };
  const t = HALF_WALL - 0.01;
  for (const w of school.walls) {
    if (w.window) continue;
    const y = floorOf(w.level);
    box(w.x0 - t, y + w.low - (w.low ? 0 : 0.15), w.z0 - t, w.x1 + t, y + w.high, w.z1 + t);
  }
  const slab = (r: Room, y: number): void => box(r.x0, y, r.z0, r.x1, y + 0.2, r.z1);
  for (const r of school.rooms) {
    if (!r.high || (r.kind === 'stairs' && r.level === 0)) continue;
    slab(r, floorOf(r.level) + r.high - 0.01);
  }
  for (const s of school.stairs) if (s.y0 === s.y1) box(s.x0, 0, s.z0, s.x1, s.y0 - 0.03, s.z1);
  for (const g of extra) {
    const flat = g.index ? g.toNonIndexed() : g;
    const from = flat.getAttribute('position');
    for (let i = 0; i < from.count; i++) position.push(from.getX(i), from.getY(i), from.getZ(i));
  }
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  return made;
}
export const levelOf = (y: number): Level => (y > LEVEL_HEIGHT - 0.35 ? 1 : 0);
