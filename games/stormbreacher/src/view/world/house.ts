// Windows and small houses, for every place that has some. A window is glass behind bars over a sill, not a bare slab.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { Build, type ColorValue } from '../geo.ts';

const GLASS = '#121417';
const DOOR = '#3a2d20';
const DOOR_PANEL = '#2c2219';
const SHADE = 0.45; // the upper panes of a lit window glow this much less: a blind
export interface PaneSpec {
  x: number; // the middle of the window, on the face of the wall
  y: number;
  z: number;
  w: number;
  h: number;
  ry: number; // 0 looks to +z
  lit: boolean;
  glow?: number;
  frame?: ColorValue;
}
export function addPane(b: Build, s: PaneSpec): void {
  const { ry, w, h } = s;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const slab = (sw: number, sh: number, sd: number, dx: number, dy: number, dz: number, c: ColorValue, glow = 0) =>
    b.add(new THREE.BoxGeometry(sw, sh, sd), c, s.x + dx * cos + dz * sin, s.y + dy, s.z - dx * sin + dz * cos, {
      ry,
      glow,
    });
  const frame = s.frame ?? COLOR.ironDark;
  const rows = h > 2.4 ? 3 : 2;
  const bar = Math.min(0.09, w * 0.07);
  if (s.lit) {
    const glow = s.glow ?? 0.55;
    const upper = h / rows;
    slab(w, h - upper, 0.08, 0, -upper / 2, 0.02, COLOR.warmLight, glow);
    slab(w, upper, 0.08, 0, (h - upper) / 2, 0.02, COLOR.warmLight, glow * SHADE);
  } else slab(w, h, 0.08, 0, 0, 0.02, GLASS);
  slab(bar, h, 0.06, 0, 0, 0.08, frame);
  for (let i = 1; i < rows; i++) slab(w, bar, 0.06, 0, h / 2 - (i * h) / rows, 0.08, frame);
  slab(w + 0.24, 0.1, 0.2, 0, -h / 2 - 0.05, 0.08, frame);
}

// a wooden door in its frame, on the face of a wall that looks the way of `ry`
export function addDoor(b: Build, x: number, y: number, z: number, ry: number): void {
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const slab = (w: number, h: number, d: number, dx: number, dy: number, dz: number, c: ColorValue) =>
    b.add(new THREE.BoxGeometry(w, h, d), c, x + dx * cos + dz * sin, y + dy, z - dx * sin + dz * cos, { ry });
  slab(1.05, 2.25, 0.08, 0, 1.12, 0.02, DOOR);
  for (const side of [-1, 1]) slab(0.13, 2.3, 0.2, side * 0.58, 1.15, 0.05, COLOR.stoneDark);
  slab(1.4, 0.16, 0.24, 0, 2.36, 0.06, COLOR.stoneDark);
  for (const [dy, h] of [
    [0.58, 0.72],
    [1.55, 0.9],
  ])
    slab(0.74, h, 0.03, 0, dy, 0.07, DOOR_PANEL);
  slab(1.5, 0.14, 0.5, 0, 0.05, 0.2, COLOR.stoneDark);
}

export interface HouseSpec {
  x: number;
  y: number;
  z: number;
  w: number; // along the street
  d: number;
  h: number; // up to the eaves
  ry: number;
  wall: ColorValue;
  roof: ColorValue;
  seed: number; // which windows are lit, and whether there is a chimney
  faces: 'none' | 'front' | 'all'; // where it has windows: far ones need few
}
const STOREY = 2.7;
export function addHouse(b: Build, s: HouseSpec): void {
  const { w, d, h, ry } = s;
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  const at = (dx: number, dz: number): [number, number] => [s.x + dx * cos + dz * sin, s.z - dx * sin + dz * cos];
  const gable = w * 0.46;
  b.add(new THREE.BoxGeometry(w, h, d), s.wall, s.x, s.y + h / 2, s.z, { ry });
  // the gable is the wall's, and the roof lies over it on both sides
  b.box(w, gable, d, s.wall, s.x, s.y + h + gable / 2, s.z, { ry, taper: [0.02, 1], c: 0.001 });
  const pitch = Math.atan2(gable, w / 2);
  const slope = Math.hypot(gable, w / 2) + 0.35;
  for (const side of [-1, 1]) {
    const [rx, rz] = at(side * (w / 4 + 0.12), 0);
    const roof = new THREE.BoxGeometry(slope, 0.16, d + 0.5).rotateZ(-side * pitch);
    b.add(roof, s.roof, rx, s.y + h + gable / 2 + 0.02, rz, { ry });
  }
  if (s.seed % 3) {
    const [cx, cz] = at(w * 0.24, -d * 0.2);
    b.add(new THREE.BoxGeometry(0.6, gable + 0.9, 0.6), s.wall, cx, s.y + h + gable / 2 + 0.45, cz, { ry });
  }
  if (s.faces === 'none') return;
  const frame = COLOR.ironDark;
  const storeys = Math.max(1, Math.floor(h / STOREY));
  const face = (length: number, out: number, turn: number, door: boolean, n: number): void => {
    const bays = Math.max(1, Math.floor(length / 2.1));
    for (let i = 0; i < bays; i++) {
      const along = ((i + 0.5) / bays - 0.5) * length;
      const [px, pz] = at(turn ? turn * out : along, turn ? -turn * along : out);
      const facing = ry + (turn * Math.PI) / 2;
      for (let k = 0; k < storeys; k++) {
        if (door && !k && i === s.seed % bays) {
          addDoor(b, px, s.y, pz, facing);
          continue;
        }
        const lit = (s.seed * 7 + i * 5 + k * 3 + n) % 11 === 0;
        addPane(b, { x: px, y: s.y + 1.65 + k * STOREY, z: pz, w: 0.85, h: 1.25, ry: facing, lit, frame });
      }
    }
  };
  face(w, d / 2, 0, true, 0);
  if (s.faces === 'front') return;
  face(d, w / 2, 1, false, 4);
  face(d, w / 2, -1, false, 8);
}
