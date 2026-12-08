import { expect, test } from 'vitest';
import * as THREE from 'three';
import {
  followQuarter,
  groundPoint,
  quarterPose,
  quarterPoseFromCutscene,
  quarterTuneFrom,
  type QuarterPose,
  type QuarterTune,
} from '../src/render/quarterCamera.ts';

// The values a game would pass in. The numbers only set the tests' expectations.
const TUNE: QuarterTune = {
  azimuth: Math.PI / 4,
  height: 25,
  back: 20,
  lead: 3.75,
  lookHeight: 1.2,
  fov: 58,
  lag: 0.23,
  zoomScale: 1.4,
  zoomRange: 90,
  zoomLag: 0.6,
};

const TARGET = { x: 0, y: 0, z: 0 };

// The camera the view would draw from a pose.
function cameraOf(pose: QuarterPose): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(TUNE.fov, 16 / 9, 0.1, 1000);
  cam.position.copy(pose.pos);
  cam.lookAt(pose.look);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
}

const screenOf = (cam: THREE.PerspectiveCamera, x: number, y: number, z: number): THREE.Vector3 =>
  new THREE.Vector3(x, y, z).project(cam);

test('the screen shows up-right along the tune azimuth and +x right-down', () => {
  const cam = cameraOf(quarterPose(TARGET, TUNE));
  const target = screenOf(cam, TARGET.x, TARGET.y, TARGET.z);
  // the way the target faces at yaw 0 (-z) is up and to the right of the target
  const ahead = screenOf(cam, TARGET.x, TARGET.y, TARGET.z - 10);
  expect(ahead.x).toBeGreaterThan(target.x);
  expect(ahead.y).toBeGreaterThan(target.y);
  // the target's right (+x) is right and below it, which fixes the 45 degree azimuth
  const right = screenOf(cam, TARGET.x + 10, TARGET.y, TARGET.z);
  expect(right.x).toBeGreaterThan(target.x);
  expect(right.y).toBeLessThan(target.y);
});

test('quarterPose puts the look point and the camera where the tune asks', () => {
  const target = { x: 3, y: 2, z: -4 };
  const pose = quarterPose(target, TUNE);
  const upX = -Math.sin(TUNE.azimuth);
  const upZ = -Math.cos(TUNE.azimuth);
  // the look point leads the target by `lead` toward the screen's top and sits `lookHeight` above its feet
  expect(pose.look.x).toBeCloseTo(target.x + upX * TUNE.lead, 9);
  expect(pose.look.y).toBeCloseTo(target.y + TUNE.lookHeight, 9);
  expect(pose.look.z).toBeCloseTo(target.z + upZ * TUNE.lead, 9);
  // the camera sits `height` above the look point and `back` toward the screen's bottom
  expect(pose.pos.y).toBeCloseTo(pose.look.y + TUNE.height, 9);
  expect(pose.pos.x).toBeCloseTo(pose.look.x - upX * TUNE.back, 9);
  expect(pose.pos.z).toBeCloseTo(pose.look.z - upZ * TUNE.back, 9);
});

test('followQuarter takes the pose whole with no previous frame', () => {
  const pose = quarterPose(TARGET, TUNE);
  const next = followQuarter(null, pose, 1 / 60, TUNE);
  expect(next.pos.equals(pose.pos)).toBe(true);
  expect(next.look.equals(pose.look)).toBe(true);
  expect(next.pos).not.toBe(pose.pos);
  expect(next.look).not.toBe(pose.look);
});

test('followQuarter leaves exp(-1) of the step after one lag', () => {
  const prev: QuarterPose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const pose: QuarterPose = { pos: new THREE.Vector3(10, 20, 30), look: new THREE.Vector3(20, 30, 40) };
  const result = followQuarter(prev, pose, TUNE.lag, TUNE);
  const remaining = 1 - (result.pos.x - prev.pos.x) / (pose.pos.x - prev.pos.x);
  expect(remaining).toBeCloseTo(Math.exp(-1), 9);
  expect(pose.pos.x - result.pos.x).toBeCloseTo(10 * Math.exp(-1), 9);
  expect(pose.look.x - result.look.x).toBeCloseTo(20 * Math.exp(-1), 9);
});

test('followQuarter with lag 0 takes the pose whole', () => {
  const prev: QuarterPose = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const pose = quarterPose(TARGET, TUNE);
  const result = followQuarter(prev, pose, 1 / 60, { ...TUNE, lag: 0 });
  expect(result.pos.equals(pose.pos)).toBe(true);
  expect(result.look.equals(pose.look)).toBe(true);
  expect(result.pos).not.toBe(pose.pos);
});

test('followQuarter eases from a cutscene pose into the quarter pose', () => {
  // the landing's last key: the third-person pose behind the target
  const from: QuarterPose = { pos: new THREE.Vector3(2.15, 6.2, 8.6), look: new THREE.Vector3(2.15, 4.7, 0) };
  const target = quarterPose(TARGET, TUNE);
  const next = followQuarter(from, target, 1 / 60, TUNE);
  const moved = next.pos.distanceTo(from.pos);
  const whole = target.pos.distanceTo(from.pos);
  // the first controlled frame moves toward the quarter pose instead of jumping to it
  expect(moved).toBeGreaterThan(0);
  expect(moved).toBeLessThan(whole);
  expect(next.pos.distanceTo(target.pos)).toBeLessThan(whole);
});

test('the quarter camera starts from the pose a cutscene showed', () => {
  const shown = { pos: [2.15, 6.2, 8.6] as const, look: [2.15, 4.7, 0] as const };
  const pose = quarterPoseFromCutscene(shown);
  expect(pose.pos.toArray()).toEqual([2.15, 6.2, 8.6]);
  expect(pose.look.toArray()).toEqual([2.15, 4.7, 0]);
});

test('the top cursor meets the plane at the target feet within 0.1m', () => {
  const pose = quarterPose(TARGET, TUNE);
  const cam = cameraOf(pose);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 1), cam);
  const hit = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TARGET.y);
  expect(ray.ray.intersectPlane(plane, hit)).not.toBeNull();
  const at = groundPoint(pose, TUNE.fov, 16 / 9, { x: 0, y: 1 }, TARGET.y);
  expect(at).not.toBeNull();
  expect(Math.hypot(at!.x - hit.x, at!.z - hit.z)).toBeLessThan(0.1);
});

test('quarterTuneFrom overrides a value and ignores a bad one or an unknown name', () => {
  const tuned = quarterTuneFrom(new URLSearchParams('q.height=30'), TUNE);
  expect(tuned.height).toBe(30);
  expect(tuned.back).toBe(TUNE.back);
  expect(TUNE.height).toBe(25); // the table itself is not changed
  const ignored = quarterTuneFrom(new URLSearchParams('q.height=abc&q.unknown=1'), TUNE);
  expect(ignored).toEqual(TUNE);
});

test('quarterTuneFrom ignores values outside their range', () => {
  const ignored = quarterTuneFrom(new URLSearchParams('q.fov=0&q.height=-1&q.back=-2&q.lag=-3'), TUNE);
  expect(ignored).toEqual(TUNE);
  const wide = quarterTuneFrom(new URLSearchParams('q.fov=180'), TUNE);
  expect(wide).toEqual(TUNE);
  // the edges themselves are kept
  expect(quarterTuneFrom(new URLSearchParams('q.fov=1&q.height=0&q.back=0&q.lag=0'), TUNE)).toEqual({
    ...TUNE,
    fov: 1,
    height: 0,
    back: 0,
    lag: 0,
  });
});

test('quarterTuneFrom keeps the zoom values inside their range', () => {
  const ignored = quarterTuneFrom(new URLSearchParams('q.zoomScale=0.5&q.zoomRange=-1&q.zoomLag=-1'), TUNE);
  expect(ignored).toEqual(TUNE);
  expect(quarterTuneFrom(new URLSearchParams('q.zoomScale=2'), TUNE).zoomScale).toBe(2);
  expect(quarterTuneFrom(new URLSearchParams('q.zoomRange=0&q.zoomLag=0'), TUNE)).toEqual({
    ...TUNE,
    zoomRange: 0,
    zoomLag: 0,
  });
});

test('groundPoint finds the look point under the middle of the screen', () => {
  const pose = quarterPose(TARGET, TUNE);
  const at = groundPoint(pose, TUNE.fov, 16 / 9, { x: 0, y: 0 }, pose.look.y);
  expect(at).not.toBeNull();
  expect(Math.abs(at!.x - pose.look.x)).toBeLessThan(0.01);
  expect(Math.abs(at!.z - pose.look.z)).toBeLessThan(0.01);
});

test('the top of the screen is farther ahead than its middle', () => {
  const pose = quarterPose(TARGET, TUNE);
  const middle = groundPoint(pose, TUNE.fov, 16 / 9, { x: 0, y: 0 }, pose.look.y)!;
  const top = groundPoint(pose, TUNE.fov, 16 / 9, { x: 0, y: 1 }, pose.look.y)!;
  // azimuth pi/4: the screen's top runs toward -x and -z, so the top point lies farther ahead (smaller z)
  expect(top.z).toBeLessThan(middle.z);
  expect(top.x).toBeLessThan(middle.x);
});

test('the right of the screen finds a point to the target right', () => {
  const pose = quarterPose(TARGET, TUNE);
  const middle = groundPoint(pose, TUNE.fov, 16 / 9, { x: 0, y: 0 }, pose.look.y)!;
  const right = groundPoint(pose, TUNE.fov, 16 / 9, { x: 1, y: 0 }, pose.look.y)!;
  // +x is the target's right at yaw 0, and it is right and down the screen at azimuth pi/4
  expect(right.x).toBeGreaterThan(middle.x);
});

test('groundPoint gives null when the top of the screen looks above the horizon', () => {
  const pose = quarterPose(TARGET, TUNE);
  // a wide enough fov lifts the top edge of the screen above level
  expect(groundPoint(pose, 150, 16 / 9, { x: 0, y: 1 }, 0)).toBeNull();
});
