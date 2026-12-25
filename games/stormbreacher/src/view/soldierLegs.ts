// Puts a soldier's feet on the ground and bends his legs to reach them: down on one knee when he crouches still,
// on lowered hips when he crouches on the move. Works on the bones after the animation has posed them.
import * as THREE from 'three';
import { bendTwoBones } from './twoBones.ts';

const SIDES = ['Left', 'Right'] as const;
type Side = (typeof SIDES)[number];
// the boot around the ankle joint (m); soldierLimbs.ts draws it to these
export const BOOT = { sole: 0.0625, heel: 0.095, toe: 0.195 };
// kneeling at a crouch of KNEEL_AT and over: the rules crouch a man behind cover this far
const KNEEL_AT = 0.8;
const KNEEL_DROP = 0.39; // the hips go down by this (m, for a man of size 1)
const STRIDE_DROP = 0.24; // and by this on the move, at a full crouch
const STEP_LOWER = 0.3; // a lifted foot is lifted this much less at a full crouch
const KNEE_HEIGHT = 0.095; // the right knee's joint when it rests on the ground (m)
const FRONT_STEP = 0.4; // the left ankle is ahead of its hip by this (m)
const FRONT_APART = 0.05; // and further out than the hip by this
const TUCK_PITCH = 1.2; // the right boot stands on its toes (rad)
const NEAR_STRAIGHT = 0.05; // how much a nearly straight leg leans on "forward" to pick the way its knee goes

export interface Leg {
  upper: THREE.Bone;
  lower: THREE.Bone;
  foot: THREE.Bone;
  upperLength: number; // m, for a man of size 1
  lowerLength: number;
  toBoot: THREE.Quaternion; // from the foot bone to the boot (sole down, toe at +z)
  fromBoot: THREE.Quaternion;
  // where the pose has put the leg, for the clothes
  hipAt: THREE.Vector3;
  kneeAt: THREE.Vector3;
  ankleAt: THREE.Vector3;
  boot: THREE.Quaternion;
}
export type Legs = Record<Side, Leg>;
export interface Stance {
  ground: number; // the height under the man (m)
  yaw: number; // 0 looks to -z
  size: number;
  crouch: number; // 0 standing .. 1 down
  still: number; // 0 on the move .. 1 standing in one place
}

const matrixPosition = new THREE.Vector3();
const matrixScale = new THREE.Vector3();
export function worldTurn(object: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
  object.matrixWorld.decompose(matrixPosition, out, matrixScale);
  return out;
}

// `bones` stand in the rest pose, their matrices up to date: feet flat on the ground.
export function createLegs(bones: Record<string, THREE.Bone>): Legs {
  const make = (side: Side): Leg => {
    const upper = bones[`${side}UpLeg`];
    const lower = bones[`${side}Leg`];
    const foot = bones[`${side}Foot`];
    const hipAt = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld);
    const kneeAt = new THREE.Vector3().setFromMatrixPosition(lower.matrixWorld);
    const ankleAt = new THREE.Vector3().setFromMatrixPosition(foot.matrixWorld);
    const toe = new THREE.Vector3().setFromMatrixPosition(bones[`${side}ToeBase`].matrixWorld).sub(ankleAt);
    const boot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(toe.x, toe.z));
    const toBoot = worldTurn(foot, new THREE.Quaternion()).invert().multiply(boot);
    return {
      upper,
      lower,
      foot,
      upperLength: hipAt.distanceTo(kneeAt),
      lowerLength: kneeAt.distanceTo(ankleAt),
      toBoot,
      fromBoot: toBoot.clone().invert(),
      hipAt,
      kneeAt,
      ankleAt,
      boot,
    };
  };
  return { Left: make('Left'), Right: make('Right') };
}

// 0 on his feet .. 1 with a knee on the ground
export function kneelOf(crouch: number, still: number): number {
  const down = Math.min(1, crouch / KNEEL_AT);
  return down * down * (3 - 2 * down) * still;
}
// How far the hips are to be lowered before `poseLegs` (m, for a man of size 1).
export function hipDrop(crouch: number, still: number): number {
  return KNEEL_DROP * kneelOf(crouch, still) + STRIDE_DROP * crouch * (1 - still);
}

// Reads where the bones are, for a man the legs are not solved for (he lies on the ground).
export function readLegs(legs: Legs): void {
  for (const side of SIDES) {
    const leg = legs[side];
    leg.hipAt.setFromMatrixPosition(leg.upper.matrixWorld);
    leg.kneeAt.setFromMatrixPosition(leg.lower.matrixWorld);
    leg.ankleAt.setFromMatrixPosition(leg.foot.matrixWorld);
    worldTurn(leg.foot, leg.boot).multiply(leg.toBoot);
  }
}

const forward = new THREE.Vector3();
const outward = new THREE.Vector3();
const kneelAnkle = new THREE.Vector3();
const kneelBoot = new THREE.Quaternion();
const bootEuler = new THREE.Euler();
const bend = new THREE.Vector3();
const bootAxis = new THREE.Vector3();
const turn = new THREE.Quaternion();
const parentTurn = new THREE.Quaternion();
const swingTurn = new THREE.Quaternion();
const upperWay = new THREE.Vector3();
const lowerWay = new THREE.Vector3();

// the height of the ankle when the lowest corner of a boot turned like this touches the ground
function ankleHeight(boot: THREE.Quaternion): number {
  const upright = bootAxis.set(0, 1, 0).applyQuaternion(boot).y;
  const rise = bootAxis.set(0, 0, 1).applyQuaternion(boot).y;
  return Math.abs(BOOT.sole * upright) + Math.max(BOOT.heel * rise, -BOOT.toe * rise);
}
// Sets a bone's turn in the world; its parent's matrix is up to date, and its own is afterwards.
function setWorldTurn(bone: THREE.Bone, to: THREE.Quaternion): void {
  if (bone.parent) bone.quaternion.copy(worldTurn(bone.parent, parentTurn).invert().multiply(to));
  bone.updateMatrix();
  if (bone.parent) bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
}
// Swings a bone from the way it points to another, and keeps its twist.
function swing(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3): void {
  const was = worldTurn(bone, turn);
  setWorldTurn(bone, was.premultiply(swingTurn.setFromUnitVectors(from, to)));
}

// Sets `kneelBoot`, and `kneelAnkle` seen from above; the boot itself decides the height.
function placeKneelingFoot(leg: Leg, side: Side, s: Stance): void {
  bootEuler.set(side === 'Right' ? TUCK_PITCH : 0, s.yaw + Math.PI, 0, 'YXZ');
  kneelBoot.setFromEuler(bootEuler);
  kneelAnkle.copy(leg.hipAt);
  if (side === 'Left') {
    kneelAnkle.addScaledVector(forward, FRONT_STEP * s.size).addScaledVector(outward, FRONT_APART);
  } else {
    // the knee rests a little ahead of the hip, and the shin lies back from it
    const thigh = leg.upperLength * s.size;
    const shin = leg.lowerLength * s.size;
    const hipOverKnee = Math.min(thigh, leg.hipAt.y - s.ground - KNEE_HEIGHT);
    const kneeAhead = Math.sqrt(thigh * thigh - hipOverKnee * hipOverKnee);
    const ankleOverKnee = ankleHeight(kneelBoot) - KNEE_HEIGHT;
    kneelAnkle.addScaledVector(forward, kneeAhead - Math.sqrt(shin * shin - ankleOverKnee * ankleOverKnee));
  }
}

// Call with the hips lowered by `hipDrop` and every matrix up to date. The matrices of the toes are left to the renderer.
export function poseLegs(legs: Legs, s: Stance): void {
  const kneel = kneelOf(s.crouch, s.still);
  const drop = hipDrop(s.crouch, s.still) * s.size;
  forward.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
  readLegs(legs);
  for (const side of SIDES) {
    const leg = legs[side];
    const { hipAt, kneeAt, ankleAt, boot } = leg;
    outward.set(-forward.z, 0, forward.x).multiplyScalar(side === 'Left' ? -1 : 1);
    // the way the animation bends the knee, before anything moves
    bend
      .copy(kneeAt)
      .addScaledVector(hipAt, -0.5)
      .addScaledVector(ankleAt, -0.5)
      .addScaledVector(forward, NEAR_STRAIGHT);
    upperWay.copy(kneeAt).sub(hipAt).normalize();
    if (kneel > 0) {
      placeKneelingFoot(leg, side, s);
      boot.slerp(kneelBoot, kneel);
      bend.normalize().lerp(forward, kneel);
    }
    // the foot stays where the animation had it before the hips went down
    ankleAt.y += drop;
    const rest = s.ground + ankleHeight(boot);
    ankleAt.y = rest + Math.max(0, ankleAt.y - rest) * (1 - STEP_LOWER * s.crouch * (1 - s.still));
    if (kneel > 0) {
      ankleAt.x += (kneelAnkle.x - ankleAt.x) * kneel;
      ankleAt.z += (kneelAnkle.z - ankleAt.z) * kneel;
      ankleAt.y += (rest - ankleAt.y) * kneel;
    }
    solve(leg, s.size);
  }
}

const upperTo = new THREE.Vector3();
const lowerTo = new THREE.Vector3();
// Bends the leg to `ankleAt`, the knee towards `bend`, from the ways its bones point now.
function solve(leg: Leg, size: number): void {
  const upperLength = leg.upperLength * size;
  const lowerLength = leg.lowerLength * size;
  bendTwoBones(leg.hipAt, leg.ankleAt, upperLength, lowerLength, bend, upperTo, lowerTo);
  swing(leg.upper, upperWay, upperTo);
  leg.lower.updateMatrix();
  leg.lower.matrixWorld.multiplyMatrices(leg.upper.matrixWorld, leg.lower.matrix);
  // the thigh has carried the shin along
  leg.kneeAt.setFromMatrixPosition(leg.lower.matrixWorld);
  leg.foot.updateMatrix();
  leg.foot.matrixWorld.multiplyMatrices(leg.lower.matrixWorld, leg.foot.matrix);
  lowerWay.setFromMatrixPosition(leg.foot.matrixWorld).sub(leg.kneeAt).normalize();
  swing(leg.lower, lowerWay, lowerTo);
  setWorldTurn(leg.foot, turn.copy(leg.boot).multiply(leg.fromBoot));
  leg.ankleAt.setFromMatrixPosition(leg.foot.matrixWorld);
}
