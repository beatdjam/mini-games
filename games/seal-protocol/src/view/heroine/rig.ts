// The heroine's joints. All of them hang directly from the root, so a pose is written in one space: metres from the
// ground between her feet, +x to her right, looking to -z. The clothes are skinned to these joints in the rest pose.
import * as THREE from 'three';
import { limbTurn, v3, type P3 } from './maths.ts';

export type Side = 0 | 1; // her left, her right
export const SIDES: readonly Side[] = [0, 1];
export const SIGN = [-1, 1] as const;

export interface Joint {
  i: number; // in the skeleton
  bone: THREE.Bone;
  restP: THREE.Vector3;
  restQ: THREE.Quaternion;
}
export const FINGERS = ['index', 'middle', 'rest', 'thumb'] as const; // `rest`: the ring and the little finger
export type Finger = (typeof FINGERS)[number];
export interface Arm {
  clav: Joint;
  cap: Joint; // the shoulder of the sleeve: swings with the arm, does not twist with it
  upper: Joint;
  fore: Joint;
  hand: Joint;
  drapeA: Joint; // the hanging sleeve, at the elbow
  drapeB: Joint; // and at the cuff
  fingers: Record<Finger, [Joint, Joint]>;
}
export interface LegJoints {
  thigh: Joint;
  shin: Joint;
  foot: Joint;
  toe: Joint;
}
export interface Rig {
  joints: Joint[];
  hips: Joint;
  spine: Joint;
  waist: Joint;
  chest: Joint;
  neck: Joint;
  head: Joint;
  arms: [Arm, Arm];
  legs: [LegJoints, LegJoints];
  skirt: Joint[][]; // [column][level]
  hair: Joint[]; // the long tail, from the tie down
  locks: [Joint[], Joint[]]; // the long hair in front of the ears
  wings: [Joint, Joint]; // the paper on the tie
  tails: [Joint, Joint]; // the ends of the sash at the back
  gun: Joint;
  mag: Joint;
  bell: Joint;
  charm: Joint; // the paper she holds up
  roll: Joint; // the bandage
  shide: Joint; // the folded paper on the rifle
}

export const HIP_AT: P3 = [0.082, 0.9, 0.005];
export const THIGH = 0.415; // m
export const SHIN = 0.4;
export const ANKLE = 0.085; // above the sole
export const UPPER_ARM = 0.255;
export const FOREARM = 0.225;
export const SHOULDER_AT: P3 = [0.152, 1.335, 0.012];
export const ARM_REST = 0.7; // rad: how far the arms are lifted in the rest pose
export const SKIRT_COLUMNS = 14;
export const SKIRT_LEVELS = [0.965, 0.7, 0.42, 0.125]; // the heights of the skirt's joints; the last is the hem
export const HAIR_AT: P3 = [0, 1.562, 0.125];
export const HAIR_STEP = 0.112;
export const HAIR_JOINTS = 6;
export const LOCK_AT: P3 = [0.069, 1.545, -0.028];
export const LOCK_STEP = 0.075;

// the skirt as it hangs in the rest pose: half its width and depth at a height
export function skirtRadii(y: number): [number, number] {
  const t = (1.03 - y) / 0.905;
  const bell = 1 - (1 - t) * (1 - t) * 0.35 - 0.65 * (1 - t);
  const waist = 0.022 * Math.min(1, t * 6);
  return [0.138 + 0.1 * bell + waist, 0.108 + 0.112 * bell + waist];
}
export const columnAngle = (c: number): number => (c / SKIRT_COLUMNS) * Math.PI * 2;
export function skirtPoint(c: number, y: number, out: THREE.Vector3): THREE.Vector3 {
  const [rx, rz] = skirtRadii(y);
  const a = columnAngle(c);
  return out.set(Math.sin(a) * rx, y, -Math.cos(a) * rz);
}

export function createRig(root: THREE.Object3D): Rig {
  const joints: Joint[] = [];
  const joint = (name: string, p: THREE.Vector3, q = new THREE.Quaternion()): Joint => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.copy(p);
    bone.quaternion.copy(q);
    root.add(bone);
    const made = { i: joints.length, bone, restP: p.clone(), restQ: q.clone() };
    joints.push(made);
    return made;
  };
  const at = (name: string, x: number, y: number, z: number) => joint(name, new THREE.Vector3(x, y, z));
  const BACK = new THREE.Vector3(0, 0, 1);

  const arm = (side: Side): Arm => {
    const s = SIGN[side];
    const name = (part: string) => `${part}${side}`;
    const down = new THREE.Vector3(s * Math.sin(ARM_REST), -Math.cos(ARM_REST), 0);
    const turn = limbTurn(down, BACK, new THREE.Quaternion());
    const shoulder = v3([s * SHOULDER_AT[0], SHOULDER_AT[1], SHOULDER_AT[2]]);
    const elbow = shoulder.clone().addScaledVector(down, UPPER_ARM);
    const wrist = elbow.clone().addScaledVector(down, FOREARM);
    const finger = (part: string, z: number, y: number, long: number, spread: number): [Joint, Joint] => {
      const base = new THREE.Vector3(0, -y, z).applyQuaternion(turn).add(wrist);
      const q = turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(spread, 0, 0)));
      const next = new THREE.Vector3(0, -long, 0).applyQuaternion(q).add(base);
      return [joint(name(`${part}A`), base, q), joint(name(`${part}B`), next, q)];
    };
    return {
      clav: at(name('clav'), s * 0.03, 1.345, 0.012),
      cap: joint(name('cap'), shoulder, turn),
      upper: joint(name('upper'), shoulder, turn),
      fore: joint(name('fore'), elbow, turn),
      hand: joint(name('hand'), wrist, turn),
      drapeA: joint(name('drapeA'), elbow, turn),
      drapeB: joint(name('drapeB'), wrist, turn),
      fingers: {
        index: finger('index', -0.027, 0.088, 0.036, 0),
        middle: finger('middle', -0.007, 0.092, 0.04, 0),
        rest: finger('rest', 0.021, 0.086, 0.035, 0),
        thumb: finger('thumb', -0.03, 0.026, 0.036, 0.7),
      },
    };
  };
  const leg = (side: Side): LegJoints => {
    const x = SIGN[side] * HIP_AT[0];
    const knee = HIP_AT[1] - THIGH;
    return {
      thigh: at(`thigh${side}`, x, HIP_AT[1], HIP_AT[2]),
      shin: at(`shin${side}`, x, knee, HIP_AT[2]),
      foot: at(`foot${side}`, x, knee - SHIN, HIP_AT[2]),
      toe: at(`toe${side}`, x, 0.035, -0.105),
    };
  };
  const skirt: Joint[][] = [];
  const point = new THREE.Vector3();
  const next = new THREE.Vector3();
  const back = new THREE.Vector3();
  for (let c = 0; c < SKIRT_COLUMNS; c++) {
    const a = columnAngle(c);
    back.set(-Math.sin(a), 0, Math.cos(a)); // a column's front looks away from her
    skirt.push(
      SKIRT_LEVELS.slice(0, -1).map((y, l) => {
        skirtPoint(c, y, point);
        skirtPoint(c, SKIRT_LEVELS[l + 1], next).sub(point);
        return joint(`skirt${c}_${l}`, point, limbTurn(next, back, new THREE.Quaternion()));
      }),
    );
  }
  return {
    joints,
    hips: at('hips', 0, 0.93, 0),
    spine: at('spine', 0, 1.03, 0.004),
    waist: at('waist', 0, 1.13, 0.008),
    chest: at('chest', 0, 1.235, 0.01),
    neck: at('neck', 0, 1.375, 0.018),
    head: at('head', 0, 1.455, 0.008),
    arms: [arm(0), arm(1)],
    legs: [leg(0), leg(1)],
    skirt,
    hair: Array.from({ length: HAIR_JOINTS }, (_, n) => at(`hair${n}`, 0, HAIR_AT[1] - n * HAIR_STEP, HAIR_AT[2])),
    locks: [0, 1].map(side =>
      Array.from({ length: 3 }, (_, n) =>
        at(`lock${side}_${n}`, SIGN[side] * LOCK_AT[0], LOCK_AT[1] - n * LOCK_STEP, LOCK_AT[2]),
      ),
    ) as [Joint[], Joint[]], // one for each side
    wings: [at('wing0', -0.012, HAIR_AT[1], HAIR_AT[2] + 0.008), at('wing1', 0.012, HAIR_AT[1], HAIR_AT[2] + 0.008)],
    tails: [at('tail0', -0.035, 1.0, 0.14), at('tail1', 0.035, 1.0, 0.14)],
    gun: at('gun', 0, 0, 0),
    mag: at('mag', 0, 0, 0),
    bell: at('bell', 0, 0, 0),
    charm: at('charm', 0, 0, 0),
    roll: at('roll', 0, 0, 0),
    shide: at('shide', 0, 0, 0),
  };
}

export function bindSkeleton(rig: Rig): THREE.Skeleton {
  const one = new THREE.Vector3(1, 1, 1);
  return new THREE.Skeleton(
    rig.joints.map(j => j.bone),
    rig.joints.map(j => new THREE.Matrix4().compose(j.restP, j.restQ, one).invert()),
  );
}
