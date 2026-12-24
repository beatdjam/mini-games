// The infantry on screen: a CC0 rigged human (Quaternius) dressed in code, with the arms solved onto a rifle.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import humanUrl from '../../assets/human.glb?url';
import type { Man, Wounded } from '../logic/types.ts';

type Point3 = [number, number, number];
type Soldier = Man | Wounded;
type AnimationName = 'Run' | 'Walk' | 'Idle' | 'Death';

const ANIMATION_NAMES: AnimationName[] = ['Run', 'Walk', 'Idle', 'Death'];
const UP = new THREE.Vector3(0, 1, 0);
const UNIT_SCALE = new THREE.Vector3(1, 1, 1);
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

interface PartOptions {
  rx?: number;
  ry?: number;
  rz?: number;
  c?: number;
  seg?: number;
}

interface Parts {
  helmet: THREE.BufferGeometry;
  pack: THREE.BufferGeometry;
  rifle: THREE.BufferGeometry;
}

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
}

// A box whose corners and long edges are chamfered.
function chamfer(width: number, height: number, depth: number, bevel: number): THREE.BufferGeometry {
  const cut = Math.min(bevel, width * 0.45, height * 0.45, depth * 0.45);
  const vertex = (axis: number, sx: number, sy: number, sz: number): Point3 => {
    if (axis === 0) return [(sx * width) / 2, sy * (height / 2 - cut), sz * (depth / 2 - cut)];
    if (axis === 1) return [sx * (width / 2 - cut), (sy * height) / 2, sz * (depth / 2 - cut)];
    return [sx * (width / 2 - cut), sy * (height / 2 - cut), (sz * depth) / 2];
  };
  const out: number[] = [];
  const triangle = (a: Point3, b: Point3, c: Point3): void => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const middle =
      normal[0] * (a[0] + b[0] + c[0]) + normal[1] * (a[1] + b[1] + c[1]) + normal[2] * (a[2] + b[2] + c[2]);
    if (middle >= 0) out.push(...a, ...b, ...c);
    else out.push(...a, ...c, ...b);
  };
  const quad = (a: Point3, b: Point3, c: Point3, d: Point3): void => {
    triangle(a, b, c);
    triangle(a, c, d);
  };
  for (const s of [-1, 1]) {
    quad(vertex(0, s, -1, -1), vertex(0, s, 1, -1), vertex(0, s, 1, 1), vertex(0, s, -1, 1));
    quad(vertex(1, -1, s, -1), vertex(1, 1, s, -1), vertex(1, 1, s, 1), vertex(1, -1, s, 1));
    quad(vertex(2, -1, -1, s), vertex(2, 1, -1, s), vertex(2, 1, 1, s), vertex(2, -1, 1, s));
    for (const t of [-1, 1]) {
      quad(vertex(0, s, t, -1), vertex(0, s, t, 1), vertex(1, s, t, 1), vertex(1, s, t, -1));
      quad(vertex(0, s, -1, t), vertex(0, s, 1, t), vertex(2, s, 1, t), vertex(2, s, -1, t));
      quad(vertex(1, -1, s, t), vertex(1, 1, s, t), vertex(2, 1, s, t), vertex(2, -1, s, t));
      for (const u of [-1, 1]) triangle(vertex(0, s, t, u), vertex(1, s, t, u), vertex(2, s, t, u));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return geometry;
}

function mergedPart(positions: number[], colors: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Chamfered boxes and cylinders with vertex colours, merged into one solid geometry.
class PartBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];

  add(geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number, options: PartOptions = {}): this {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const euler = new THREE.Euler(options.rx || 0, options.ry || 0, options.rz || 0);
    const quaternion = new THREE.Quaternion().setFromEuler(euler);
    const position = new THREE.Vector3(x, y, z);
    const matrix = new THREE.Matrix4().compose(position, quaternion, UNIT_SCALE);
    flat.applyMatrix4(matrix);
    const converted = new THREE.Color(color).convertSRGBToLinear();
    const array = flat.getAttribute('position').array;
    for (let i = 0; i < array.length; i++) this.positions.push(array[i]);
    for (let i = 0; i < array.length / 3; i++) this.colors.push(converted.r, converted.g, converted.b);
    return this;
  }

  box(
    width: number,
    height: number,
    depth: number,
    color: string,
    x: number,
    y: number,
    z: number,
    options: PartOptions = {},
  ): this {
    return this.add(
      chamfer(width, height, depth, options.c ?? Math.min(width, height, depth) * 0.14),
      color,
      x,
      y,
      z,
      options,
    );
  }

  cyl(
    r1: number,
    r2: number,
    height: number,
    color: string,
    x: number,
    y: number,
    z: number,
    options: PartOptions = {},
  ): this {
    return this.add(new THREE.CylinderGeometry(r1, r2, height, options.seg || 10), color, x, y, z, options);
  }

  solid(): THREE.BufferGeometry {
    return mergedPart(this.positions, this.colors);
  }
}

// Helmet, pack and rifle, in metres.
function buildParts(): Parts {
  const helmet = new PartBuilder()
    .add(new THREE.SphereGeometry(0.196, 16, 9, 0, 6.3, 0, 1.6), '#4b523b', 0, 0, 0)
    .add(new THREE.CylinderGeometry(0.2, 0.236, 0.045, 16), '#40462f', 0, -0.005, 0)
    .solid();
  const pack = new PartBuilder()
    .box(0.34, 0.4, 0.17, '#5a5238', 0, 0, 0, { c: 0.05 })
    .cyl(0.075, 0.075, 0.4, '#6d6a4c', 0, 0.24, 0, { rz: Math.PI / 2, seg: 8 })
    .box(0.13, 0.17, 0.09, '#463f2b', -0.12, -0.07, 0.11, { c: 0.02 })
    .solid();
  const rifle = new PartBuilder()
    .box(0.045, 0.07, 0.5, '#4a2f1d', 0, 0, 0.06, { c: 0.012 })
    .box(0.05, 0.13, 0.27, '#4a2f1d', 0, -0.035, 0.4, { c: 0.015 })
    .cyl(0.013, 0.013, 0.62, '#24282b', 0, 0.026, -0.42, { rx: Math.PI / 2, seg: 6 })
    .box(0.036, 0.05, 0.22, '#24282b', 0, 0.035, 0.12, { c: 0.008 })
    .solid();
  return { helmet, pack, rifle };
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
  parts: Parts,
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
  const pack = new THREE.Mesh(parts.pack, kit);
  const rifle = new THREE.Mesh(parts.rifle, kit);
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
  s.helm.position.copy(firstPoint).add(secondPoint.set(0, 0.19, 0.01).applyQuaternion(workQuaternion));
  s.root.worldToLocal(s.helm.position);
  s.helm.quaternion.copy(s.root.quaternion).invert().multiply(workQuaternion);
  bones.Spine2.getWorldPosition(firstPoint);
  bones.Spine2.getWorldQuaternion(workQuaternion);
  s.pack.position.copy(firstPoint).add(secondPoint.set(0, 0.02, -0.2).applyQuaternion(workQuaternion));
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
  const parts = buildParts();
  const list: SoldierView[] = [];
  for (let i = 0; i < count; i++) {
    const soldier = makeSoldier(gltf.scene, cloth, parts, mats.kit, gltf.animations, i);
    scene.add(soldier.root);
    list.push(soldier);
  }
  return { list, pose: poseSoldier };
}
