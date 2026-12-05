// The soft contact shadows (SB-2401): one flat round plate on the ground under the player's mech, the allied mechs, the
// infantry, the enemies, the mid boss and the map's large things. Everything of one kind is one InstancedMesh, so a kind
// with a hundred soldiers still costs one draw. The plate's middle is darkest and its edge fades away (the patch from
// view/puff.ts); three's shadow map is not used. The values come from data/groundShadow.ts. This file only draws: it reads
// the game's state and never writes it.
import * as THREE from 'three';
import { scene } from '@engine/render/index.ts';
import { GROUND_SHADOW_COLOR } from '../data/colors.ts';
import type { EnemyKind } from '../data/enemies.ts';
import { GROUND_SHADOW, type GroundShadowKind } from '../data/groundShadow.ts';
import type { MapDef, PropKind, TargetKind } from '../data/types.ts';
import { MAX_SOLDIERS } from '../logic/crowd.ts';
import { softDiscTexture } from './puff.ts';

const MAX_ALLY_SHADOWS = 16; // the room for the script's allied mechs
const MAX_ENEMY_SHADOWS = 256; // the same room the enemy view builds (view/enemies.ts); 仮
const MAX_WARDEN_SHADOWS = 4; // the room for mid bosses; 仮

export type GroundShadowMeshKind = GroundShadowKind | 'enemy';

// The kinds that follow a moving thing; the other kinds stand where the map put them.
const MOVING_KINDS: readonly GroundShadowMeshKind[] = ['mech', 'ally', 'infantry', 'enemy', 'warden'];

// The large targets and props a shadow is drawn under.
const TARGET_SHADOW: Partial<Record<TargetKind, GroundShadowKind>> = {
  pillbox: 'pillbox',
  gun: 'gun',
  magazine: 'magazine',
};
const PROP_SHADOW: Partial<Record<PropKind, GroundShadowKind>> = {
  fortWall: 'fortWall',
  wreck: 'wreck',
};

export const GROUND_SHADOW_GROUP = 'sbGroundShadow';

// The name of a kind's mesh in the scene, for the tests and the dev screens.
export const groundShadowMeshName = (kind: GroundShadowMeshKind): string => `${GROUND_SHADOW_GROUP}-${kind}`;

export interface GroundShadowView {
  group: THREE.Group;
  meshes: Record<GroundShadowMeshKind, THREE.InstancedMesh>;
}

// A thing the shadow follows: its place and the height of the ground it stands on (m).
export interface ShadowUnit {
  x: number;
  y: number;
  z: number;
}

export interface ShadowEnemy extends ShadowUnit {
  kind: EnemyKind;
}

// What one frame of the sortie puts shadows under. The mech is left out while it is hidden (a cutscene in the boat).
export interface GroundShadowUnits {
  mech: ShadowUnit & { visible: boolean };
  allies: readonly ShadowUnit[];
  soldiers: readonly { x: number; z: number }[];
  enemies: readonly ShadowEnemy[];
}

const kinds = Object.keys(GROUND_SHADOW.radius) as GroundShadowKind[];
const meshKinds: readonly GroundShadowMeshKind[] = [...kinds, 'enemy'];
const place = new THREE.Object3D();

function shadowKindOfTarget(kind: TargetKind): GroundShadowKind | null {
  return TARGET_SHADOW[kind] ?? null;
}

function shadowKindOfProp(kind: PropKind): GroundShadowKind | null {
  return PROP_SHADOW[kind] ?? null;
}

// The places the map puts a static kind at, with the ground height the blob lies on. The enemy mesh follows the game's
// enemies, so it has no static place.
function staticPlaces(kind: GroundShadowMeshKind, map: MapDef): ShadowUnit[] {
  if (kind === 'enemy') return [];
  const places: ShadowUnit[] = [];
  for (const target of map.targets) {
    if (shadowKindOfTarget(target.kind) !== kind) continue;
    places.push({ x: target.x, y: (target.y ?? 0) + GROUND_SHADOW.lift, z: target.z });
  }
  for (const prop of map.props) {
    if (shadowKindOfProp(prop.kind) !== kind) continue;
    places.push({ x: prop.x, y: GROUND_SHADOW.lift, z: prop.z });
  }
  return places;
}

// The most copies a kind may draw: one for the mech, the room the pools make for the moving crowds, and one per static
// thing the map holds (the static set never grows in play).
function capacityOf(kind: GroundShadowMeshKind, map: MapDef): number {
  switch (kind) {
    case 'mech':
      return 1;
    case 'ally':
      return MAX_ALLY_SHADOWS;
    case 'infantry':
      return MAX_SOLDIERS;
    case 'enemy':
      return MAX_ENEMY_SHADOWS;
    case 'warden':
      return MAX_WARDEN_SHADOWS;
    default:
      return Math.max(1, staticPlaces(kind, map).length);
  }
}

function addBlob(mesh: THREE.InstancedMesh, at: ShadowUnit, radius: number): void {
  const index = mesh.count;
  if (index >= mesh.instanceMatrix.count) return;
  place.position.set(at.x, at.y, at.z);
  place.rotation.set(0, 0, 0);
  place.scale.setScalar(radius * 2);
  place.updateMatrix();
  mesh.setMatrixAt(index, place.matrix);
  mesh.count = index + 1;
}

function show(mesh: THREE.InstancedMesh): void {
  mesh.visible = mesh.count > 0;
  if (mesh.count > 0) mesh.instanceMatrix.needsUpdate = true;
}

// Builds one plate per kind into the scene and puts the map's large things on their shadows at once.
export function buildGroundShadow(map: MapDef): GroundShadowView {
  const group = new THREE.Group();
  group.name = GROUND_SHADOW_GROUP;
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const disc = softDiscTexture();
  const material = new THREE.MeshBasicMaterial({
    ...(disc ? { map: disc } : {}),
    color: GROUND_SHADOW_COLOR,
    transparent: true,
    opacity: GROUND_SHADOW.opacity,
    depthWrite: false,
    toneMapped: false,
  });
  const meshes = {} as Record<GroundShadowMeshKind, THREE.InstancedMesh>;
  for (const kind of meshKinds) {
    const mesh = new THREE.InstancedMesh(geometry, material, capacityOf(kind, map));
    mesh.name = groundShadowMeshName(kind);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // the copies move every frame (and the static ones spread far), so a bounding sphere made at the start would cull them
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    if (kind !== 'enemy') {
      for (const at of staticPlaces(kind, map)) addBlob(mesh, at, GROUND_SHADOW.radius[kind]);
    }
    show(mesh);
    meshes[kind] = mesh;
    group.add(mesh);
  }
  scene.add(group);
  return { group, meshes };
}

// Puts every shadow under the thing it belongs to this frame. Call it once a frame, after the units have moved.
export function drawGroundShadow(view: GroundShadowView, units: GroundShadowUnits): void {
  const { meshes } = view;
  for (const kind of MOVING_KINDS) meshes[kind].count = 0;
  if (units.mech.visible) {
    addBlob(meshes.mech, { ...units.mech, y: units.mech.y + GROUND_SHADOW.lift }, GROUND_SHADOW.radius.mech);
  }
  for (const ally of units.allies) {
    addBlob(meshes.ally, { x: ally.x, y: ally.y + GROUND_SHADOW.lift, z: ally.z }, GROUND_SHADOW.radius.ally);
  }
  for (const soldier of units.soldiers) {
    addBlob(meshes.infantry, { x: soldier.x, y: GROUND_SHADOW.lift, z: soldier.z }, GROUND_SHADOW.radius.infantry);
  }
  for (const enemy of units.enemies) {
    const mesh = enemy.kind === 'warden' ? meshes.warden : meshes.enemy;
    addBlob(mesh, { x: enemy.x, y: enemy.y + GROUND_SHADOW.lift, z: enemy.z }, GROUND_SHADOW.radius[enemy.kind]);
  }
  for (const kind of MOVING_KINDS) show(meshes[kind]);
}

// Takes the shadows out of the scene and frees the plate and the patch they share.
export function removeGroundShadowView(view: GroundShadowView): void {
  scene.remove(view.group);
  for (const mesh of Object.values(view.meshes)) mesh.dispose();
  const first = view.meshes.mech;
  first.geometry.dispose();
  const material = first.material;
  if (Array.isArray(material)) material.forEach(item => item.dispose());
  else material.dispose();
}
