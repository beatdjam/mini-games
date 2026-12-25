// Empty cases: thrown out to the right, they ring on the floor and lie there until newer ones take their place.
import * as THREE from 'three';
import { look } from '../haunt/look.ts';
import { floorBelow } from './surface.ts';

const CAP = 30;
const m = new THREE.Matrix4();
const e = new THREE.Euler();
const q = new THREE.Quaternion();
const s = new THREE.Vector3(1, 1, 1);

export interface Shells {
  mesh: THREE.InstancedMesh;
  add: (x: number, y: number, z: number, yaw: number) => void;
  update: (dt: number) => void;
}
export function createShells(): Shells {
  const g = new THREE.CylinderGeometry(0.0052, 0.0062, 0.036, 7).rotateZ(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(
    g,
    new THREE.MeshStandardMaterial({ color: 0x9a6a2a, metalness: 0.75, roughness: 0.32, emissive: 0x1a0d02 }),
    CAP,
  );
  mesh.frustumCulled = false;
  mesh.count = 0;
  const pool = Array.from({ length: CAP }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    r: new THREE.Vector3(),
    w: new THREE.Vector3(),
    floor: 0,
    still: true,
  }));
  let next = 0;
  return {
    mesh,
    add(x, y, z, yaw) {
      const c = pool[next];
      const out = look.rand(1.5, 2.4);
      const back = look.rand(0.1, 0.7);
      c.p.set(x, y, z);
      c.v.set(
        Math.cos(yaw) * out + Math.sin(yaw) * back,
        look.rand(1.4, 2.3),
        -Math.sin(yaw) * out + Math.cos(yaw) * back,
      );
      c.w.set(look.rand(-30, 30), look.rand(-30, 30), look.rand(-30, 30));
      c.floor = floorBelow(y) + 0.007;
      c.still = false;
      next = (next + 1) % CAP;
      mesh.count = Math.min(CAP, mesh.count + 1);
    },
    update(dt) {
      let moved = false;
      for (let i = 0; i < mesh.count; i++) {
        const c = pool[i];
        if (c.still) continue;
        moved = true;
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        c.r.addScaledVector(c.w, dt);
        if (c.p.y < c.floor) {
          c.p.y = c.floor;
          if (c.v.y > -0.6) {
            c.still = true;
            c.r.x = 0;
            c.r.z = 0;
          }
          c.v.set(c.v.x * 0.55, -c.v.y * 0.36, c.v.z * 0.55);
          c.w.multiplyScalar(0.5);
        }
        mesh.setMatrixAt(i, m.compose(c.p, q.setFromEuler(e.set(c.r.x, c.r.y, c.r.z)), s));
      }
      if (moved) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
