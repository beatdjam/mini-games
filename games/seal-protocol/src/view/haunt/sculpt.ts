// Clay for the haunts: shapes given as signed distances, melted together, and turned into a skinned mesh (naive surface
// nets). Every vertex takes its colour, its surface and its bones from the shapes nearest to it.
import * as THREE from 'three';

export type V3 = [number, number, number];
export type Distance = (x: number, y: number, z: number) => number;
export interface Shape {
  f: Distance;
  c: V3; // a ball that holds all of it, so that far shapes are not asked
  r: number;
}
export interface Paint {
  color: V3; // linear, 0..1
  rough: number;
  weave: number; // the kind of small relief: 0 skin, 1 cloth, 2 combed hair
  thin: number; // how much light comes through from behind
  glow: number; // how far the inner light of the haunt shows here
}
export type Skin = number | ((x: number, y: number, z: number, add: (bone: number, weight: number) => void) => void);
interface Op extends Shape {
  k: number;
  carve: boolean;
  paint: Paint | null; // a carving without paint keeps the colour of what it cuts
  skin: Skin | null;
}
export interface Bounds {
  min: V3;
  max: V3;
  cell: number;
}

const length3 = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);
export const paint = (color: V3, rough = 0.8, weave = 0, thin = 0, glow = 0): Paint => ({
  color,
  rough,
  weave,
  thin,
  glow,
});
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// An egg with three radii. The distance is close near its skin, which is all the net needs.
export function egg(c: V3, r: V3): Shape {
  return {
    f: (x, y, z) => {
      const px = (x - c[0]) / r[0];
      const py = (y - c[1]) / r[1];
      const pz = (z - c[2]) / r[2];
      const k0 = length3(px, py, pz);
      const k1 = length3(px / r[0], py / r[1], pz / r[2]);
      return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
    },
    c,
    r: Math.max(r[0], r[1], r[2]),
  };
}
// A round stick from a to b that narrows from ra to rb.
export function limb(a: V3, b: V3, ra: number, rb = ra): Shape {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const l2 = dx * dx + dy * dy + dz * dz || 1e-9;
  return {
    f: (x, y, z) => {
      const px = x - a[0];
      const py = y - a[1];
      const pz = z - a[2];
      const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / l2));
      return length3(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t);
    },
    c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    r: Math.sqrt(l2) / 2 + Math.max(ra, rb),
  };
}
export function box(c: V3, half: V3, round: number): Shape {
  return {
    f: (x, y, z) => {
      const qx = Math.abs(x - c[0]) - half[0] + round;
      const qy = Math.abs(y - c[1]) - half[1] + round;
      const qz = Math.abs(z - c[2]) - half[2] + round;
      const out = length3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
      return out + Math.min(Math.max(qx, qy, qz), 0) - round;
    },
    c,
    r: length3(half[0], half[1], half[2]),
  };
}
// A ring lying in the xy plane, stretched along y.
export function ring(c: V3, radius: number, thick: number, tall = 1): Shape {
  return {
    f: (x, y, z) => {
      const px = x - c[0];
      const py = (y - c[1]) / tall;
      return length3(Math.sqrt(px * px + py * py) - radius, z - c[2], 0) - thick;
    },
    c,
    r: (radius + thick) * Math.max(1, tall),
  };
}
const spin = new THREE.Matrix4();
// The same shape turned about its middle.
export function turned(s: Shape, rx: number, ry: number, rz: number): Shape {
  const m = spin.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).elements.slice();
  const [cx, cy, cz] = s.c;
  return {
    f: (x, y, z) => {
      const px = x - cx;
      const py = y - cy;
      const pz = z - cz;
      return s.f(
        cx + m[0] * px + m[1] * py + m[2] * pz,
        cy + m[4] * px + m[5] * py + m[6] * pz,
        cz + m[8] * px + m[9] * py + m[10] * pz,
      );
    },
    c: s.c,
    r: s.r,
  };
}
// Pushes the skin of a shape in and out.
export function carved(s: Shape, amount: Distance, most: number): Shape {
  return { f: (x, y, z) => s.f(x, y, z) + amount(x, y, z), c: s.c, r: s.r + most };
}

const hash = (x: number, y: number, z: number): number => {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
};
export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const u = x - ix;
  const v = y - iy;
  const w = z - iz;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  const c = w * w * (3 - 2 * w);
  const side = (j: number, k: number): number => mix(hash(ix, iy + j, iz + k), hash(ix + 1, iy + j, iz + k), a);
  return mix(mix(side(0, 0), side(1, 0), b), mix(side(0, 1), side(1, 1), b), c);
}

export class Sculpt {
  private ops: Op[] = [];

  add(shape: Shape, look: Paint, skin: Skin, k = 0.03): this {
    this.ops.push({ ...shape, k, carve: false, paint: look, skin });
    return this;
  }
  carve(shape: Shape, k = 0.015, look: Paint | null = null): this {
    this.ops.push({ ...shape, k, carve: true, paint: look, skin: null });
    return this;
  }

  field(x: number, y: number, z: number): number {
    let d = 10;
    for (const op of this.ops) {
      const near = length3(x - op.c[0], y - op.c[1], z - op.c[2]) - op.r;
      if (op.carve) {
        if (-near < d - op.k) continue;
        const e = -op.f(x, y, z);
        const h = Math.max(op.k - Math.abs(d - e), 0) / op.k;
        d = Math.max(d, e) + h * h * op.k * 0.25;
      } else {
        // far shapes still tell a rough distance, so that whole blocks can be skipped
        if (near > d + op.k) continue;
        const e = near > 0.25 ? near : op.f(x, y, z);
        const h = Math.max(op.k - Math.abs(d - e), 0) / op.k;
        d = Math.min(d, e) - h * h * op.k * 0.25;
      }
    }
    return d;
  }

  // The distances of the shapes at one point are asked for three times over, so they are kept.
  private readonly kept: number[] = [];
  private least(x: number, y: number, z: number): number {
    let least = 10;
    this.ops.forEach((op, i) => {
      const near = length3(x - op.c[0], y - op.c[1], z - op.c[2]) - op.r;
      // too far off to give the point its colour or its bones
      const d = near > 0.15 ? near : op.f(x, y, z);
      this.kept[i] = d;
      if (!op.carve) least = Math.min(least, d);
    });
    return least;
  }

  // colour and surface at a point of the skin
  look(x: number, y: number, z: number, out: Paint): void {
    const least = this.least(x, y, z);
    let sum = 0;
    out.color = [0, 0, 0];
    out.rough = 0;
    out.weave = 0;
    out.thin = 0;
    out.glow = 0;
    const blend = (p: Paint, w: number): void => {
      sum += w;
      for (let i = 0; i < 3; i++) out.color[i] += p.color[i] * w;
      out.rough += p.rough * w;
      out.weave += p.weave * w;
      out.thin += p.thin * w;
      out.glow += p.glow * w;
    };
    for (let i = 0; i < this.ops.length; i++) {
      const op = this.ops[i];
      if (!op.paint) continue;
      const e = this.kept[i];
      if (op.carve) {
        const w = Math.exp(-Math.max(e - 0.002, 0) / 0.0025) * 40;
        if (w > 0.05) blend(op.paint, w);
      } else {
        const w = Math.exp(-(e - least) / 0.004);
        if (w > 0.001) blend(op.paint, w);
      }
    }
    for (let i = 0; i < 3; i++) out.color[i] /= sum;
    out.rough /= sum;
    out.weave /= sum;
    out.thin /= sum;
    out.glow /= sum;
  }

  bones(x: number, y: number, z: number, soft: number): Map<number, number> {
    const found = new Map<number, number>();
    const least = this.least(x, y, z);
    for (let i = 0; i < this.ops.length; i++) {
      const op = this.ops[i];
      if (op.carve || op.skin === null) continue;
      const w = Math.exp(-(this.kept[i] - least) / soft);
      if (w < 0.01) continue;
      const add = (bone: number, weight: number): void => {
        if (weight > 0) found.set(bone, (found.get(bone) ?? 0) + weight * w);
      };
      if (typeof op.skin === 'number') add(op.skin, 1);
      else op.skin(x, y, z, add);
    }
    return found;
  }
}

// What a haunt is drawn from: plain arrays, so that several sculpts (a coarse body, a fine head) join into one mesh.
export class Clay {
  position: number[] = [];
  normal: number[] = [];
  color: number[] = [];
  look: number[] = []; // rough, weave, thin, glow
  boneAt: number[] = [];
  boneBy: number[] = [];
  index: number[] = [];

  vertex(p: V3, n: V3, look: Paint, shade: number, bones: Iterable<[number, number]>): number {
    this.position.push(...p);
    this.normal.push(...n);
    this.color.push(look.color[0] * shade, look.color[1] * shade, look.color[2] * shade);
    this.look.push(look.rough, look.weave, look.thin, look.glow);
    const best = [...bones].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = best.reduce((s, b) => s + b[1], 0) || 1;
    for (let i = 0; i < 4; i++) {
      this.boneAt.push(best[i]?.[0] ?? 0);
      this.boneBy.push((best[i]?.[1] ?? 0) / sum);
    }
    return this.position.length / 3 - 1;
  }

  press(sculpt: Sculpt, bounds: Bounds, soft = 0.03): this {
    net(this, sculpt, bounds, soft);
    return this;
  }

  // a sheet of cloth or paper given by its points; u and v run 0..1
  sheet(
    nu: number,
    nv: number,
    at: (u: number, v: number) => V3,
    look: Paint | ((u: number, v: number) => Paint),
    skin: (u: number, v: number) => [number, number][],
  ): this {
    const first = this.position.length / 3;
    const e = 0.002;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const p = at(u, v);
        const a = at(u + e, v);
        const b = at(u, v + e);
        const du = new THREE.Vector3(a[0] - p[0], a[1] - p[1], a[2] - p[2]);
        const dv = new THREE.Vector3(b[0] - p[0], b[1] - p[1], b[2] - p[2]);
        const n = du.cross(dv).normalize();
        this.vertex(p, [n.x, n.y, n.z], typeof look === 'function' ? look(u, v) : look, 1, skin(u, v));
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = first + j * (nu + 1) + i;
        this.index.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
      }
    }
    return this;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('aLook', new THREE.Float32BufferAttribute(this.look, 4));
    g.setAttribute('aBone', new THREE.Float32BufferAttribute(this.boneAt, 4));
    g.setAttribute('aBy', new THREE.Float32BufferAttribute(this.boneBy, 4));
    g.setIndex(this.index);
    return g;
  }
}

const BLOCK = 4;
const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1, (i >> 1) & 1, i >> 2]);
const EDGES: [number, number][] = [];
for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) EDGES.push([i, i | bit]);

function net(clay: Clay, sculpt: Sculpt, bounds: Bounds, soft: number): void {
  const { min, max, cell } = bounds;
  const blocks = [0, 1, 2].map(i => Math.ceil((max[i] - min[i]) / cell / BLOCK));
  const [nx, ny, nz] = blocks.map(b => b * BLOCK + 1);
  const at = (i: number, j: number, k: number): number => (k * ny + j) * nx + i;
  const values = new Float32Array(nx * ny * nz).fill(1);
  const known = new Uint8Array(nx * ny * nz);
  const active: V3[] = [];
  const reach = (BLOCK / 2) * cell * Math.sqrt(3) * 1.9;
  for (let bk = 0; bk < blocks[2]; bk++) {
    for (let bj = 0; bj < blocks[1]; bj++) {
      for (let bi = 0; bi < blocks[0]; bi++) {
        const half = BLOCK / 2;
        const d = sculpt.field(
          min[0] + (bi * BLOCK + half) * cell,
          min[1] + (bj * BLOCK + half) * cell,
          min[2] + (bk * BLOCK + half) * cell,
        );
        if (Math.abs(d) > reach) continue;
        active.push([bi * BLOCK, bj * BLOCK, bk * BLOCK]);
        for (let k = bk * BLOCK; k <= bk * BLOCK + BLOCK; k++) {
          for (let j = bj * BLOCK; j <= bj * BLOCK + BLOCK; j++) {
            for (let i = bi * BLOCK; i <= bi * BLOCK + BLOCK; i++) {
              const n = at(i, j, k);
              if (known[n]) continue;
              known[n] = 1;
              values[n] = sculpt.field(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
            }
          }
        }
      }
    }
  }
  const made = new Int32Array(nx * ny * nz).fill(-1);
  const look = paint([0, 0, 0]);
  const e = cell * 0.5;
  const place = (i: number, j: number, k: number): void => {
    let mask = 0;
    const v = CORNERS.map(([a, b, c], n) => {
      const value = values[at(i + a, j + b, k + c)];
      if (value < 0) mask |= 1 << n;
      return value;
    });
    if (mask === 0 || mask === 255) return;
    let x = 0;
    let y = 0;
    let z = 0;
    let n = 0;
    for (const [a, b] of EDGES) {
      if (v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]);
      x += mix(CORNERS[a][0], CORNERS[b][0], t);
      y += mix(CORNERS[a][1], CORNERS[b][1], t);
      z += mix(CORNERS[a][2], CORNERS[b][2], t);
      n++;
    }
    const p: V3 = [min[0] + (i + x / n) * cell, min[1] + (j + y / n) * cell, min[2] + (k + z / n) * cell];
    let gx = sculpt.field(p[0] + e, p[1], p[2]) - sculpt.field(p[0] - e, p[1], p[2]);
    let gy = sculpt.field(p[0], p[1] + e, p[2]) - sculpt.field(p[0], p[1] - e, p[2]);
    let gz = sculpt.field(p[0], p[1], p[2] + e) - sculpt.field(p[0], p[1], p[2] - e);
    const l = length3(gx, gy, gz) || 1;
    gx /= l;
    gy /= l;
    gz /= l;
    // hollows are darker: the clay in front of the point is closer than the open air would be
    let shade = 0;
    for (const [far, weight] of [
      [0.02, 0.9],
      [0.06, 0.7],
      [0.15, 0.45],
    ])
      shade += (Math.max(0, far - sculpt.field(p[0] + gx * far, p[1] + gy * far, p[2] + gz * far)) / far) * weight;
    sculpt.look(p[0], p[1], p[2], look);
    const bones = sculpt.bones(p[0], p[1], p[2], soft);
    made[at(i, j, k)] = clay.vertex(p, [gx, gy, gz], look, Math.max(0.12, 1 - shade * 0.62), bones);
  };
  const cells = (each: (i: number, j: number, k: number) => void): void => {
    for (const [i0, j0, k0] of active)
      for (let k = k0; k < k0 + BLOCK; k++)
        for (let j = j0; j < j0 + BLOCK; j++) for (let i = i0; i < i0 + BLOCK; i++) each(i, j, k);
  };
  cells(place);
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (!flip) clay.index.push(a, c, b, a, d, c);
    else clay.index.push(a, b, c, a, c, d);
  };
  cells((i, j, k) => {
    const v = values[at(i, j, k)] < 0;
    const own = made[at(i, j, k)];
    if (j > 0 && k > 0 && v !== values[at(i + 1, j, k)] < 0)
      quad(own, made[at(i, j - 1, k)], made[at(i, j - 1, k - 1)], made[at(i, j, k - 1)], v);
    if (i > 0 && k > 0 && v !== values[at(i, j + 1, k)] < 0)
      quad(own, made[at(i, j, k - 1)], made[at(i - 1, j, k - 1)], made[at(i - 1, j, k)], v);
    if (i > 0 && j > 0 && v !== values[at(i, j, k + 1)] < 0)
      quad(own, made[at(i - 1, j, k)], made[at(i - 1, j - 1, k)], made[at(i, j - 1, k)], v);
  });
}
