// Trousers, boots and sleeves over the thin figure underneath. Every limb of every man is one instance of a few shapes,
// laid from joint to joint, so they cost six draws at most, however many men there are.
import * as THREE from 'three';
import { Build } from './geo.ts';
import { BOOT } from './soldierLegs.ts';
import { sack } from './world/litter.ts';

type LimbKind = 'thigh' | 'shin' | 'sleeve' | 'forearm' | 'blanket';
type PartKind = LimbKind | 'boot';
export interface SoldierLimbs {
  // lays a limb from one joint to the next; `front` is the way the man's knees or elbows look
  lay: (kind: LimbKind, from: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3) => void;
  // puts a boot on an ankle; turned by nothing, it stands on its sole with the toe at +z
  shoe: (ankle: THREE.Vector3, turn: THREE.Quaternion) => void;
  finish: () => void; // call once a frame, after all the men
}
const CLOTH = {
  trousers: '#3b402d',
  dark: '#2b3022',
  pocket: '#4d4a36',
  boot: '#4a3b2a',
  sole: '#1d1a16',
  glove: '#33322a',
  wool: '#55513c',
  stripe: '#6d3a2c',
};

// Each shape hangs from its joint down to -length, its front at +z. The boot is around the ankle, and is never stretched.
interface LimbShape {
  length: number; // m
  geometry: THREE.BufferGeometry;
}
function shape(length: number, build: Build): LimbShape {
  const { solid } = build.geos();
  if (!solid) throw new Error('a limb has no shape');
  return { length, geometry: solid };
}
function shapes(): Record<PartKind, LimbShape> {
  const thigh = new Build()
    .ball(0.1, CLOTH.trousers, 0, 0, 0)
    .cyl(0.098, 0.082, 0.42, CLOTH.trousers, 0, -0.21, 0, { seg: 8 })
    .box(0.05, 0.16, 0.14, CLOTH.pocket, 0.09, -0.24, 0)
    .box(0.05, 0.16, 0.14, CLOTH.pocket, -0.09, -0.24, 0);
  const shin = new Build()
    .ball(0.083, CLOTH.trousers, 0, 0, 0) // closes the knee when it bends
    .cyl(0.08, 0.066, 0.3, CLOTH.trousers, 0, -0.15, 0, { seg: 8 })
    .box(0.125, 0.15, 0.06, CLOTH.dark, 0, -0.01, 0.065) // knee pad
    .cyl(0.07, 0.076, 0.17, CLOTH.boot, 0, -0.35, 0, { seg: 8 }); // the shaft of the boot
  const { sole, heel, toe } = BOOT;
  const middle = (toe - heel) / 2;
  const boot = new Build()
    .ball(0.074, CLOTH.boot, 0, 0.005, 0)
    .box(0.115, 0.09, heel + toe - 0.02, CLOTH.boot, 0, 0, middle)
    .box(0.125, 0.035, heel + toe, CLOTH.sole, 0, 0.0175 - sole, middle);
  const sleeve = new Build()
    .cyl(0.076, 0.062, 0.28, CLOTH.trousers, 0, -0.14, 0, { seg: 7 })
    .ball(0.078, CLOTH.trousers, 0, 0, 0);
  const forearm = new Build()
    .cyl(0.06, 0.047, 0.22, CLOTH.trousers, 0, -0.11, 0, { seg: 7 })
    .box(0.075, 0.09, 0.075, CLOTH.glove, 0, -0.25, 0);
  // from the shoulders to the shins of a man who lies on his face; its front is up
  const drape = (long: number, wide: number, deep: number) => sack(long, wide, deep, 0).rotateZ(Math.PI / 2);
  const blanket = new Build()
    .add(drape(1.36, 0.74, 0.5), CLOTH.wool, 0, -0.62, -0.1)
    .add(drape(0.26, 0.78, 0.54), CLOTH.wool, 0, -0.1, -0.1) // turned back at the shoulders
    .add(drape(0.08, 0.765, 0.525), CLOTH.stripe, 0, -0.29, -0.1);
  return {
    blanket: shape(1.2, blanket),
    thigh: shape(0.42, thigh),
    shin: shape(0.42, shin),
    sleeve: shape(0.28, sleeve),
    forearm: shape(0.25, forearm),
    boot: shape(sole, boot),
  };
}

export function createSoldierLimbs(scene: THREE.Scene, kit: THREE.Material, men: number): SoldierLimbs {
  const make = ({ length, geometry }: LimbShape) => {
    const mesh = new THREE.InstancedMesh(geometry, kit, men * 2);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return { mesh, length, n: 0 };
  };
  const all = shapes();
  const limbs = {
    blanket: make(all.blanket),
    thigh: make(all.thigh),
    shin: make(all.shin),
    sleeve: make(all.sleeve),
    forearm: make(all.forearm),
    boot: make(all.boot),
  };
  const matrix = new THREE.Matrix4();
  const up = new THREE.Vector3();
  const side = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const size = new THREE.Vector3(1, 1, 1);
  return {
    lay(kind, from, to, front) {
      const limb = limbs[kind];
      if (limb.n >= men * 2) return;
      up.copy(from).sub(to);
      const long = up.length();
      if (long < 0.01) return;
      up.divideScalar(long);
      side.crossVectors(up, front).normalize();
      ahead.crossVectors(side, up);
      matrix
        .makeBasis(side, up, ahead)
        .scale(size.set(1, long / limb.length, 1))
        .setPosition(from);
      limb.mesh.setMatrixAt(limb.n++, matrix);
    },
    shoe(ankle, turn) {
      const { boot } = limbs;
      if (boot.n >= men * 2) return;
      boot.mesh.setMatrixAt(boot.n++, matrix.compose(ankle, turn, size.set(1, 1, 1)));
    },
    finish() {
      for (const limb of Object.values(limbs)) {
        limb.mesh.count = limb.n;
        limb.mesh.visible = limb.n > 0;
        limb.mesh.instanceMatrix.needsUpdate = true;
        limb.n = 0;
      }
    },
  };
}
