// The show of the mid boss's stage going up (SB-2341): in the second stage its shoulder mounts open and a puff of smoke
// comes from each, and in the third stage the front plate comes off and its pieces fly away from the body. The view only
// hears the frame's `wardenStage` and moves what it drew; it never writes the game. The plates are one InstancedMesh, so
// the whole show costs one draw while it runs and nothing when it is over.
import * as THREE from 'three';
import { createRng, type Rng } from '@engine/core/index.ts';
import { scene } from '@engine/render/index.ts';
import { WARDEN_STAGE_FX } from '../data/warden.ts';
import { freeSlot, spawnSmoke } from './boom.ts';

const FRAGMENT_SEED = 0x2341f00d; // the plates' spread is a fixed sequence, so the game's own random stream stays untouched
export const WARDEN_STAGE_MESH_NAME = 'sb-warden-stage-plates';

interface FragmentSlot {
  live: boolean;
  age: number;
  x: number;
  y: number;
  z: number;
  foot: number; // the ground the plate was thrown over (m)
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
}

export interface WardenStageView {
  plates: THREE.InstancedMesh;
  fragments: FragmentSlot[];
  next: number; // the plate a new one takes first
  rng: Rng;
}

function emptyFragment(): FragmentSlot {
  return {
    live: false,
    age: 0,
    x: 0,
    y: 0,
    z: 0,
    foot: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinX: 0,
    spinY: 0,
    spinZ: 0,
  };
}

export function buildWardenStageView(): WardenStageView {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ color: WARDEN_STAGE_FX.fragment.color });
  const plates = new THREE.InstancedMesh(geometry, material, WARDEN_STAGE_FX.fragment.count);
  plates.name = WARDEN_STAGE_MESH_NAME;
  plates.count = 0;
  plates.visible = false;
  plates.frustumCulled = false;
  scene.add(plates);
  return {
    plates,
    fragments: Array.from({ length: WARDEN_STAGE_FX.fragment.count }, emptyFragment),
    next: 0,
    rng: createRng(FRAGMENT_SEED),
  };
}

// Starts the show of one stage at the boss's place (m). `yaw` is the boss's own, so the shoulders are on its two sides.
export function spawnWardenStage(
  view: WardenStageView,
  stage: 2 | 3,
  foot: number,
  x: number,
  z: number,
  yaw: number,
): void {
  const fx = WARDEN_STAGE_FX;
  if (stage === 2) {
    // the vents sit either side of its middle: the right is a quarter turn from its front
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    for (const side of [-1, 1]) {
      spawnSmoke(
        x + rightX * side * fx.shoulderSide,
        foot + fx.shoulderLift,
        z + rightZ * side * fx.shoulderSide,
        fx.shoulderSmoke,
      );
    }
    return;
  }
  // the third stage throws the front plate's pieces out and up; each one falls back to the ground and goes
  const piece = fx.fragment;
  for (let i = 0; i < piece.count; i++) {
    const at = freeSlot(view.fragments, view.next);
    view.next = (at + 1) % view.fragments.length;
    const slot = view.fragments[at];
    const angle = view.rng.next() * Math.PI * 2;
    const reach = piece.spread * view.rng.next();
    const speed = piece.speed * (0.6 + 0.6 * view.rng.next());
    slot.live = true;
    slot.age = 0;
    slot.x = x + Math.cos(angle) * reach;
    slot.y = foot + piece.lift;
    slot.z = z + Math.sin(angle) * reach;
    slot.foot = foot;
    slot.vx = Math.cos(angle) * speed;
    slot.vy = piece.up * (0.6 + 0.6 * view.rng.next());
    slot.vz = Math.sin(angle) * speed;
    slot.spinX = (view.rng.next() * 2 - 1) * piece.spin;
    slot.spinY = (view.rng.next() * 2 - 1) * piece.spin;
    slot.spinZ = (view.rng.next() * 2 - 1) * piece.spin;
  }
}

const place = new THREE.Object3D();

// Moves the plates on by a frame and writes what is left into the mesh. Must run after the frame's events are read.
export function drawWardenStage(view: WardenStageView, dt: number): void {
  const piece = WARDEN_STAGE_FX.fragment;
  const span = Math.max(0, dt);
  let count = 0;
  for (const slot of view.fragments) {
    if (!slot.live) continue;
    slot.age += span;
    slot.vy -= piece.gravity * span;
    slot.x += slot.vx * span;
    slot.y += slot.vy * span;
    slot.z += slot.vz * span;
    // a plate that meets the ground or outlives its seconds is gone
    if (slot.age >= piece.life || slot.y <= slot.foot) {
      slot.live = false;
      continue;
    }
    place.position.set(slot.x, slot.y, slot.z);
    place.rotation.set(slot.age * slot.spinX, slot.age * slot.spinY, slot.age * slot.spinZ);
    place.scale.set(piece.size, piece.thickness, piece.size);
    place.updateMatrix();
    view.plates.setMatrixAt(count, place.matrix);
    count++;
  }
  view.plates.count = count;
  view.plates.visible = count > 0;
  if (count > 0) view.plates.instanceMatrix.needsUpdate = true;
}

export function removeWardenStageView(view: WardenStageView): void {
  scene.remove(view.plates);
  view.plates.geometry.dispose();
  (view.plates.material as THREE.Material).dispose();
  view.plates.dispose();
}
