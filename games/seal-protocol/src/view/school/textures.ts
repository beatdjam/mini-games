// The surfaces of an old school, drawn by code: each a colour map (multiplied by the vertex colours) and a normal map
// from its heights. Every one repeats without a seam.
import * as THREE from 'three';

export type SkinId = 'wood' | 'plaster' | 'board' | 'concrete' | 'tile' | 'vinyl' | 'ground' | 'grunge';
export interface Skin {
  map: THREE.Texture;
  normal: THREE.Texture | null;
  metres: number; // across one repeat
}

const hash = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// (almost always inside already)
const wrap = (i: number, n: number): number => (i >= 0 && i < n ? i : ((i % n) + n) % n);
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// noise over u, v in 0..1 with nx by ny cells, the same at both edges
function noise(u: number, v: number, nx: number, ny: number, seed: number): number {
  const x = u * nx;
  const y = v * ny;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const [i0, i1] = [wrap(i, nx), wrap(i + 1, nx)];
  const [j0, j1] = [wrap(j, ny), wrap(j + 1, ny)];
  const a = hash(i0, j0, seed);
  const c = hash(i0, j1, seed);
  const top = a + (hash(i1, j0, seed) - a) * sx;
  return top + (c + (hash(i1, j1, seed) - c) * sx - top) * sy;
}
function clouds(u: number, v: number, n: number, seed: number, octaves = 4): number {
  let sum = 0;
  let weight = 0.5;
  let all = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(u, v, n << o, n << o, seed + o) * weight;
    all += weight;
    weight *= 0.52;
  }
  return sum / all;
}
// how near the closest of n by n scattered points is, 0..1, and which one
function cells(u: number, v: number, n: number, seed: number): [number, number, number] {
  const x = u * n;
  const y = v * n;
  const [i0, j0] = [Math.floor(x), Math.floor(y)];
  let first = 9;
  let second = 9;
  let id = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++)
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const wi = wrap(i, n);
      const wj = wrap(j, n);
      const dx = i + hash(wi, wj, seed) - x;
      const dy = j + hash(wi, wj, seed + 1) - y;
      const d = dx * dx + dy * dy;
      if (d < first) {
        second = first;
        first = d;
        id = hash(wi, wj, seed + 2);
      } else if (d < second) second = d;
    }
  return [Math.sqrt(first), Math.sqrt(second), id];
}

interface Pixel {
  r: number; // the colour in 0..1, as the eye sees it
  g: number;
  b: number;
  h: number; // height, for the normals
}
type Draw = (u: number, v: number, out: Pixel) => void;
const grey = (out: Pixel, k: number, h: number, warm = 0): void => {
  out.r = k * (1 + warm);
  out.g = k;
  out.b = k * (1 - warm);
  out.h = h;
};

// Strips of a school floor: 8 across, joints apart in each strip, grain along u.
const STRIPS = 16;
const wood: Draw = (u, v, out) => {
  const row = Math.floor(v * STRIPS);
  const shift = hash(row, 3, 11);
  const along = wrap((u + shift) * 2, 2);
  const plank = Math.floor(along);
  const tone = hash(row, plank, 12);
  const across = v * STRIPS - row;
  const end = Math.min(along - plank, 1 - (along - plank)) / 2;
  const gap = Math.min(smooth(0, 0.035, Math.min(across, 1 - across)), smooth(0, 0.0016, end));
  const wave = noise(u, v, 6, 48, 20 + plank) * 2.4;
  const grain = Math.abs(((v * STRIPS * 7 + wave + tone * 9) % 1) - 0.5) * 2;
  const fine = noise(u, v, 24, 512, 31);
  const wear = clouds(u, v, 3, 40);
  const scratch = smooth(0.83, 0.9, noise(u, v, 8, 300, 50)) * smooth(0.5, 0.7, noise(u, v, 5, 5, 51));
  const k = (0.62 + tone * 0.2 + grain * 0.08 + fine * 0.12 - 0.1 * wear + scratch * 0.12) * (0.3 + 0.7 * gap);
  out.r = k * 1.02;
  out.g = k * (0.965 - tone * 0.03);
  out.b = k * (0.9 - tone * 0.07);
  out.h = gap * 0.8 + fine * 0.1 + grain * 0.05 + tone * 0.12;
};
// Painted plaster: trowel waves, drips and yellowed clouds, hair cracks, flakes where the paint has come off.
const plaster: Draw = (u, v, out) => {
  const cloud = clouds(u, v, 3, 60, 5);
  const drip = smooth(0.62, 0.9, noise(u, v, 40, 3, 70)) * smooth(0.45, 0.75, noise(u, v, 7, 2, 71));
  const [a, b] = cells(u + clouds(u, v, 6, 80) * 0.05, v + clouds(u, v, 6, 81) * 0.05, 4, 82);
  const crack = (1 - smooth(0, 0.011, b - a)) * smooth(0.62, 0.74, noise(u, v, 4, 4, 83));
  const flakes = smooth(0.745, 0.765, clouds(u, v, 5, 90, 5));
  const fine = noise(u, v, 256, 256, 95);
  const k = 0.93 - 0.17 * smooth(0.42, 0.75, cloud) - 0.13 * drip - 0.2 * crack - 0.12 * flakes + fine * 0.035;
  grey(out, k, clouds(u, v, 16, 97) * 0.35 + fine * 0.12 - crack * 0.45 - flakes * 0.4, 0.018 + drip * 0.03);
};
// Ceiling boards, 0.9 m apart, with the small worm holes of every classroom, and brown rings where the rain came in.
const board: Draw = (u, v, out) => {
  const [x, y] = [u * 2, v * 2];
  const edge = Math.min(x % 1, 1 - (x % 1), ((y * 2) % 1) / 2, (1 - ((y * 2) % 1)) / 2);
  const joint = smooth(0.001, 0.006, edge);
  const [d, , id] = cells(u, v, 110, 100);
  const hole = (1 - smooth(0.13 + id * 0.16, 0.2 + id * 0.2, d)) * (id > 0.45 ? 1 : 0);
  const ring = clouds(u, v, 2, 110, 4);
  const stain = smooth(0.66, 0.74, ring) * 0.55;
  const k = (0.9 - hole * 0.27 - stain * 0.2 + noise(u, v, 200, 200, 113) * 0.03) * (0.45 + 0.55 * joint);
  grey(out, k, joint - hole * 0.7, 0.01 + stain * 0.16);
};
const concrete: Draw = (u, v, out) => {
  const cloud = clouds(u, v, 4, 120, 5);
  const [d, , id] = cells(u, v, 60, 125);
  const pit = (1 - smooth(0.06, 0.16, d)) * (id > 0.6 ? 1 : 0);
  const [a, b] = cells(u + clouds(u, v, 5, 126) * 0.08, v + clouds(u, v, 5, 127) * 0.08, 3, 128);
  const crack = 0.6 * (1 - smooth(0, 0.01, b - a)) * smooth(0.45, 0.6, noise(u, v, 3, 3, 129));
  const fine = noise(u, v, 300, 300, 130);
  const k = 0.66 + cloud * 0.3 - pit * 0.2 - crack * 0.4 + fine * 0.08;
  grey(out, k, cloud * 0.4 + fine * 0.2 - pit * 0.8 - crack, 0.012);
};
// Small square tiles, 10 cm.
const tile: Draw = (u, v, out) => {
  const n = 10;
  const [x, y] = [u * n, v * n];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const edge = Math.min(x - i, i + 1 - x, y - j, j + 1 - y);
  const flat = smooth(0.02, 0.06, edge);
  const tone = hash(i, j, 140);
  const dirt = clouds(u, v, 4, 141);
  const lost = hash(i, j, 142) > 0.97 ? 0.5 : 1;
  grey(out, (0.42 + flat * 0.45 + tone * 0.06 - dirt * 0.14) * lost, flat * lost + tone * 0.1, 0.005);
};
// Vinyl tiles, 30 cm, flecked; a few have come up and show the glue.
const vinyl: Draw = (u, v, out) => {
  const n = 8;
  const [x, y] = [u * n, v * n];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const edge = Math.min(x - i, i + 1 - x, y - j, j + 1 - y);
  const joint = smooth(0.004, 0.016, edge);
  const lost = hash(i, j, 191) > 0.965 ? 1 : 0;
  const fleck = noise(u, v, (i + j) % 2 ? 160 : 40, (i + j) % 2 ? 40 : 160, 192);
  const wear = clouds(u, v, 3, 193);
  const k = (0.74 + hash(i, j, 190) * 0.08 + fleck * 0.14 - wear * 0.12) * (0.55 + 0.45 * joint) * (1 - lost * 0.45);
  grey(out, k, joint * 0.6 - lost * 0.7 + fleck * 0.05, 0.01 + lost * 0.05);
};
// Trodden earth with weeds coming through.
const ground: Draw = (u, v, out) => {
  const cloud = clouds(u, v, 3, 150, 5);
  const fine = noise(u, v, 256, 256, 155);
  const [d, , id] = cells(u, v, 40, 156);
  const stone = (1 - smooth(0.12, 0.24, d)) * (id > 0.72 ? 1 : 0);
  const blades = noise(u, v, 220, 90, 160) * noise(u, v, 90, 220, 161);
  const grass = smooth(0.46, 0.7, clouds(u, v, 3, 165, 5));
  const k = 0.5 + cloud * 0.3 + fine * 0.14 + stone * 0.22;
  out.r = k * 0.96 * (1 - grass * 0.5) + blades * grass * 0.22;
  out.g = k * 0.92 * (1 - grass * 0.42) + blades * grass * 0.28;
  out.b = k * 0.82 * (1 - grass * 0.5) + blades * grass * 0.14;
  out.h = cloud * 0.5 + fine * 0.3 + stone * 0.5 + blades * grass * 1.6;
};
// For everything painted by vertex colours. r: large stains, g: long grain, b: chips and scratches
const grunge: Draw = (u, v, out) => {
  out.r = clouds(u, v, 5, 170, 5);
  out.g = noise(u, v, 160, 6, 175) * 0.6 + noise(u, v, 60, 3, 176) * 0.4;
  out.b = Math.max(
    smooth(0.76, 0.8, clouds(u, v, 14, 180, 4)),
    smooth(0.86, 0.92, noise(u, v, 7, 200, 185)) * smooth(0.55, 0.7, noise(u, v, 6, 6, 186)),
  );
  out.h = 0;
};

const RECIPES: Record<SkinId, { draw: Draw; metres: number; bump: number; size: number }> = {
  wood: { draw: wood, metres: 1.6, bump: 1.5, size: 1 },
  plaster: { draw: plaster, metres: 3.2, bump: 1.2, size: 1 },
  board: { draw: board, metres: 1.82, bump: 1, size: 1 },
  concrete: { draw: concrete, metres: 2.4, bump: 0.8, size: 0.5 },
  tile: { draw: tile, metres: 1, bump: 1.6, size: 0.5 },
  vinyl: { draw: vinyl, metres: 2.4, bump: 1, size: 1 },
  ground: { draw: ground, metres: 3.4, bump: 1.6, size: 0.5 },
  grunge: { draw: grunge, metres: 1.3, bump: 0, size: 0.5 },
};

function paint({ draw, metres, bump, size: part }: (typeof RECIPES)[SkinId], full: number, sharp: number): Skin {
  const size = full * part;
  const colors = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);
  const pixel: Pixel = { r: 0, g: 0, b: 0, h: 0 };
  for (let j = 0, i = 0; j < size; j++)
    for (let k = 0; k < size; k++, i++) {
      draw((k + 0.5) / size, (j + 0.5) / size, pixel);
      colors[i * 4] = Math.min(255, Math.max(0, pixel.r * 255));
      colors[i * 4 + 1] = Math.min(255, Math.max(0, pixel.g * 255));
      colors[i * 4 + 2] = Math.min(255, Math.max(0, pixel.b * 255));
      colors[i * 4 + 3] = 255;
      heights[i] = pixel.h;
    }
  const texture = (data: Uint8Array<ArrayBuffer>, color: boolean): THREE.Texture => {
    const made = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    made.wrapS = THREE.RepeatWrapping;
    made.wrapT = THREE.RepeatWrapping;
    made.magFilter = THREE.LinearFilter;
    made.minFilter = THREE.LinearMipmapLinearFilter;
    made.generateMipmaps = true;
    made.anisotropy = sharp;
    if (color) made.encoding = THREE.sRGBEncoding;
    made.needsUpdate = true;
    return made;
  };
  if (!bump) return { map: texture(colors, false), normal: null, metres };
  const normals = new Uint8Array(size * size * 4);
  const steep = (bump * size) / 512;
  for (let j = 0; j < size; j++)
    for (let k = 0; k < size; k++) {
      const at = (a: number, b: number): number => heights[wrap(b, size) * size + wrap(a, size)];
      const x = (at(k - 1, j) - at(k + 1, j)) * steep;
      const y = (at(k, j - 1) - at(k, j + 1)) * steep;
      const l = 1 / Math.hypot(x, y, 1);
      normals.set(
        [(x * l * 0.5 + 0.5) * 255, (y * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255, 255],
        (j * size + k) * 4,
      );
    }
  return { map: texture(colors, true), normal: texture(normals, false), metres };
}

export function createSkins(size: number, sharp: number): Record<SkinId, Skin> {
  const make = (id: SkinId): Skin => paint(RECIPES[id], size, sharp);
  return {
    wood: make('wood'),
    plaster: make('plaster'),
    board: make('board'),
    concrete: make('concrete'),
    tile: make('tile'),
    vinyl: make('vinyl'),
    ground: make('ground'),
    grunge: make('grunge'),
  };
}
