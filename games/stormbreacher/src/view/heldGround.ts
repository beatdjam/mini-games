// The ground the allies hold and the front line on it (SB-2322): a pale wash over every secured sector's band, spreading
// from the sea side to the land side as it is secured, and a thin line that follows the infantry's waiting line. Two
// draws: one instanced mesh for the sectors' bands and one flat mesh for the line. It reads GameModel and never writes it;
// the line's in-between z is the view's own.
import * as THREE from 'three';
import { clamp } from '@engine/core/index.ts';
import { scene } from '@engine/render/index.ts';
import { HELD_GROUND_COLOR } from '../data/colors.ts';
import { HELD_GROUND_TUNE } from '../data/heldGround.ts';
import { M1_SECTORS } from '../data/sectors.ts';
import { sectorBand } from '../logic/frontGauge.ts';
import type { GameModel } from '../logic/game.ts';

export const HELD_GROUND_MESH_NAME = 'sb-held-ground';
export const FRONT_LINE_MESH_NAME = 'sb-front-line';

export interface HeldGroundView {
  fills: THREE.InstancedMesh; // one flat piece for each secured sector's band
  front: THREE.Mesh; // the line at the infantry's waiting z
  frontZ: number; // where the line is drawn now, easing toward the waiting line (m)
}

const place = new THREE.Object3D();

// A flat, unit-sized plane lying on the ground. An instance's scale gives it its width and depth.
function groundPlane(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
}

// Builds the wash and the line into the scene, with the line at the waiting line. The arena has no sectors; its parts are
// built too and left hidden by the draw.
export function buildHeldGroundView(game: GameModel): HeldGroundView {
  const fills = new THREE.InstancedMesh(
    groundPlane(),
    new THREE.MeshBasicMaterial({
      color: HELD_GROUND_COLOR.held,
      transparent: true,
      opacity: HELD_GROUND_TUNE.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    M1_SECTORS.length,
  );
  fills.name = HELD_GROUND_MESH_NAME;
  fills.count = 0;
  fills.frustumCulled = false;
  fills.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Under the warned shells' rings and the other ground marks, so those keep the top of the face.
  fills.renderOrder = -2;
  scene.add(fills);

  const width = game.map.bounds.maxX - game.map.bounds.minX;
  const front = new THREE.Mesh(
    groundPlane(),
    new THREE.MeshBasicMaterial({
      color: HELD_GROUND_COLOR.front,
      transparent: true,
      opacity: HELD_GROUND_TUNE.frontOpacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  front.name = FRONT_LINE_MESH_NAME;
  front.scale.set(width, 1, HELD_GROUND_TUNE.frontWidth);
  front.position.y = HELD_GROUND_TUNE.frontLift;
  front.frustumCulled = false;
  front.renderOrder = -1;
  front.visible = false;
  scene.add(front);

  return {
    fills,
    front,
    frontZ: game.battle.crowd.holdZ ?? 0,
  };
}

// Where a sector's wash starts: its sea-side edge, then grows landward with the secured share. A sector not yet secured
// keeps no wash, and one made stable again (or brought back by a checkpoint or a suspend) keeps the full band.
function fillShare(at: number, time: number): number {
  if (at < 0 || HELD_GROUND_TUNE.fillSec <= 0) return 1;
  return clamp((time - at) / HELD_GROUND_TUNE.fillSec, 0, 1);
}

// The line eases toward `to` by at most `step` metres.
function approach(from: number, to: number, step: number): number {
  const gap = to - from;
  if (Math.abs(gap) <= step) return to;
  return from + Math.sign(gap) * step;
}

// Draws the wash over every secured sector's band and moves the front line toward the waiting line. A cutscene draws it
// too, as part of the world.
export function drawHeldGround(view: HeldGroundView, game: GameModel, dt: number): void {
  const sectors = game.sectors;
  if (sectors === null) {
    view.fills.count = 0;
    view.fills.instanceMatrix.needsUpdate = true;
    view.front.visible = false;
    return;
  }
  const { minX, maxX } = game.map.bounds;
  const width = maxX - minX;
  const midX = (minX + maxX) / 2;
  let count = 0;
  for (let i = 0; i < M1_SECTORS.length; i++) {
    const phase = sectors.phase[i];
    if (phase !== 'secured' && phase !== 'counter' && phase !== 'stable') continue;
    const share = fillShare(sectors.securedAt[i], game.time);
    if (share <= 0) continue;
    const band = sectorBand(M1_SECTORS[i]);
    const depth = band.depth * share;
    if (depth <= 0) continue;
    // the sea-side edge stays put and the land-side edge moves inland as the wash spreads
    place.position.set(midX, HELD_GROUND_TUNE.lift, band.seaZ - depth / 2);
    place.scale.set(width, 1, depth);
    place.updateMatrix();
    view.fills.setMatrixAt(count, place.matrix);
    count++;
  }
  view.fills.count = count;
  view.fills.instanceMatrix.needsUpdate = true;

  const target = game.battle.crowd.holdZ;
  if (target !== null) view.frontZ = approach(view.frontZ, target, HELD_GROUND_TUNE.frontLerp * dt);
  view.front.position.set(midX, HELD_GROUND_TUNE.frontLift, view.frontZ);
  view.front.visible = true;
}

// Takes the wash and the line out of the scene.
export function removeHeldGroundView(view: HeldGroundView): void {
  scene.remove(view.fills);
  view.fills.geometry.dispose();
  (view.fills.material as THREE.Material).dispose();
  view.fills.dispose();

  scene.remove(view.front);
  view.front.geometry.dispose();
  (view.front.material as THREE.Material).dispose();
}
