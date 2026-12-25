// Reads the moves of the CC0 rigged human (Quaternius) once at the start, fitted to the heroine's legs, into plain
// tables: how the hips, the back, the arms and the feet go through a walk, a run and a fall. The model itself is not shown.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import humanUrl from '../../../assets/human.glb?url';
import { clamp } from './maths.ts';
import { SHIN, THIGH } from './rig.ts';

const FRAMES = 64;
export const TURNS = [
  'Hips',
  'Spine2',
  'Head',
  'LeftArm',
  'RightArm',
  'LeftForeArm',
  'RightForeArm',
  'LeftFoot',
  'RightFoot',
] as const;
export type Turn = (typeof TURNS)[number];
const POINTS = ['Hips', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'] as const;
type Point = (typeof POINTS)[number];

export class Clip {
  stride = 0; // m the feet go in one cycle, for a clip of steps
  // `turns` are turns away from the rest pose; `points` are places from the ground under her (the hips: from their rest)
  constructor(
    readonly seconds: number,
    private readonly turns: Record<Turn, THREE.Quaternion[]>,
    private readonly points: Record<Point, THREE.Vector3[]>,
    private readonly loop: boolean,
  ) {}

  private at(phase: number): [number, number, number] {
    const f = this.loop ? (phase - Math.floor(phase)) * FRAMES : clamp(phase) * FRAMES;
    const i = Math.min(FRAMES - 1, Math.floor(f));
    return [i, i + 1, f - i];
  }
  turn(name: Turn, phase: number, out: THREE.Quaternion): THREE.Quaternion {
    const [i, j, f] = this.at(phase);
    return out.copy(this.turns[name][i]).slerp(this.turns[name][j], f);
  }
  point(name: Point, phase: number, out: THREE.Vector3): THREE.Vector3 {
    const [i, j, f] = this.at(phase);
    return out.copy(this.points[name][i]).lerp(this.points[name][j], f);
  }
  // the ground the planted foot covers, turned into the length of a whole cycle
  measure(): void {
    let gone = 0;
    let time = 0;
    for (const foot of ['LeftFoot', 'RightFoot'] as const) {
      const track = this.points[foot];
      const low = Math.min(...track.map(p => p.y));
      for (let i = 0; i < FRAMES; i++) {
        const dz = track[i + 1].z - track[i].z;
        if (track[i].y > low + 0.012 || dz <= 0) continue;
        gone += dz;
        time++;
      }
    }
    this.stride = (gone / Math.max(1, time)) * FRAMES;
  }
}
export interface Clips {
  walk: Clip;
  run: Clip;
  fall: Clip;
}

export async function loadClips(): Promise<Clips> {
  const gltf = await new GLTFLoader().loadAsync(humanUrl);
  const model = gltf.scene;
  const bones: Record<string, THREE.Object3D> = {};
  model.traverse(node => (bones[node.name] = node));
  model.rotation.y = Math.PI; // it looks to +z, she to -z
  model.updateMatrixWorld(true);
  const place = (name: string) => new THREE.Vector3().setFromMatrixPosition(bones[name].matrixWorld);
  const leg = place('LeftUpLeg').distanceTo(place('LeftLeg')) + place('LeftLeg').distanceTo(place('LeftFoot'));
  model.scale.multiplyScalar((THIGH + SHIN) / leg);
  model.updateMatrixWorld(true);

  const matrixPosition = new THREE.Vector3();
  const matrixScale = new THREE.Vector3();
  const turnNow = (name: string) => {
    const q = new THREE.Quaternion();
    bones[name].matrixWorld.decompose(matrixPosition, q, matrixScale);
    return q;
  };
  const restTurn = Object.fromEntries(TURNS.map(name => [name, turnNow(name).invert()]));
  const hipsRest = place('Hips');
  const mixer = new THREE.AnimationMixer(model);
  const bake = (name: string, loop: boolean): Clip => {
    const clip = gltf.animations.find(c => c.name === name);
    if (!clip) throw new Error(`human.glb has no ${name}`);
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.reset().play();
    const turns = Object.fromEntries(TURNS.map(t => [t, [] as THREE.Quaternion[]])) as Record<Turn, THREE.Quaternion[]>;
    const points = Object.fromEntries(POINTS.map(p => [p, [] as THREE.Vector3[]])) as Record<Point, THREE.Vector3[]>;
    for (let i = 0; i <= FRAMES; i++) {
      action.time = (i / FRAMES) * clip.duration * 0.9999;
      mixer.update(0);
      model.updateMatrixWorld(true);
      for (const t of TURNS) {
        const q = turnNow(t).multiply(restTurn[t]);
        const before = turns[t][i - 1];
        if (before && before.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        turns[t].push(q);
      }
      for (const p of POINTS) points[p].push(p === 'Hips' ? place(p).sub(hipsRest) : place(p));
    }
    const made = new Clip(clip.duration, turns, points, loop);
    if (loop) made.measure();
    return made;
  };
  return { walk: bake('Walk', true), run: bake('Run', true), fall: bake('Death', false) };
}
