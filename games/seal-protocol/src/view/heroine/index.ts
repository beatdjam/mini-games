// The heroine: a miko of the special exorcism squad with her outfit, hair and rifle, all in one skinned mesh.
import * as THREE from 'three';
import type { Player } from '../../logic/types.ts';
import type { HeroineView } from '../contract.ts';
import { paintAtlas } from './atlas.ts';
import { sewBody } from './body.ts';
import { loadClips } from './clips.ts';
import { sewGear } from './gear.ts';
import { sewHead } from './head.ts';
import { createMaterial } from './material.ts';
import { OUTFITS, type OutfitId } from './outfit.ts';
import { AMMO_COLOR } from './palette.ts';
import { Body } from './pose.ts';
import { MUZZLE_AT, TORCH_AT, sewRifle } from './rifle.ts';
import { bindSkeleton, createRig } from './rig.ts';
import { Sew } from './sew.ts';

const LONGEST = 1 / 30; // s: longer frames are cut into steps, so the springs stay calm
const STEPS = 3;

export async function createHeroine(outfit: OutfitId = 'miko'): Promise<HeroineView> {
  const clips = await loadClips();
  const root = new THREE.Group();
  const rig = createRig(root);
  const sew = new Sew();
  const wear = OUTFITS[outfit];
  sewBody(sew, rig, wear);
  sewHead(sew, rig);
  sewGear(sew, rig, wear.carrier);
  sewRifle(sew, rig);
  const look = createMaterial(paintAtlas());
  const mesh = new THREE.SkinnedMesh(sew.done(), look.material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // its bounds are those of the rest pose
  mesh.bind(bindSkeleton(rig), new THREE.Matrix4());
  root.add(mesh);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(...MUZZLE_AT);
  const torch = new THREE.Object3D();
  torch.position.set(...TORCH_AT);
  rig.gun.bone.add(muzzle, torch);

  const body = new Body(rig, clips, torch);
  const ammo = Object.fromEntries(
    Object.entries(AMMO_COLOR).map(([id, hex]) => [id, new THREE.Color(hex).convertSRGBToLinear()]),
  ) as typeof AMMO_COLOR extends Record<infer K, string> ? Record<K, THREE.Color> : never; // the same keys
  const pose = (p: Player, dt: number): void => {
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.yaw;
    const steps = Math.min(STEPS, Math.max(1, Math.ceil(dt / LONGEST)));
    for (let k = 0; k < steps; k++) body.move(p, Math.min(LONGEST, dt / steps));
    look.ammo.copy(ammo[body.shown.ammo]);
    look.setBlink(body.shown.blink);
    look.setTorch(p.torch ? 1 : 0);
    look.setCharm(body.shown.charm);
    root.updateMatrixWorld(true);
  };
  return {
    root,
    muzzle,
    torch,
    pose,
    update: (g, dt) => pose(g.p, dt),
    on(e) {
      if (e.type === 'shot') body.shot();
    },
  };
}
