// The shapes #view-fx's battle draws: one instanced mesh per kind of thing (the droids' bodies, heads and lit parts,
// the smoke puffs, the tracers) and the cross-shaped planes. Made once at the size the tune asks for; battle/index.ts
// moves them.
import * as THREE from 'three';
import type { DroidDetail } from '../../data/droids.ts';
import { MAX_SOLDIERS } from '../../logic/crowd.ts';
import { craterGeometry } from '../craterModel.ts';
import { buildDroidGeometries } from '../droidModel.ts';
import type { DroidMeshes } from '../droidPose.ts';
import { softDiscTexture } from '../puff.ts';
import { surfaceMaterial } from '../surfaces.ts';

export const SMOKE_MESH_NAME = 'sb-battle-smoke';

const TRACER = { length: 6, width: 0.075 } as const; // a tracer's size (m)
const TRACER_COLOR = 0xffd27a; // the tracers' line
export const MAX_TRACERS = 240; // the most tracers drawn at once

const PLANE_BODY = { w: 0.9, h: 0.9, d: 6 } as const; // a plane's body (m)
const PLANE_WING = { w: 7, h: 0.16, d: 1.3 } as const; // its wing (m)
const PLANE_COLOR = 0x4b5157; // a plane's colour

const CRATER_WATER = 0x394a4f; // the water standing in some holes

export const CRATER_RISE_CAP = 1; // provisional: the most a hole's height grows with its radius (a big hole's crest stops rising)
export const CRATER_WATER_SHARE = 0.7; // provisional: the water's radius against the dark floor's
export const CRATER_WATER_LIFT = 0.003; // provisional: how far above the floor the water sits (m, model units)

export interface CraterMeshes {
  bowl: THREE.InstancedMesh;
  water: THREE.InstancedMesh;
}

// The infantry droids: the body and the head, each one instanced mesh with the painted part and the lit part as its two
// material groups. The landing's riders and the single droid use the close form (`near`); the beach builds both forms and
// each soldier takes one or the other (SB-2085). The far form's meshes are named with a `-far` suffix.
export function soldierMeshes(capacity = MAX_SOLDIERS, detail: DroidDetail = 'near'): DroidMeshes {
  const geometries = buildDroidGeometries(detail);
  const materials = [
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }),
  ];
  const bodies = new THREE.InstancedMesh(geometries.body, materials, capacity);
  const heads = new THREE.InstancedMesh(geometries.head, materials, capacity);
  bodies.name = detail === 'near' ? 'sb-battle-bodies' : 'sb-battle-bodies-far';
  heads.name = detail === 'near' ? 'sb-battle-heads' : 'sb-battle-heads-far';
  for (const mesh of [bodies, heads]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
  }
  return { bodies, heads };
}

const SMOKE_OPACITY = 0.5; // the smoke is see-through, so the puffs stack and what lies behind still reads

// The smoke: camera-facing plates of one size with the soft round patch (view/puff.ts), scaled per puff (their colour
// comes from instanceColor). Drawn like the air's smoke (view/atmosphere.ts): see-through and writing no depth.
export function smokeMesh(size: number): THREE.InstancedMesh {
  const capacity = Math.max(1, size);
  const disc = softDiscTexture();
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      ...(disc ? { map: disc } : {}),
      color: 0xffffff,
      transparent: true,
      opacity: SMOKE_OPACITY,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    capacity,
  );
  mesh.name = SMOKE_MESH_NAME;
  // make instanceColor before the first draw: three r128 creates it in setColorAt
  const color = new THREE.Color(0xffffff);
  for (let i = 0; i < capacity; i++) mesh.setColorAt(i, color);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

export function tracerMesh(): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(TRACER.width, TRACER.width, TRACER.length),
    new THREE.MeshBasicMaterial({ color: TRACER_COLOR }),
    MAX_TRACERS,
  );
  mesh.name = 'sb-battle-tracers'; // the e2e reads how many are drawn
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

// A plane is a body and a wing crossed at the middle; the group turns it along its crossing.
export function planeGroup(): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ color: PLANE_COLOR });
  const body = new THREE.Mesh(new THREE.BoxGeometry(PLANE_BODY.w, PLANE_BODY.h, PLANE_BODY.d), material);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(PLANE_WING.w, PLANE_WING.h, PLANE_WING.d), material);
  group.add(body, wing);
  return group;
}

// The shell holes: the same bowl the hand map draws (view/craterModel.ts), scaled to each hole's radius, and, in some
// holes, water lying inside the dark floor. Each is one instanced mesh.
export function craterMeshes(capacity: number): CraterMeshes {
  // The sand material is shared with the hand map's craters, which carry an instance colour; the battle's bowl carries
  // none, so it takes a copy (sharing the sand picture) and gets a program of its own. The copy is the battle's, so the
  // battle frees it; the picture stays shared.
  const bowlMaterial = surfaceMaterial('sand').clone();
  bowlMaterial.userData.shared = false;
  const bowl = new THREE.InstancedMesh(craterGeometry(), bowlMaterial, Math.max(1, capacity));
  bowl.name = 'sb-battle-craters';
  const water = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({
      color: CRATER_WATER,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    Math.max(1, capacity),
  );
  water.name = 'sb-battle-crater-water';
  for (const mesh of [bowl, water]) {
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
  }
  return { bowl, water };
}
