// The soft light of a room, worked out once at every corner of its surfaces: the night sky through its windows, and its
// lamps (switched on and off by a number per room). A corridor has no lamps that work, so there the second value is the
// light that falls out of the lit rooms beside it, worked out again when a lamp changes.
import * as THREE from 'three';
import type { Room, School } from '../../data/school/types.ts';
import { fixtures, floorOf, holds, type Fixture } from './plan.ts';

interface Opening {
  x: number;
  y: number;
  z: number;
  nx: number; // into the room
  nz: number;
  area: number;
  strength: number;
  from: number; // the room whose light it lets in; -1 the night
}
interface Light {
  room: Room;
  openings: Opening[]; // to the night
  doors: Opening[]; // to rooms with lamps
  lamps: Fixture[];
  sky: number; // everywhere in the room, from light thrown back by its walls
}
const PIECE = 2; // m: long windows are cut into pieces this long
const NORTH_SKY = 1.25; // the side of the moon
const OTHER_SKY = 0.8;
const YARD_SKY = 0.5;
const FAR = 9; // m: lamps further away add nothing

export interface Bake {
  apply: (geometry: THREE.BufferGeometry) => void; // needs aRoom
  relight: (geometry: THREE.BufferGeometry, lit: (room: number) => boolean) => void; // corridors and yards only
}

function openingsOf(school: School, index: number): { openings: Opening[]; doors: Opening[] } {
  const room = school.rooms[index];
  const openings: Opening[] = [];
  const doors: Opening[] = [];
  const consider = (alongX: boolean, a: number, b: number, at: number, y0: number, y1: number, level: 0 | 1): void => {
    const count = Math.max(1, Math.round((b - a) / PIECE));
    for (let i = 0; i < count; i++) {
      const middle = a + ((i + 0.5) / count) * (b - a);
      for (const side of [1, -1]) {
        const inside = alongX ? [middle, at + side * 0.3] : [at + side * 0.3, middle];
        const outside = alongX ? [middle, at - side * 0.3] : [at - side * 0.3, middle];
        if (!holds(room, inside[0], inside[1])) continue;
        const other = school.rooms.findIndex(r => r.level === level && holds(r, outside[0], outside[1]));
        const night = other < 0 || school.rooms[other].kind === 'yard';
        if (!night && !school.rooms[other].lamps) continue;
        const floor = floorOf(level);
        (night ? openings : doors).push({
          x: alongX ? middle : at,
          y: floor + (y0 + y1) / 2,
          z: alongX ? at : middle,
          nx: alongX ? 0 : side,
          nz: alongX ? side : 0,
          area: ((b - a) / count) * (y1 - y0),
          strength: alongX && side > 0 ? NORTH_SKY : OTHER_SKY,
          from: night ? -1 : other,
        });
      }
    }
  };
  const sameWell = (level: number): boolean => level === room.level || room.kind === 'stairs';
  for (const w of school.walls)
    if (w.window && sameWell(w.level))
      if (w.z0 === w.z1) consider(true, w.x0, w.x1, w.z0, w.low, w.high, w.level);
      else consider(false, w.z0, w.z1, w.x0, w.low, w.high, w.level);
  for (const d of school.doors)
    if (d.level === room.level) {
      const alongX = d.along === 'x';
      const middle = alongX ? d.x : d.z;
      consider(alongX, middle - d.wide / 2, middle + d.wide / 2, alongX ? d.z : d.x, 0, 2.1, d.level);
    }
  return { openings, doors };
}

export function createBake(school: School): Bake {
  const lights: Light[] = school.rooms.map((room, i) => {
    const { openings, doors } = openingsOf(school, i);
    const size = 2 * (room.x1 - room.x0) * (room.z1 - room.z0);
    const sky = (openings.reduce((sum, o) => sum + o.area * o.strength, 0) / size) * 0.5;
    return {
      room,
      openings,
      doors,
      lamps: room.lamps ? fixtures(room).filter(f => !f.dead) : [],
      sky: Math.min(0.2, sky),
    };
  });
  const through = (o: Opening, x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    const [dx, dy, dz] = [o.x - x, o.y - y, o.z - z];
    const r2 = dx * dx + dy * dy + dz * dz + 0.05;
    const r = Math.sqrt(r2);
    const out = -(dx * o.nx + dz * o.nz) / r;
    if (out <= 0) return 0;
    // (a little light goes round the corner, so that nothing facing away is quite black)
    const facing = Math.max(0, ((dx * nx + dy * ny + dz * nz) / r) * 0.82 + 0.18);
    return (o.area * o.strength * out * facing) / (Math.PI * r2 + o.area);
  };
  const sky = (light: Light, p: number[], n: number[]): number => {
    if (!light.room.high) return YARD_SKY * (0.62 + 0.38 * n[1]);
    let sum = light.sky;
    for (const o of light.openings) sum += through(o, p[0], p[1], p[2], n[0], n[1], n[2]);
    return sum;
  };
  const lamp = (light: Light, p: number[], n: number[]): number => {
    if (!light.lamps.length) return 0;
    let sum = 0.09;
    for (const f of light.lamps) {
      const [dx, dy, dz] = [f.x - p[0], f.y - p[1], f.z - p[2]];
      const r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > FAR * FAR * (light.room.kind === 'gym' ? 3 : 1)) continue;
      const r = Math.sqrt(r2) + 0.001;
      const facing = Math.max(0, ((dx * n[0] + dy * n[1] + dz * n[2]) / r) * 0.8 + 0.2);
      const under = dy < 0 ? 0.35 : 1; // the shade over the tube
      sum += (facing * under * (light.room.kind === 'gym' ? 4.6 : 1.15)) / (1 + r2 * 0.55);
    }
    return sum;
  };
  const spill = (light: Light, p: number[], n: number[], lit: (room: number) => boolean): number => {
    let sum = 0;
    for (const o of light.doors) if (lit(o.from)) sum += through(o, p[0], p[1], p[2], n[0], n[1], n[2]) * 1.5;
    return sum;
  };
  const each = (
    geometry: THREE.BufferGeometry,
    fn: (light: Light | undefined, p: number[], n: number[], i: number) => void,
  ): void => {
    const [positions, normals, rooms] = ['position', 'normal', 'aRoom'].map(name => geometry.getAttribute(name));
    const [p, n] = [
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < positions.count; i++) {
      p[0] = positions.getX(i);
      p[1] = positions.getY(i);
      p[2] = positions.getZ(i);
      n[0] = normals.getX(i);
      n[1] = normals.getY(i);
      n[2] = normals.getZ(i);
      fn(lights[rooms.getX(i)], p, n, i);
    }
  };
  return {
    apply(geometry) {
      const out = new Float32Array(geometry.getAttribute('position').count * 2);
      each(geometry, (light, p, n, i) => {
        out[i * 2] = light ? sky(light, p, n) : YARD_SKY * (0.62 + 0.38 * n[1]);
        out[i * 2 + 1] = light ? lamp(light, p, n) : 0;
      });
      geometry.setAttribute('aBake', new THREE.BufferAttribute(out, 2));
    },
    relight(geometry, lit) {
      const bake = geometry.getAttribute('aBake');
      each(geometry, (light, p, n, i) => {
        if (light && !light.lamps.length) bake.setY(i, spill(light, p, n, lit));
      });
      (bake as THREE.BufferAttribute).needsUpdate = true; // (made above, never interleaved)
    },
  };
}
