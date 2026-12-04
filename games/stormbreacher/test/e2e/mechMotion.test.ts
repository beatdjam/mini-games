import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import * as THREE from 'three';
import { scene } from '@engine/render/index.ts';
import { currentGame, startSortie } from '../../src/app/play.ts';
import { sendToScript } from '../../src/logic/game.ts';
import { boot } from '../../src/app/boot.ts';
import { countProtoDraws } from '../../src/view/mechProtoModel.ts';
import { steps } from './steps.ts';
// loads the language files and boots the page, as the real page does
import '../../src/main.ts';

beforeAll(async () => {
  await page.viewport(1280, 720);
  boot();
});

const key = (type: 'keydown' | 'keyup', code: string) => new KeyboardEvent(type, { code, bubbles: true });

// The sortie's mech is the prototype's rig: a group named 'mech-proto' on bones (view/mechProtoModel.ts).
const protoGroups = (): THREE.Object3D[] => scene.children.filter(child => child.name === 'mech-proto');

function bonesOf(group: THREE.Object3D, pattern: RegExp): THREE.Bone[] {
  const bones: THREE.Bone[] = [];
  group.traverse(object => {
    if ((object as THREE.Bone).isBone === true && pattern.test(object.name)) bones.push(object as THREE.Bone);
  });
  return bones;
}

// The legs' joint angles (rad), the thighs' and shins' turns about x.
const legAngles = (group: THREE.Object3D): number[] => bonesOf(group, /^(thigh|shin)[RL]$/).map(b => b.rotation.x);
const spread = (a: number[], b: number[]): number => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const flames = (group: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  bonesOf(group, /^torso$/)[0].traverse(object => {
    if ((object as THREE.Mesh).isMesh === true && !(object as THREE.SkinnedMesh).isSkinnedMesh)
      found.push(object as THREE.Mesh);
  });
  return found;
};

test('walking in a sortie swings the legs, and standing keeps them still', async () => {
  startSortie();
  steps(1);
  sendToScript(currentGame()!, { kind: 'skip' });
  steps(2);
  const group = protoGroups().reverse()[0];
  const rest = legAngles(group);
  steps(10);
  // standing breathes a few thousandths of a radian and no more
  expect(spread(legAngles(group), rest)).toBeLessThan(0.02);

  window.dispatchEvent(key('keydown', 'KeyW'));
  steps(25);
  expect(spread(legAngles(group), rest)).toBeGreaterThan(0.05);
  const calls = countProtoDraws(group).calls;
  window.dispatchEvent(key('keyup', 'KeyW'));

  // the swing dies away once the mech has stopped, then it stands as before
  steps(60);
  expect(spread(legAngles(group), rest)).toBeLessThan(0.02);
  expect(countProtoDraws(group).calls).toBe(calls);
});

test('the sortie shows the flame while boosting and hides it again, and the main weapon pulls the arm', async () => {
  startSortie();
  steps(1);
  sendToScript(currentGame()!, { kind: 'skip' });
  steps(2);
  const group = protoGroups().reverse()[0];
  expect(flames(group).every(flame => !flame.visible)).toBe(true);
  const base = countProtoDraws(group).calls;

  window.dispatchEvent(key('keydown', 'ShiftLeft'));
  window.dispatchEvent(key('keydown', 'KeyW'));
  steps(30);
  expect(currentGame()!.mech.boosting).toBe(true);
  expect(flames(group).length).toBeGreaterThan(0);
  expect(flames(group).every(flame => flame.visible)).toBe(true);
  expect(countProtoDraws(group).calls).toBe(base + flames(group).length);
  window.dispatchEvent(key('keyup', 'ShiftLeft'));
  window.dispatchEvent(key('keyup', 'KeyW'));
  steps(90);
  expect(flames(group).every(flame => !flame.visible)).toBe(true);
  expect(countProtoDraws(group).calls).toBe(base);

  // the weapon arm's elbow dips while the gun fires (the free arm's does not)
  const elbow = bonesOf(group, /^elbowR$/)[0];
  const free = bonesOf(group, /^elbowL$/)[0];
  const before = elbow.rotation.x;
  window.dispatchEvent(key('keydown', 'KeyJ'));
  steps(4);
  expect(Math.abs(elbow.rotation.x - before)).toBeGreaterThan(0.05);
  expect(free.rotation.x).toBeCloseTo(-0.45, 2);
  window.dispatchEvent(key('keyup', 'KeyJ'));
});
