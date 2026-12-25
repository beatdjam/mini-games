import * as THREE from 'three';
import { expect, test } from 'vitest';
import { BOOT, createLegs, hipDrop, layLegs, poseLegs, type Leg } from '../../src/view/soldierLegs.ts';

const THIGH = 0.45;
const SHIN = 0.45;
const ANKLE = 0.07; // over the ground, on a flat foot
const GROUND = 3;
const YAW = 0.7;
const FORWARD = new THREE.Vector3(-Math.sin(YAW), 0, -Math.cos(YAW));
const STEPS = 24;
const EASE = 0.37; // the thighs' angle as the man stands: his knees are a little bent, as in the animation (rad)

// a pair of legs hanging from the hips, looking to -z as the men do
function rig() {
  const bones: Record<string, THREE.Bone> = {};
  const root = new THREE.Group();
  const add = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    parent.add(bone);
    bones[name] = bone;
    return bone;
  };
  const hips = add('Hips', root, 0, ANKLE + SHIN + THIGH, 0);
  for (const [side, x] of [
    ['Left', -0.08],
    ['Right', 0.08],
  ] as const) {
    const upper = add(`${side}UpLeg`, hips, x, 0, 0);
    const lower = add(`${side}Leg`, upper, 0, -THIGH, 0);
    const foot = add(`${side}Foot`, lower, 0, -SHIN, 0);
    add(`${side}ToeBase`, foot, 0, -ANKLE, -0.18);
  }
  root.updateMatrixWorld(true);
  const legs = createLegs(bones);
  root.position.y = GROUND;
  root.rotation.y = YAW;
  return { root, bones, hips, legs };
}
// `phase` 0..1 through a stride; `swing` 0 stands still
function pose(crouch: number, still: number, phase: number, swing: number, slope = 0) {
  const groundAt = (x: number, z: number) => GROUND + slope * (x * FORWARD.x + z * FORWARD.z);
  const { root, bones, hips, legs } = rig();
  for (const [side, offset] of [
    ['Left', 0],
    ['Right', Math.PI],
  ] as const) {
    const at = phase * Math.PI * 2 + offset;
    bones[`${side}UpLeg`].rotation.x = EASE + Math.sin(at) * 0.5 * swing;
    bones[`${side}Leg`].rotation.x = -2 * EASE - Math.max(0, Math.cos(at)) * 1.1 * swing;
    bones[`${side}Foot`].rotation.x = EASE;
  }
  hips.position.y = ANKLE + (THIGH + SHIN) * Math.cos(EASE) - hipDrop(crouch, still) - SINK * Math.abs(slope);
  root.updateMatrixWorld(true);
  poseLegs(legs, { ground: GROUND, groundAt, sink: SINK * Math.abs(slope), yaw: YAW, size: 1, crouch, still });
  return legs;
}
const HALF_A_SOLE = 0.03; // m
const SINK = 0.4; // of the slope
// under the ground when it is less than 0; the slope rises the way he looks
function lowestOf(leg: Leg, slope = 0): number {
  const corner = (z: number) => {
    const at = new THREE.Vector3(0, -BOOT.sole, z).applyQuaternion(leg.boot).add(leg.ankleAt);
    return at.y - GROUND - slope * (at.x * FORWARD.x + at.z * FORWARD.z);
  };
  return Math.min(corner(-BOOT.heel), corner(BOOT.toe));
}
const kneeAhead = (leg: Leg) =>
  leg.kneeAt.clone().addScaledVector(leg.hipAt, -0.5).addScaledVector(leg.ankleAt, -0.5).dot(FORWARD);

test('at every crouch and every moment of a step the feet stay over the ground and the knees bend forward', () => {
  for (let c = 0; c <= 10; c++)
    for (const still of [0, 0.5, 1])
      for (let i = 0; i < STEPS; i++) {
        const legs = pose(c / 10, still, i / STEPS, 1 - still);
        for (const [side, leg] of Object.entries(legs)) {
          const where = `${side} crouch ${c / 10} still ${still} step ${i}`;
          expect(lowestOf(leg), where).toBeGreaterThan(-0.002);
          expect(leg.kneeAt.y - GROUND, where).toBeGreaterThan(0.08);
          expect(kneeAhead(leg), where).toBeGreaterThan(0);
          expect(leg.hipAt.distanceTo(leg.kneeAt), where).toBeCloseTo(THIGH, 5);
          expect(leg.kneeAt.distanceTo(leg.ankleAt), where).toBeCloseTo(SHIN, 5);
        }
      }
});
test('a man crouching still has one flat foot in front and the other knee on the ground', () => {
  const { Left, Right } = pose(1, 1, 0, 0);
  expect(Math.abs(lowestOf(Left))).toBeLessThan(0.005);
  expect(new THREE.Vector3(0, 1, 0).applyQuaternion(Left.boot).y).toBeCloseTo(1, 5);
  expect(Left.ankleAt.clone().sub(Left.hipAt).dot(FORWARD)).toBeGreaterThan(0.3);
  expect(Right.kneeAt.y - GROUND).toBeLessThan(0.11);
  expect(Math.abs(lowestOf(Right))).toBeLessThan(0.005);
  expect(Right.ankleAt.clone().sub(Right.kneeAt).dot(FORWARD)).toBeLessThan(-0.3);
});
test('going down on the knee is smooth', () => {
  let last = pose(0, 1, 0, 0);
  for (let c = 1; c <= 50; c++) {
    const next = pose(c / 50, 1, 0, 0);
    for (const side of ['Left', 'Right'] as const) {
      expect(next[side].kneeAt.distanceTo(last[side].kneeAt), `${side} knee at ${c / 50}`).toBeLessThan(0.05);
      expect(next[side].ankleAt.distanceTo(last[side].ankleAt), `${side} ankle at ${c / 50}`).toBeLessThan(0.05);
    }
    last = next;
  }
});
test.each([-0.25, -0.1, 0.1, 0.25])('on a slope of %s both soles lie on the ground', slope => {
  for (const crouch of [0, 0.5, 1]) {
    const legs = pose(crouch, 1, 0, 0, slope);
    expect(Math.abs(lowestOf(legs.Left, slope)), `left, crouch ${crouch}`).toBeLessThan(HALF_A_SOLE);
    expect(Math.abs(lowestOf(legs.Right, slope)), `right, crouch ${crouch}`).toBeLessThan(HALF_A_SOLE);
  }
});
test('a man who has fallen has no foot in the air', () => {
  const { root, bones, hips, legs } = rig();
  hips.position.y = 0.15;
  hips.rotation.x = -Math.PI / 2; // face down
  bones.LeftLeg.rotation.x = -0.7; // one shin up
  root.updateMatrixWorld(true);
  layLegs(legs, 1, 0, () => GROUND);
  expect(lowestOf(legs.Left)).toBeGreaterThan(0.15);
  layLegs(legs, 1, 1, () => GROUND);
  for (const [side, leg] of Object.entries(legs)) {
    expect(Math.abs(leg.ankleAt.y - GROUND), side).toBeLessThan(BOOT.toe + 0.02);
    expect(leg.hipAt.distanceTo(leg.kneeAt), side).toBeCloseTo(THIGH, 5);
  }
});
