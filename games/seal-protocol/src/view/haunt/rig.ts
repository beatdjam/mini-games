// Bones, and a mesh that draws many skinned figures in one call: the bones of every figure go into one texture.
import * as THREE from 'three';
import type { V3 } from './sculpt.ts';

export interface BoneDef {
  name: string;
  parent: string | null;
  at: V3; // in the model, in the pose it was sculpted in
}
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const e1 = new THREE.Euler();
const ONE = new THREE.Vector3(1, 1, 1);

// All bones rest without a turn, so a bone's own turn is a turn about its joint in the axes of the model.
export class Rig {
  readonly names: string[];
  readonly root = new THREE.Matrix4();
  readonly turnOf: THREE.Quaternion[]; // relative to the parent
  readonly moveOf: THREE.Vector3[]; // away from its place, in the parent's axes
  readonly sizeOf: THREE.Vector3[];
  private readonly parent: number[];
  private readonly rest: THREE.Vector3[];
  private readonly from: THREE.Vector3[]; // rest place seen from the parent
  private readonly at: THREE.Matrix4[]; // in the model
  private readonly spin: THREE.Quaternion[]; // in the model, without sizes

  constructor(defs: BoneDef[]) {
    this.names = defs.map(d => d.name);
    this.parent = defs.map(d => (d.parent === null ? -1 : this.bone(d.parent)));
    this.rest = defs.map(d => new THREE.Vector3(...d.at));
    this.from = this.rest.map((r, i) => (this.parent[i] < 0 ? r.clone() : r.clone().sub(this.rest[this.parent[i]])));
    this.turnOf = defs.map(() => new THREE.Quaternion());
    this.moveOf = defs.map(() => new THREE.Vector3());
    this.sizeOf = defs.map(() => new THREE.Vector3(1, 1, 1));
    this.at = defs.map(() => new THREE.Matrix4());
    this.spin = defs.map(() => new THREE.Quaternion());
  }
  bone(name: string): number {
    const i = this.names.indexOf(name);
    if (i < 0) throw new Error(`no bone ${name}`);
    return i;
  }
  turn(name: string, x: number, y: number, z: number): void {
    this.turnOf[this.bone(name)].setFromEuler(e1.set(x, y, z, 'YXZ'));
  }
  move(name: string, x: number, y: number, z: number): void {
    this.moveOf[this.bone(name)].set(x, y, z);
  }
  size(name: string, x: number, y = x, z = x): void {
    this.sizeOf[this.bone(name)].set(x, y, z);
  }
  // Where a bone is in the model now. Parents come before their children, so one bone can be worked out on its own.
  private work(i: number): void {
    const p = this.parent[i];
    v1.copy(this.from[i]).add(this.moveOf[i]);
    m1.compose(v1, this.turnOf[i], this.sizeOf[i]);
    if (p < 0) {
      this.at[i].copy(m1);
      this.spin[i].copy(this.turnOf[i]);
    } else {
      this.at[i].multiplyMatrices(this.at[p], m1);
      this.spin[i].multiplyQuaternions(this.spin[p], this.turnOf[i]);
    }
  }
  solve(from = 0): void {
    for (let i = from; i < this.names.length; i++) this.work(i);
  }
  // turns bone i so that the way to its child (as sculpted) points along `to` (model axes)
  private aim(i: number, child: number, to: THREE.Vector3): void {
    v3.copy(this.rest[child]).sub(this.rest[i]).normalize();
    const p = this.parent[i];
    q2.copy(p < 0 ? q2.identity() : this.spin[p]);
    v3.applyQuaternion(q2);
    q1.setFromUnitVectors(v3, v4.copy(to).normalize());
    // world turn q1 * parent, taken back into the parent's axes
    this.turnOf[i].copy(q2).invert().multiply(q1).multiply(q2);
    this.work(i);
  }
  // Two bones reach for a point of the model; the joint between them bends towards `pole`. Parents must be solved.
  reach(upper: string, lower: string, end: string, target: V3, pole: V3): void {
    const a = this.bone(upper);
    const b = this.bone(lower);
    const c = this.bone(end);
    this.work(a);
    const from = new THREE.Vector3().setFromMatrixPosition(this.at[a]);
    const l1 = this.rest[a].distanceTo(this.rest[b]);
    const l2 = this.rest[b].distanceTo(this.rest[c]);
    const to = new THREE.Vector3(...target).sub(from);
    const d = Math.min(l1 + l2 - 0.002, Math.max(Math.abs(l1 - l2) + 0.01, to.length()));
    to.normalize();
    const bend = new THREE.Vector3(...pole);
    bend.addScaledVector(to, -bend.dot(to)).normalize();
    const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    const knee = new THREE.Vector3().addScaledVector(to, l1 * cos).addScaledVector(bend, l1 * sin);
    this.aim(a, b, knee);
    const rest = to.multiplyScalar(d).sub(knee);
    this.aim(b, c, rest);
    this.work(c);
  }
  // keeps a hand or a foot level, whatever the arm does: its turn in the axes of the model
  level(name: string, x: number, y: number, z: number): void {
    const i = this.bone(name);
    q1.setFromEuler(e1.set(x, y, z, 'YXZ'));
    this.turnOf[i].copy(this.spin[this.parent[i]]).invert().multiply(q1);
    this.work(i);
  }
  // hands a bone over to something that hangs in the world, such as the end of a cord
  pin(name: string, at: THREE.Vector3, along: THREE.Vector3): void {
    q1.setFromUnitVectors(v1.set(0, -1, 0), along);
    this.at[this.bone(name)]
      .copy(this.root)
      .invert()
      .multiply(m1.compose(at, q1, ONE));
  }
  // the place of a bone, or of a point sculpted near it, in the world
  place(name: string, out: THREE.Vector3, dx = 0, dy = 0, dz = 0): THREE.Vector3 {
    return out.set(dx, dy, dz).applyMatrix4(this.at[this.bone(name)]).applyMatrix4(this.root);
  }
  write(data: Float32Array, start: number): void {
    let o = start;
    for (let i = 0; i < this.names.length; i++) {
      m1.multiplyMatrices(this.root, this.at[i]);
      const m = m1.elements;
      const r = this.rest[i];
      for (let row = 0; row < 3; row++) {
        data[o] = m[row];
        data[o + 1] = m[row + 4];
        data[o + 2] = m[row + 8];
        data[o + 3] = m[row + 12] - (m[row] * r.x + m[row + 4] * r.y + m[row + 8] * r.z);
        o += 4;
      }
    }
  }
  copyPose(other: Rig): void {
    for (let i = 0; i < this.names.length; i++) {
      this.turnOf[i].copy(other.turnOf[i]);
      this.moveOf[i].copy(other.moveOf[i]);
      this.sizeOf[i].copy(other.sizeOf[i]);
    }
  }
}
export const placeRoot = (rig: Rig, x: number, y: number, z: number, yaw: number, size = 1): void => {
  q1.setFromAxisAngle(v2.set(0, 1, 0), yaw);
  rig.root.compose(v1.set(x, y, z), q1, size === 1 ? ONE : v3.set(size, size, size));
};

// What one figure of a crowd shows besides its bones.
export interface Guise {
  fade: number; // 0 whole .. 1 gone
  flash: number; // a hit
  paper: number; // 0..1: how much of it has turned to white paper
  burn: number; // 0..1: embers at the edge of what is gone (0 leaves a black edge)
  light: number; // the inner light
  seed: number;
  tear: number; // 0..1: holes in the cloth
  rise: number; // which end goes first: 1 from the head, -1 from the feet
  open: number; // 0..1: how far the figure has split, so that the paper-white inside shows
}
export const newGuise = (seed = 0): Guise => ({
  fade: 0,
  flash: 0,
  paper: 0,
  burn: 0,
  light: 0,
  seed,
  tear: 0,
  rise: 1,
  open: 0,
});

export class Crowd {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly data: Float32Array<ArrayBuffer>;
  private readonly texture: THREE.DataTexture;
  private readonly width: number;
  private n = 0;

  constructor(
    geometry: THREE.BufferGeometry,
    private readonly bones: number,
    private readonly cap: number,
    make: (texture: THREE.DataTexture, width: number, height: number, bones: number) => CrowdMaterials,
    shadow = true,
  ) {
    this.width = bones * 3 + 3;
    this.data = new Float32Array(this.width * cap * 4);
    this.texture = new THREE.DataTexture(this.data, this.width, cap, THREE.RGBAFormat, THREE.FloatType);
    const g = new THREE.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const name of Object.keys(geometry.attributes)) g.setAttribute(name, geometry.attributes[name]);
    const rows = new Float32Array(cap).map((_, i) => i);
    g.setAttribute('aRow', new THREE.InstancedBufferAttribute(rows, 1));
    g.instanceCount = 0;
    const { main, depth } = make(this.texture, this.width, cap, bones);
    this.mesh = new THREE.Mesh(g, main);
    this.mesh.customDepthMaterial = depth;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }
  begin(): void {
    this.n = 0;
  }
  add(rig: Rig, guise: Guise): void {
    if (this.n >= this.cap) return;
    const start = this.n * this.width * 4;
    rig.write(this.data, start);
    const o = start + this.bones * 12;
    this.data[o] = guise.fade;
    this.data[o + 1] = guise.flash;
    this.data[o + 2] = guise.paper;
    this.data[o + 3] = guise.burn;
    this.data[o + 4] = guise.light;
    this.data[o + 5] = guise.seed;
    this.data[o + 6] = guise.tear;
    this.data[o + 7] = guise.rise;
    this.data[o + 8] = guise.open;
    this.n++;
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n > 0) this.texture.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
export interface CrowdMaterials {
  main: THREE.MeshStandardMaterial;
  depth: THREE.Material;
}
