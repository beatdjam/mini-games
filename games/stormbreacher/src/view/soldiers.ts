// The infantry on screen: a CC0 rigged human (Quaternius) dressed in code, with the arms solved onto a rifle.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import humanUrl from '../../assets/human.glb?url';
import type { Man, Wounded } from '../logic/types.ts';
import { createSoldierKit, type SoldierKit } from './soldierKit.ts';
import { createSoldierLimbs, type SoldierLimbs } from './soldierLimbs.ts';

type Soldier = Man | Wounded;
type AnimationName = 'Run' | 'Walk' | 'Idle' | 'Death';

const ANIMATION_NAMES: AnimationName[] = ['Run', 'Walk', 'Idle', 'Death'];
const UP = new THREE.Vector3(0, 1, 0);
// where the kit hangs, from the head and the upper spine (m, front is +z)
const HELMET_AT = new THREE.Vector3(0, 0.19, 0.01);
const HELMET_SIZE = 1.3; // the figure's head is larger than the kit's
const CARRIER_AT = new THREE.Vector3(0, -0.02, 0);
const aimQuaternion = new THREE.Quaternion();
const parentQuaternion = new THREE.Quaternion();
const upperPosition = new THREE.Vector3();
const lowerPosition = new THREE.Vector3();
const endPosition = new THREE.Vector3();
const targetDirection = new THREE.Vector3();
const poleDirection = new THREE.Vector3();
const headPoint = new THREE.Vector3();
const firstPoint = new THREE.Vector3();
const secondPoint = new THREE.Vector3();
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();
const polePoint = new THREE.Vector3();
const rifleEuler = new THREE.Euler();
const workQuaternion = new THREE.Quaternion();

export interface SoldierView {
  root: THREE.Group;
  o: THREE.Object3D;
  bones: Record<string, THREE.Bone>;
  helm: THREE.Mesh;
  pack: THREE.Mesh;
  rifle: THREE.Mesh;
  mixer: THREE.AnimationMixer;
  act: Record<AnimationName, THREE.AnimationAction>;
  w: Record<AnimationName, number>;
  cr: number;
  dead: boolean;
  size: number;
}

export interface Squad {
  list: SoldierView[];
  pose(s: SoldierView, man: Soldier, dt: number): void;
  finish(): void; // once a frame, after the last man
}

function findSourceMesh(scene: THREE.Object3D): THREE.SkinnedMesh {
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse(node => {
    if (node instanceof THREE.SkinnedMesh) meshes.push(node);
  });
  const mesh = meshes[meshes.length - 1];
  if (!mesh) throw new Error('no skinned mesh in human.glb');
  return mesh;
}

function scanClone(object: THREE.Object3D): { bones: Record<string, THREE.Bone>; mesh: THREE.SkinnedMesh } {
  const bones: Record<string, THREE.Bone> = {};
  const meshes: THREE.SkinnedMesh[] = [];
  object.traverse(node => {
    if (node instanceof THREE.Bone) bones[node.name] = node;
    if (node instanceof THREE.SkinnedMesh) meshes.push(node);
  });
  const mesh = meshes[meshes.length - 1];
  if (!mesh) throw new Error('no skinned mesh in a soldier');
  return { bones, mesh };
}

function clipOf(animations: THREE.AnimationClip[], name: AnimationName): THREE.AnimationClip {
  const found = animations.find(clip => clip.name === name);
  if (!found) throw new Error(`missing animation: ${name}`);
  return found;
}

function makeCloth(minY: number, height: number): THREE.MeshStandardMaterial {
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.02, skinning: true });
  cloth.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vB;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vB;')
      .replace(
        '#include <color_fragment>',
        `
      float hy=(vB.y-(${minY.toFixed(3)}))/${height.toFixed(3)},ax=abs(vB.x)/${height.toFixed(3)};
      vec3 k=vec3(.07,.066,.038); if(hy<.5)k=vec3(.05,.045,.03); if(hy<.1||(hy<.2&&hy>.17))k=vec3(.022,.018,.014); if(hy>.5&&hy<.535)k=vec3(.03,.022,.014);
      if(hy>.862||ax>.385)k=vec3(.36,.2,.125); if(ax>.17&&ax<.2&&hy>.7)k=vec3(.62,.2,.035);
      diffuseColor.rgb=k*(.8+.4*fract(sin(dot(floor(vB.xy*60./${height.toFixed(3)}),vec2(12.9,78.2)))*43758.5));`,
      );
  };
  return cloth;
}

function makeSoldier(
  source: THREE.Group,
  cloth: THREE.MeshStandardMaterial,
  parts: SoldierKit,
  kit: THREE.Material,
  animations: THREE.AnimationClip[],
  index: number,
): SoldierView {
  const o = SkeletonUtils.clone(source);
  const { bones, mesh } = scanClone(o);
  mesh.material = cloth;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  const root = new THREE.Group();
  root.add(o);
  o.updateMatrixWorld(true);
  const head = bones.HeadTop_End || bones.Head;
  head.getWorldPosition(headPoint);
  const scale = 1.86 / Math.max(0.01, headPoint.y);
  o.scale.multiplyScalar(scale);
  o.rotation.y = Math.PI;
  const helm = new THREE.Mesh(parts.helmet, kit);
  const pack = new THREE.Mesh(parts.carrier, kit);
  const rifle = new THREE.Mesh(parts.rifle, kit);
  helm.scale.setScalar(HELMET_SIZE);
  helm.castShadow = true;
  pack.castShadow = true;
  rifle.castShadow = true;
  root.add(helm, pack, rifle);
  const mixer = new THREE.AnimationMixer(o);
  const act = {} as Record<AnimationName, THREE.AnimationAction>;
  for (const name of ANIMATION_NAMES) {
    act[name] = mixer.clipAction(clipOf(animations, name));
    act[name].play();
    act[name].weight = 0;
  }
  act.Death.setLoop(THREE.LoopOnce, 1);
  act.Death.clampWhenFinished = true;
  act.Run.time = index * 0.09;
  act.Idle.time = index;
  root.visible = false;
  return {
    root,
    o,
    bones,
    helm,
    pack,
    rifle,
    mixer,
    act,
    w: { Run: 0, Walk: 0, Idle: 1, Death: 0 },
    cr: 0,
    dead: false,
    size: 0.96 + ((index * 37) % 9) / 100,
  };
}

function aimBone(bone: THREE.Bone, direction: THREE.Vector3): void {
  bone.parent?.getWorldQuaternion(parentQuaternion);
  aimQuaternion.setFromUnitVectors(UP, direction);
  bone.quaternion.copy(parentQuaternion.invert().multiply(aimQuaternion));
  bone.updateMatrixWorld(true);
}

function solveArm(
  upper: THREE.Bone,
  lower: THREE.Bone,
  end: THREE.Bone,
  target: THREE.Vector3,
  pole: THREE.Vector3,
): void {
  upper.getWorldPosition(upperPosition);
  lower.getWorldPosition(lowerPosition);
  end.getWorldPosition(endPosition);
  const upperLength = upperPosition.distanceTo(lowerPosition);
  const lowerLength = lowerPosition.distanceTo(endPosition);
  targetDirection.copy(target).sub(upperPosition);
  const reach = Math.min(targetDirection.length(), (upperLength + lowerLength) * 0.985);
  targetDirection.normalize();
  const along = (upperLength * upperLength + reach * reach - lowerLength * lowerLength) / (2 * reach);
  const bend = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
  poleDirection.copy(pole).addScaledVector(targetDirection, -pole.dot(targetDirection)).normalize();
  lowerPosition.copy(targetDirection).multiplyScalar(along).addScaledVector(poleDirection, bend);
  endPosition.copy(targetDirection).multiplyScalar(reach).sub(lowerPosition).normalize();
  lowerPosition.normalize();
  aimBone(upper, lowerPosition.clone());
  aimBone(lower, endPosition.clone());
}

const shoulder = new THREE.Vector3();
const middle = new THREE.Vector3();
const end = new THREE.Vector3();
const front = new THREE.Vector3();
const SIDES = ['Left', 'Right'];
// trousers and sleeves along the bones, where the pose has put them
function dressLimbs(s: SoldierView, limbs: SoldierLimbs): void {
  const { bones } = s;
  s.root.updateMatrixWorld(true);
  bones.Hips.getWorldQuaternion(workQuaternion);
  front.set(0, 0, 1).applyQuaternion(workQuaternion);
  for (const side of SIDES) {
    bones[`${side}UpLeg`].getWorldPosition(shoulder);
    bones[`${side}Leg`].getWorldPosition(middle);
    bones[`${side}Foot`].getWorldPosition(end);
    limbs.lay('thigh', shoulder, middle, front);
    limbs.lay('shin', middle, end, front);
    bones[`${side}Arm`].getWorldPosition(shoulder);
    bones[`${side}ForeArm`].getWorldPosition(middle);
    bones[`${side}Hand`].getWorldPosition(end);
    limbs.lay('sleeve', shoulder, middle, front);
    limbs.lay('forearm', middle, end, front);
  }
}

function isWounded(person: Soldier): person is Wounded {
  return 'outside' in person;
}

function standingMan(person: Soldier): Man | null {
  if (isWounded(person)) return null;
  return person.dead ? null : person;
}

function poseSoldier(s: SoldierView, man: Soldier, dt: number): void {
  const lying = isWounded(man);
  const up = standingMan(man);
  const down = up === null;
  const speed = up ? up.speed : 0;
  const targetWeights: Partial<Record<AnimationName, number>> = down
    ? { Death: 1 }
    : speed > 3.4
      ? { Run: 1 }
      : speed > 0.35
        ? { Walk: 1 }
        : { Idle: 1 };
  if (down && !s.dead) {
    s.act.Death.reset().play();
    s.dead = true;
  }
  if (!down) s.dead = false;
  for (const name of ANIMATION_NAMES) {
    s.w[name] += ((targetWeights[name] || 0) - s.w[name]) * Math.min(1, dt * 11);
    s.act[name].weight = s.w[name];
  }
  s.act.Run.timeScale = Math.max(0.8, speed / 6.2) * 0.95;
  s.act.Walk.timeScale = Math.max(0.7, speed / 1.7);
  s.act.Death.timeScale = lying ? 30 : 2.1;
  s.mixer.update(dt);
  s.cr += ((up ? up.crouch : 0) - s.cr) * Math.min(1, dt * 9);
  s.root.position.set(man.x, man.y, man.z);
  s.root.rotation.y = man.yaw;
  s.root.scale.setScalar(s.size);
  const bones = s.bones;
  const crouch = s.cr;
  if (up) {
    // the crouch folds hips, knees and back
    s.o.position.y = -0.4 * crouch * (speed > 0.35 ? 0.62 : 1);
    bones.Spine.rotation.x += 0.42 * crouch;
    bones.Spine1.rotation.x += 0.2 * crouch;
    bones.Neck.rotation.x -= 0.42 * crouch;
    const fold = speed > 0.35 ? 0.55 : 1;
    bones.LeftUpLeg.rotation.x -= 1.05 * crouch * fold;
    bones.RightUpLeg.rotation.x -= 0.75 * crouch * fold;
    bones.LeftLeg.rotation.x += 1.55 * crouch * fold;
    bones.RightLeg.rotation.x += 1.6 * crouch * fold;
    bones.LeftFoot.rotation.x -= 0.4 * crouch * fold;
  } else s.o.position.y = 0;
  s.root.updateMatrixWorld(true);
  forwardDirection.set(-Math.sin(man.yaw), 0, -Math.cos(man.yaw));
  rightDirection.set(-forwardDirection.z, 0, forwardDirection.x);
  bones.Spine2.getWorldPosition(firstPoint);
  const task = isWounded(man) ? null : man.task;
  s.rifle.visible = task !== null && task !== 'fetch';
  if (up) {
    const aiming = up.aiming;
    const lift = aiming ? 0.13 : -0.12;
    const riflePosition = s.rifle.position
      .copy(firstPoint)
      .addScaledVector(forwardDirection, 0.33)
      .addScaledVector(rightDirection, aiming ? 0.1 : 0.03);
    riflePosition.y += lift;
    rifleEuler.set(aiming ? 0 : -0.45, man.yaw + (aiming ? 0 : 0.55), 0, 'YXZ');
    workQuaternion.setFromEuler(rifleEuler);
    s.rifle.quaternion.copy(workQuaternion);
    s.root.worldToLocal(s.rifle.position);
    s.rifle.quaternion.premultiply(workQuaternion.copy(s.root.quaternion).invert());
    s.rifle.updateMatrixWorld(true);
    firstPoint.set(0, -0.05, 0.28).applyMatrix4(s.rifle.matrixWorld);
    secondPoint.set(0, -0.02, -0.16).applyMatrix4(s.rifle.matrixWorld);
    polePoint.copy(rightDirection).multiplyScalar(0.7).setY(-0.9);
    solveArm(bones.RightArm, bones.RightForeArm, bones.RightHand, firstPoint, polePoint);
    polePoint.copy(rightDirection).multiplyScalar(-0.5).setY(-1);
    solveArm(bones.LeftArm, bones.LeftForeArm, bones.LeftHand, secondPoint, polePoint);
  } else {
    s.rifle.position.set(0.5, 0.05, -0.3);
    s.rifle.rotation.set(0, 0.7, 1.4);
  }
  bones.Head.getWorldPosition(firstPoint);
  bones.Head.getWorldQuaternion(workQuaternion);
  s.helm.position.copy(firstPoint).add(secondPoint.copy(HELMET_AT).applyQuaternion(workQuaternion));
  s.root.worldToLocal(s.helm.position);
  s.helm.quaternion.copy(s.root.quaternion).invert().multiply(workQuaternion);
  bones.Spine2.getWorldPosition(firstPoint);
  bones.Spine2.getWorldQuaternion(workQuaternion);
  s.pack.position.copy(firstPoint).add(secondPoint.copy(CARRIER_AT).applyQuaternion(workQuaternion));
  s.root.worldToLocal(s.pack.position);
  s.pack.quaternion.copy(s.root.quaternion).invert().multiply(workQuaternion);
}

export async function loadSoldiers(scene: THREE.Scene, mats: { kit: THREE.Material }, count: number): Promise<Squad> {
  const gltf = await new GLTFLoader().loadAsync(humanUrl);
  const source = findSourceMesh(gltf.scene);
  source.geometry.computeBoundingBox();
  const bounds = source.geometry.boundingBox;
  if (!bounds) throw new Error('human.glb has no bounding box');
  const minY = bounds.min.y;
  const height = bounds.max.y - bounds.min.y;
  const cloth = makeCloth(minY, height);
  const parts = createSoldierKit();
  const limbs = createSoldierLimbs(scene, mats.kit, count);
  const list: SoldierView[] = [];
  for (let i = 0; i < count; i++) {
    const soldier = makeSoldier(gltf.scene, cloth, parts, mats.kit, gltf.animations, i);
    scene.add(soldier.root);
    list.push(soldier);
  }
  return {
    list,
    pose(s, man, dt) {
      poseSoldier(s, man, dt);
      dressLimbs(s, limbs);
    },
    finish: limbs.finish,
  };
}
