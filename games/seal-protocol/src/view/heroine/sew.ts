// Puts one skinned geometry together from many small shapes, so the whole figure is one draw. A vertex carries its
// colour, how it takes the light, which part of the atlas it shows, and the joints that move it.
import * as THREE from 'three';
import type { Joint } from './rig.ts';
import { WHITE_UV, type AtlasRect } from './atlas.ts';

// what the shader does with a surface beyond the light
export const KIND = { plain: 0, cloth: 1, face: 2, ammo: 3, lens: 4, hair: 5, charm: 6, strand: 7 } as const;
export interface Look {
  color: string;
  rough?: number;
  metal?: number;
  kind?: (typeof KIND)[keyof typeof KIND];
}
export type Weights = [Joint, number][]; // up to 4; they are normalised
export interface Vertex {
  p: THREE.Vector3; // in the rest pose
  weights: Weights;
  shade: number; // multiplies the colour: creases and undersides
  look: Look | null; // instead of the whole shape's
  u: number;
  v: number;
}
export interface Place {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  shade?: number;
}

const matrix = new THREE.Matrix4();
const joinRest = new THREE.Matrix4();
const normalMatrix = new THREE.Matrix3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const position = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

// A box with soft edges: flat faces, and one bevel that catches the light.
export function softBox(w: number, h: number, d: number, r = Math.min(w, h, d) * 0.2): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  const axis = (v: number, k: number) => {
    const t = Math.round((v / half[k]) * 3); // -3, -1, 1, 3
    return { inner: Math.sign(t) * (half[k] - r), out: Math.abs(t) === 3 ? Math.sign(t) : 0 };
  };
  for (let i = 0; i < p.count; i++) {
    const x = axis(p.getX(i), 0);
    const y = axis(p.getY(i), 1);
    const z = axis(p.getZ(i), 2);
    a.set(x.out, y.out, z.out).normalize();
    p.setXYZ(i, x.inner + a.x * r, y.inner + a.y * r, z.inner + a.z * r);
    n.setXYZ(i, a.x, a.y, a.z);
  }
  return g;
}

export class Sew {
  private p: number[] = [];
  private n: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private mat: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private index: number[] = [];

  private push(p: THREE.Vector3, n: THREE.Vector3, look: Look, shade: number, u: number, v: number, w: Weights): void {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    const color = new THREE.Color(look.color).convertSRGBToLinear().multiplyScalar(shade);
    this.col.push(color.r, color.g, color.b);
    this.uv.push(u, v);
    this.mat.push(look.rough ?? 0.8, look.metal ?? 0, look.kind ?? KIND.plain);
    const kept = w
      .filter(pair => pair[1] > 0.001)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 4);
    const sum = kept.reduce((s, pair) => s + pair[1], 0);
    for (let k = 0; k < 4; k++) {
      this.si.push(kept[k] ? kept[k][0].i : 0);
      this.sw.push(kept[k] ? kept[k][1] / sum : 0);
    }
  }

  // A ready shape, moved by one joint and placed in that joint's own space.
  add(joint: Joint, g: THREE.BufferGeometry, look: Look, o: Place = {}, rect?: AtlasRect): this {
    quaternion.setFromEuler(euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0));
    matrix.compose(position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), quaternion, one);
    matrix.premultiply(joinRest.compose(joint.restP, joint.restQ, one));
    normalMatrix.getNormalMatrix(matrix);
    const start = this.p.length / 3;
    const gp = g.attributes.position;
    const gn = g.attributes.normal;
    const gu = g.attributes.uv;
    for (let i = 0; i < gp.count; i++) {
      a.fromBufferAttribute(gp, i).applyMatrix4(matrix);
      b.fromBufferAttribute(gn, i).applyMatrix3(normalMatrix).normalize();
      const u = rect ? rect.u0 + (rect.u1 - rect.u0) * gu.getX(i) : WHITE_UV;
      const v = rect ? rect.v0 + (rect.v1 - rect.v0) * gu.getY(i) : WHITE_UV;
      this.push(a, b, look, o.shade ?? 1, u, v, [[joint, 1]]);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(start + g.index.getX(i));
    else for (let i = 0; i < gp.count; i++) this.index.push(start + i);
    return this;
  }

  box(joint: Joint, w: number, h: number, d: number, look: Look, o: Place & { r?: number } = {}): this {
    return this.add(joint, softBox(w, h, d, o.r), look, o);
  }
  // r1 at +y
  cyl(joint: Joint, r1: number, r2: number, h: number, look: Look, o: Place & { seg?: number } = {}): this {
    return this.add(joint, new THREE.CylinderGeometry(r1, r2, h, o.seg ?? 12), look, o);
  }
  ball(joint: Joint, r: number, look: Look, o: Place & { sx?: number; sy?: number; sz?: number } = {}): this {
    const g = new THREE.SphereGeometry(r, 10, 7).scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    return this.add(joint, g, look, o);
  }
  tube(joint: Joint, points: [number, number, number][], r: number, look: Look, steps = 12, seg = 6): this {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return this.add(joint, new THREE.TubeGeometry(curve, steps, r, seg), look);
  }
  // a flat sheet (its picture faces +z) that shows a part of the atlas
  sheet(joint: Joint, w: number, h: number, look: Look, o: Place, rect?: AtlasRect): this {
    return this.add(joint, new THREE.PlaneGeometry(w, h, 1, 4), look, o, rect);
  }

  // A surface of nu x nv quads. `fn` places each vertex: s runs 0..1 around (or across), t runs 0..1 along.
  surface(nu: number, nv: number, closed: boolean, look: Look, fn: (s: number, t: number, out: Vertex) => void): this {
    const columns = closed ? nu : nu + 1;
    const made: Vertex[] = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i < columns; i++) {
        const out: Vertex = { p: new THREE.Vector3(), weights: [], shade: 1, look: null, u: WHITE_UV, v: WHITE_UV };
        fn(i / nu, j / nv, out);
        made.push(out);
      }
    const faces: number[] = [];
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const i1 = closed ? (i + 1) % nu : i + 1;
        const q = [j * columns + i, j * columns + i1, (j + 1) * columns + i1, (j + 1) * columns + i];
        faces.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
    const normals = made.map(() => new THREE.Vector3());
    let outward = 0;
    const middle = made.reduce((m, x) => m.add(x.p), new THREE.Vector3()).divideScalar(made.length);
    for (let k = 0; k < faces.length; k += 3) {
      const [x, y, z] = [made[faces[k]].p, made[faces[k + 1]].p, made[faces[k + 2]].p];
      c.crossVectors(a.copy(y).sub(x), b.copy(z).sub(x));
      for (let e = 0; e < 3; e++) normals[faces[k + e]].add(c);
      outward += c.dot(a.copy(x).sub(middle));
    }
    const flip = closed && outward < 0;
    const start = this.p.length / 3;
    made.forEach((x, i) => {
      normals[i].normalize();
      if (flip) normals[i].negate();
      this.push(x.p, normals[i], x.look ?? look, x.shade, x.u, x.v, x.weights);
    });
    for (let k = 0; k < faces.length; k += 3) {
      this.index.push(start + faces[k], start + faces[k + (flip ? 2 : 1)], start + faces[k + (flip ? 1 : 2)]);
    }
    return this;
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('look', new THREE.Float32BufferAttribute(this.mat, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.index);
    return g;
  }
}
