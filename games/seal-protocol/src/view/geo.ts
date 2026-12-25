// A builder of shapes: boxes, tubes, balls and cloth with colours and a finish at every corner, all merged into one
// geometry. It keeps a place and a turn, so that a thing is written around its own middle, standing on y = 0 and looking
// to -z, and put down anywhere.
import * as THREE from 'three';

export type Vec3 = [number, number, number];
export interface ShapeOptions {
  c?: number; // how much the edges are cut (m)
  rx?: number;
  ry?: number;
  rz?: number;
  seg?: number; // sides of a round thing
  taper?: number; // the size at the top against the bottom
}
// How it takes the light: rough 0 polished .. 1 dull, metal 0..1, grain 0..1 (wood)
export interface Finish {
  rough: number;
  metal: number;
  grain: number;
}
const DULL: Finish = { rough: 0.72, metal: 0, grain: 0 };

const euler = new THREE.Euler();
const local = new THREE.Matrix4();
const full = new THREE.Matrix4();
const turned = new THREE.Matrix3();
const point = new THREE.Vector3();
const normal = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// turns what stands up so that it points along `way`
export const standing = (way: THREE.Vector3): THREE.Matrix4 =>
  new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way));

export class Build {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly color: number[] = [];
  readonly surf: number[] = [];
  readonly rooms: number[] = []; // the room each corner is in, for the light baked into the school
  room = 0;
  readonly uv: number[] = []; // m along the face, for the stains and the grain
  private place = new THREE.Matrix4();
  private readonly places: THREE.Matrix4[] = [];
  private tint = new THREE.Color(1, 1, 1);
  private finish = DULL;
  private seed = 0;

  // ---- where
  push(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0): this {
    this.places.push(this.place.clone());
    local.makeRotationFromEuler(euler.set(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z);
    this.place.multiply(local);
    return this;
  }
  pop(): this {
    this.place = this.places.pop() ?? this.place;
    return this;
  }
  // what is drawn inside `fn` stands there
  at(x: number, y: number, z: number, yaw: number, fn: () => void): this {
    this.push(x, y, z, yaw);
    fn();
    return this.pop();
  }
  // ---- how it looks: a colour as the eye sees it, brighter or darker by `k`
  paint(color: number, finish: Partial<Finish> = DULL, k = 1): this {
    this.tint = new THREE.Color(color).convertSRGBToLinear().multiplyScalar(k);
    this.finish = { ...DULL, ...finish };
    return this;
  }
  private corner(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number): void {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.color.push(this.tint.r, this.tint.g, this.tint.b);
    this.surf.push(this.finish.rough, this.finish.metal, this.finish.grain);
    this.uv.push(u, v);
    this.rooms.push(this.room);
  }
  private aim(x: number, y: number, z: number, o: ShapeOptions): void {
    local.makeRotationFromEuler(euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')).setPosition(x, y, z);
    full.multiplyMatrices(this.place, local);
    turned.getNormalMatrix(full);
    this.seed = (this.seed + 0.618) % 1;
  }
  // triangles of a flat face, corners in order around it, either way; `n` looks out of it
  private face(corners: Vec3[], n: Vec3, along: 0 | 1 | 2): void {
    const [a, b, c] = corners;
    const [e, f] = [
      [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    ];
    const out =
      (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    const list = out >= 0 ? corners : [...corners].reverse();
    normal
      .set(...n)
      .applyMatrix3(turned)
      .normalize();
    const across = [0, 1, 2].filter(i => i !== along).sort((i, k) => Math.abs(n[i]) - Math.abs(n[k]))[0];
    const put = (at: Vec3): void => {
      point.set(...at).applyMatrix4(full);
      this.corner(point, normal, at[along] + this.seed, at[across] + this.seed * 7);
    };
    for (let i = 2; i < list.length; i++) {
      put(list[0]);
      put(list[i - 1]);
      put(list[i]);
    }
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, o: ShapeOptions = {}): this {
    this.aim(x, y, z, o);
    const [a, b, e] = [w / 2, h / 2, d / 2];
    const c = Math.min(o.c ?? 0, a * 0.9, b * 0.9, e * 0.9);
    const [ai, bi, ei] = [a - c, b - c, e - c];
    const top = o.taper ?? 1;
    const along = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
    const v = (x1: number, y1: number, z1: number): Vec3 => {
      const k = y1 > 0 ? top : 1;
      return [x1 * k, y1, z1 * k];
    };
    for (const s of [1, -1]) {
      this.face([v(s * a, -bi, ei), v(s * a, -bi, -ei), v(s * a, bi, -ei), v(s * a, bi, ei)], [s, 0, 0], along);
      this.face([v(-ai, s * b, ei), v(ai, s * b, ei), v(ai, s * b, -ei), v(-ai, s * b, -ei)], [0, s, 0], along);
      this.face([v(-ai, -bi, s * e), v(ai, -bi, s * e), v(ai, bi, s * e), v(-ai, bi, s * e)], [0, 0, s], along);
      if (!c) continue;
      for (const t of [1, -1]) {
        this.face(
          [v(s * a, t * bi, ei), v(s * a, t * bi, -ei), v(s * ai, t * b, -ei), v(s * ai, t * b, ei)],
          [s, t, 0],
          along,
        );
        this.face(
          [v(ai, s * b, t * ei), v(-ai, s * b, t * ei), v(-ai, s * bi, t * e), v(ai, s * bi, t * e)],
          [0, s, t],
          along,
        );
        this.face(
          [v(s * a, -bi, t * ei), v(s * ai, -bi, t * e), v(s * ai, bi, t * e), v(s * a, bi, t * ei)],
          [s, 0, t],
          along,
        );
        for (const r of [1, -1])
          this.face([v(s * a, t * bi, r * ei), v(s * ai, t * b, r * ei), v(s * ai, t * bi, r * e)], [s, t, r], along);
      }
    }
    return this;
  }
  // any geometry of three, with its own normals
  add(shape: THREE.BufferGeometry, x: number, y: number, z: number, o: ShapeOptions = {}): this {
    this.aim(x, y, z, o);
    const flat = shape.index ? shape.toNonIndexed() : shape;
    const [positions, normals] = [flat.getAttribute('position'), flat.getAttribute('normal')];
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i);
      const [u, w] = [point.y, point.x + point.z];
      point.applyMatrix4(full);
      normal.fromBufferAttribute(normals, i).applyMatrix3(turned).normalize();
      this.corner(point, normal, u + this.seed, w + this.seed * 7);
    }
    return this;
  }
  // a round thing standing on its end; `top` and `low` are radii
  cyl(top: number, low: number, h: number, x: number, y: number, z: number, o: ShapeOptions = {}): this {
    return this.add(new THREE.CylinderGeometry(top, low, h, o.seg ?? 10), x, y, z, o);
  }
  ball(r: number, x: number, y: number, z: number, o: ShapeOptions = {}): this {
    const seg = o.seg ?? 10;
    return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.7))), x, y, z, o);
  }
  // turned on a lathe: pairs of radius and height
  lathe(profile: [number, number][], x: number, y: number, z: number, seg = 14): this {
    const points = profile.map(([r, h]) => new THREE.Vector2(r, h));
    const shape = new THREE.LatheGeometry(points, seg);
    return this.add(shape, x, y, z);
  }
  // a straight bar between two points: round, or square with 4 sides
  pipe(from: Vec3, to: Vec3, r: number, seg = 6): this {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const way = b.clone().sub(a);
    const shape: THREE.BufferGeometry = new THREE.CylinderGeometry(r, r, way.length(), seg, 1);
    shape.applyMatrix4(standing(way.normalize()));
    const middle = a.add(b).multiplyScalar(0.5);
    return this.add(shape, middle.x, middle.y, middle.z);
  }
  // a rope or cable through some points
  cable(through: Vec3[], r: number, steps = 16, seg = 5): this {
    const curve = new THREE.CatmullRomCurve3(through.map(p => new THREE.Vector3(...p)));
    return this.add(new THREE.TubeGeometry(curve, steps, r, seg), 0, 0, 0);
  }
  // a surface from a function of 0..1, 0..1, seen from both sides
  sheet(nu: number, nv: number, fn: (u: number, v: number) => Vec3): this {
    const shape = new THREE.PlaneGeometry(1, 1, nu, nv);
    const p = shape.getAttribute('position') as THREE.BufferAttribute; // (three's planes are never interleaved)
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i) + 0.5, p.getY(i) + 0.5));
    shape.computeVertexNormals();
    this.add(shape, 0, 0, 0);
    const back = shape.toNonIndexed();
    const [q, n] = [back.getAttribute('position'), back.getAttribute('normal')];
    for (let i = 0; i < q.count; i += 3) {
      const swap = (list: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): void => {
        const [x, y, z] = [list.getX(i + 1), list.getY(i + 1), list.getZ(i + 1)];
        list.setXYZ(i + 1, list.getX(i + 2), list.getY(i + 2), list.getZ(i + 2));
        list.setXYZ(i + 2, x, y, z);
      };
      swap(q);
      swap(n);
    }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    return this.add(back, 0, 0, 0);
  }

  get empty(): boolean {
    return !this.position.length;
  }
  geometry(): THREE.BufferGeometry {
    const made = new THREE.BufferGeometry();
    made.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    made.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    made.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    made.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surf, 3));
    made.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    made.setAttribute('aRoom', new THREE.Float32BufferAttribute(this.rooms, 1));
    return made;
  }
}

// a small steady dice for the look of things: the same school every time
export function dice(seed: number): (from?: number, to?: number) => number {
  let s = Math.floor(seed * 7919) >>> 0;
  return (from = 0, to = 1) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return from + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (to - from);
  };
}
