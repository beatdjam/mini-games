// Hair, cords and ropes: soft lines drawn as thin tubes, all of one kind in one mesh. A line can hang by itself
// (`hang`) or be laid along points by its owner (`lay`).
import * as THREE from 'three';

const side = new THREE.Vector3();
const up = new THREE.Vector3();
const dir = new THREE.Vector3();

// A twisted look for cords and ropes: strands that wind round the tube, darker in the grooves.
export function twisted(
  material: THREE.MeshStandardMaterial,
  winds: number,
  strands: number,
  deep: number,
): THREE.Material {
  const m = material;
  m.defines = { ...m.defines, USE_UV: '' };
  m.customProgramCacheKey = () => `twisted ${winds} ${strands} ${deep}`;
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float wind=(vUv.x*${strands.toFixed(1)}+vUv.y*${winds.toFixed(1)})*3.14159;
        float lay=abs(sin(wind));
        diffuseColor.rgb*=mix(1.-${deep.toFixed(2)},1.1,sqrt(lay));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec3 across=normalize(dFdx(vUv.y)*dFdx(-vViewPosition)+dFdy(vUv.y)*dFdy(-vViewPosition)+1e-6);
        normal=normalize(normal-across*sin(wind*2.)*${(deep * 0.9).toFixed(2)}); }`,
      );
  };
  return m;
}
export interface Ball {
  x: number;
  y: number;
  z: number;
  r: number;
}

export class Tubes {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  readonly at: Float32Array; // lines * points * 3
  private readonly was: Float32Array;
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  readonly radius: Float32Array; // of each line at its root
  readonly length: Float32Array; // of each line (m)

  constructor(
    readonly lines: number,
    readonly points: number,
    private readonly sides: number,
    material: THREE.Material,
    private readonly taper = 0.15, // how thick the tip is, of the root
  ) {
    const n = lines * points;
    this.at = new Float32Array(n * 3);
    this.was = new Float32Array(n * 3);
    this.radius = new Float32Array(lines).fill(0.004);
    this.length = new Float32Array(lines).fill(1);
    const ring = sides + 1;
    this.position = new THREE.BufferAttribute(new Float32Array(n * ring * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(n * ring * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(n * ring * 2);
    const index: number[] = [];
    for (let l = 0; l < lines; l++) {
      for (let p = 0; p < points; p++) {
        for (let s = 0; s < ring; s++) {
          const i = (l * points + p) * ring + s;
          uv[i * 2] = s / sides;
          uv[i * 2 + 1] = p / (points - 1);
          if (p < points - 1 && s < sides) index.push(i, i + 1, i + ring, i + 1, i + ring + 1, i + ring);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }
  root(line: number, p: THREE.Vector3): void {
    const i = line * this.points * 3;
    this.at[i] = p.x;
    this.at[i + 1] = p.y;
    this.at[i + 2] = p.z;
  }
  point(line: number, n: number, out: THREE.Vector3): THREE.Vector3 {
    const i = (line * this.points + n) * 3;
    return out.set(this.at[i], this.at[i + 1], this.at[i + 2]);
  }
  lay(line: number, n: number, x: number, y: number, z: number): void {
    const i = (line * this.points + n) * 3;
    this.at[i] = x;
    this.at[i + 1] = y;
    this.at[i + 2] = z;
  }
  // lets every line hang straight from its root, for the frame it first appears in
  drop(floor: number): void {
    for (let l = 0; l < this.lines; l++) {
      const i0 = l * this.points * 3;
      const gap = this.length[l] / (this.points - 1);
      for (let p = 0; p < this.points; p++) {
        const i = i0 + p * 3;
        this.at[i] = this.at[i0];
        this.at[i + 1] = Math.max(floor, this.at[i0 + 1] - gap * p);
        this.at[i + 2] = this.at[i0 + 2] + (this.at[i0 + 1] - gap * p < floor ? gap * p * 0.5 : 0);
      }
    }
    this.was.set(this.at);
  }
  // When the owner has jumped to another place, the lines go with it instead of being dragged across the room.
  carry(most = 0.25): void {
    const { at, was, points } = this;
    const gapOf = (l: number): number => this.length[l] / (points - 1);
    for (let l = 0; l < this.lines; l++) {
      const i = l * points * 3;
      const x = at[i] - at[i + 3];
      const y = at[i + 1] - gapOf(l) - at[i + 4];
      const z = at[i + 2] - at[i + 5];
      if (x * x + y * y + z * z < most * most) continue;
      for (let p = 1; p < points; p++) {
        const k = i + p * 3;
        at[k] += x;
        at[k + 1] += y;
        at[k + 2] += z;
        was[k] = at[k];
        was[k + 1] = at[k + 1];
        was[k + 2] = at[k + 2];
      }
    }
  }
  // gives every point a speed (m/s), for the first step of `hang` at 120 a second
  kick(speed: (x: number, y: number, z: number, out: THREE.Vector3) => void): void {
    for (let i = 0; i < this.at.length; i += 3) {
      speed(this.at[i], this.at[i + 1], this.at[i + 2], dir);
      this.was[i] = this.at[i] - dir.x / 120;
      this.was[i + 1] = this.at[i + 1] - dir.y / 120;
      this.was[i + 2] = this.at[i + 2] - dir.z / 120;
    }
  }
  // one step of hanging: `push` is added to every point (m/s2), `keep` is how much of the swing stays
  hang(dt: number, floor: number, push: THREE.Vector3, keep = 0.965, balls: Ball[] = []): void {
    const { at, was, points } = this;
    const g = 9.8 * dt * dt;
    const px = push.x * dt * dt;
    const py = push.y * dt * dt - g;
    const pz = push.z * dt * dt;
    for (let l = 0; l < this.lines; l++) {
      const i0 = l * points * 3;
      const gap = this.length[l] / (points - 1);
      for (let p = 1; p < points; p++) {
        const i = i0 + p * 3;
        const x = at[i];
        const y = at[i + 1];
        const z = at[i + 2];
        const lies = y <= floor + 0.001 ? 0.6 : 1;
        at[i] = x + (x - was[i]) * keep * lies + px;
        at[i + 1] = Math.max(floor, y + (y - was[i + 1]) * keep + py);
        at[i + 2] = z + (z - was[i + 2]) * keep * lies + pz;
        was[i] = x;
        was[i + 1] = y;
        was[i + 2] = z;
      }
      for (const ball of balls) {
        for (let p = 1; p < points; p++) {
          const i = i0 + p * 3;
          const dx = at[i] - ball.x;
          const dy = at[i + 1] - ball.y;
          const dz = at[i + 2] - ball.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= ball.r * ball.r || d2 < 1e-8) continue;
          const out = ball.r / Math.sqrt(d2);
          at[i] = ball.x + dx * out;
          at[i + 1] = ball.y + dy * out;
          at[i + 2] = ball.z + dz * out;
        }
      }
      for (let turn = 0; turn < 4; turn++) {
        for (let p = 1; p < points; p++) {
          const b = i0 + p * 3;
          const a = b - 3;
          const dx = at[b] - at[a];
          const dy = at[b + 1] - at[a + 1];
          const dz = at[b + 2] - at[a + 2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const pull = (d - gap) / d;
          const near = p === 1 ? 0 : 0.5;
          at[a] += dx * pull * near;
          at[a + 1] += dy * pull * near;
          at[a + 2] += dz * pull * near;
          at[b] -= dx * pull * (1 - near);
          at[b + 1] -= dy * pull * (1 - near);
          at[b + 2] -= dz * pull * (1 - near);
        }
      }
    }
  }
  // the points become tubes; `lines` with a radius of 0 are not seen
  draw(): void {
    const { at, points, sides } = this;
    const pos = this.position.array as Float32Array;
    const nor = this.normal.array as Float32Array;
    let o = 0;
    for (let l = 0; l < this.lines; l++) {
      const i0 = l * points * 3;
      up.set(0.31, 0.12, 0.94);
      for (let p = 0; p < points; p++) {
        const i = i0 + p * 3;
        const a = p > 0 ? i - 3 : i;
        const b = p < points - 1 ? i + 3 : i;
        dir.set(at[b] - at[a], at[b + 1] - at[a + 1], at[b + 2] - at[a + 2]);
        if (dir.lengthSq() < 1e-10) dir.set(0, -1, 0);
        dir.normalize();
        side.crossVectors(up, dir);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        up.crossVectors(dir, side).normalize();
        const r = this.radius[l] * (1 + (this.taper - 1) * (p / (points - 1)));
        for (let s = 0; s <= sides; s++) {
          const w = (s / sides) * Math.PI * 2;
          const c = Math.cos(w);
          const d = Math.sin(w);
          const x = side.x * c + up.x * d;
          const y = side.y * c + up.y * d;
          const z = side.z * c + up.z * d;
          pos[o] = at[i] + x * r;
          pos[o + 1] = at[i + 1] + y * r;
          pos[o + 2] = at[i + 2] + z * r;
          nor[o] = x;
          nor[o + 1] = y;
          nor[o + 2] = z;
          o += 3;
        }
      }
    }
    this.position.needsUpdate = true;
    this.normal.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
