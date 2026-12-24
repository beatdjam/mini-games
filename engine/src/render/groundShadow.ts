// Soft contact shadows: one flat round plate on the ground under each thing that casts one. Everything of one kind is
// one InstancedMesh, so a kind with a hundred units still costs one draw. The plate's middle is darkest and its edge
// fades away; three's shadow map is not used. The look, the sizes and the places come from the game as a definition.
import * as THREE from 'three';
import { scene } from './render.ts';

// A plate on the ground: its place, the height of the ground under it (m) and its radius (m).
export interface GroundShadowSpot {
  x: number;
  y: number;
  z: number;
  radius: number;
}

// What the shadows look like, and which kinds of things have one. A kind is any name the game gives.
export interface GroundShadowDef<K extends string = string> {
  name: string; // the group's name in the scene, and the start of each mesh's name
  kinds: readonly K[]; // every kind, in the order its mesh goes into the group
  moving: readonly K[]; // the kinds that follow a moving thing; the other kinds stand where they were put
  opacity: number; // the blob's middle opacity (0 draws none)
  lift: number; // how high the plate lies above the ground it touches (m)
  color: THREE.Color | string | number; // the plate's tint
  disc?: THREE.Texture | null; // the soft round patch; without one the plate is a flat tint
  capacity: (kind: K) => number; // the most copies a kind may draw
  staticSpots?: (kind: K) => readonly GroundShadowSpot[]; // where a kind that never moves stands
}

export interface GroundShadowView<K extends string = string> {
  group: THREE.Group;
  meshes: Record<K, THREE.InstancedMesh>;
  def: GroundShadowDef<K>;
}

// The name of a kind's mesh in the scene, for the dev screens and the tests.
export const groundShadowMeshName = (name: string, kind: string): string => `${name}-${kind}`;

const place = new THREE.Object3D();

function addBlob(mesh: THREE.InstancedMesh, at: GroundShadowSpot, lift: number): void {
  const index = mesh.count;
  if (index >= mesh.instanceMatrix.count) return;
  place.position.set(at.x, at.y + lift, at.z);
  place.rotation.set(0, 0, 0);
  place.scale.setScalar(at.radius * 2);
  place.updateMatrix();
  mesh.setMatrixAt(index, place.matrix);
  mesh.count = index + 1;
}

function show(mesh: THREE.InstancedMesh): void {
  mesh.visible = mesh.count > 0;
  if (mesh.count > 0) mesh.instanceMatrix.needsUpdate = true;
}

// Builds one plate per kind into the scene and puts each static kind on its shadows at once.
export function buildGroundShadow<K extends string>(def: GroundShadowDef<K>): GroundShadowView<K> {
  const group = new THREE.Group();
  group.name = def.name;
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    ...(def.disc ? { map: def.disc } : {}),
    color: def.color,
    transparent: true,
    opacity: def.opacity,
    depthWrite: false,
    toneMapped: false,
  });
  const meshes = {} as Record<K, THREE.InstancedMesh>;
  for (const kind of def.kinds) {
    const mesh = new THREE.InstancedMesh(geometry, material, def.capacity(kind));
    mesh.name = groundShadowMeshName(def.name, kind);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // the copies move every frame (and the static ones spread far), so a bounding sphere made at the start would cull them
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    if (!def.moving.includes(kind)) {
      for (const at of def.staticSpots?.(kind) ?? []) addBlob(mesh, at, def.lift);
    }
    show(mesh);
    meshes[kind] = mesh;
    group.add(mesh);
  }
  scene.add(group);
  return { group, meshes, def };
}

// Puts every moving shadow under the thing it belongs to this frame. Call it once a frame, after the units have moved.
// The spots of a kind that is left out stay empty for this frame.
export function drawGroundShadow<K extends string>(
  view: GroundShadowView<K>,
  spots: Partial<Record<K, readonly GroundShadowSpot[]>>,
): void {
  const { def, meshes } = view;
  for (const kind of def.moving) meshes[kind].count = 0;
  for (const kind of def.moving) {
    for (const at of spots[kind] ?? []) addBlob(meshes[kind], at, def.lift);
  }
  for (const kind of def.moving) show(meshes[kind]);
}

// Takes the shadows out of the scene and frees the plate and the material they share. The patch (def.disc) is the
// game's: it is not freed here.
export function removeGroundShadowView<K extends string>(view: GroundShadowView<K>): void {
  scene.remove(view.group);
  for (const mesh of Object.values<THREE.InstancedMesh>(view.meshes)) mesh.dispose();
  const first = Object.values<THREE.InstancedMesh>(view.meshes)[0];
  if (!first) return;
  first.geometry.dispose();
  const material = first.material;
  if (Array.isArray(material)) material.forEach(item => item.dispose());
  else material.dispose();
}
