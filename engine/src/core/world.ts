import type * as THREE from 'three';
import { addSystem, type System } from './loop.ts';
// engine: Objects with behaviour, in the spirit of Unity's MonoBehaviour.
// - spawn(obj): obj joins the world; every frame the engine calls obj.update(dt), in the order they joined (objects
//   spawned during the pass are updated in the same pass). Set obj.dead = true to remove it: after the pass it leaves
//   the list, obj.onRemove() runs if it has one, and obj.mesh is disposed and taken out of the scene if still there.
// - obj.tag groups objects: query(tag) returns the live ones; clearWorld(tag) removes them now (no tag = everything).
// - worldGroup(tag, order): objects with that tag get their own list and system, so they update at `order`
//   (other tags share the default group at order 30). Objects with the tag that are already in the world move to it;
//   a second group for the same tag throws (the first one's list would be left out of query). group.list is kept as the
//   same array for the game's lifetime, so the game may keep a reference to it (e.g. let enemies =
//   worldGroup('enemy', 10).list).
//   group.system / WORLD.system are the systems; set their .modes like any other.
export interface WorldObject {
  tag?: string;
  dead?: boolean;
  mesh?: any;
  update?(dt: number): void;
  onRemove?(): void;
}
export interface WorldGroup {
  tag: string;
  list: WorldObject[];
  system: System;
}
export function newWorldGroup(tag: string, order: number): WorldGroup {
  const g = { tag, list: [] } as unknown as WorldGroup;
  g.system = addSystem({ name: 'world:' + tag, order, update: dt => updateWorldGroup(g, dt) });
  return g;
}
export function worldGroup(tag: string, order: number) {
  if (WORLD.groups[tag]) throw new Error('world: the tag has a group already: ' + tag);
  const g = newWorldGroup(tag, order),
    rest = WORLD.groups['*'].list;
  g.list.push(...rest.filter(o => o.tag === tag));
  // in place: the list stays the same array
  rest.splice(0, rest.length, ...rest.filter(o => o.tag !== tag));
  WORLD.groups[tag] = g;
  return g;
}
const ALL = newWorldGroup('*', 30);
export const WORLD: { groups: Record<string, WorldGroup>; system: System } = {
  groups: { '*': ALL },
  system: ALL.system,
};
export const groupOf = (tag?: string): WorldGroup => (tag !== undefined && WORLD.groups[tag]) || WORLD.groups['*'];
export function spawn<T extends WorldObject>(o: T): T & WorldObject {
  groupOf(o.tag).list.push(o);
  return o;
}
// T: the game's type of the objects with that tag (the tag says which type they are, so the list is taken as T[])
export function query<T extends WorldObject = WorldObject>(tag: string): T[] {
  return groupOf(tag).list.filter(o => o.tag === tag && !o.dead) as T[];
}
// frees the GPU resources of an object and its children (skipping shared ones, and textures not owned by the material)
export function disposeTree(obj: THREE.Object3D) {
  obj.traverse(node => {
    const o = node as THREE.Mesh;
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []).forEach(m => {
      if (m.userData.shared) return;
      const map = (m as THREE.MeshBasicMaterial).map;
      if (map && m.userData.ownMap) map.dispose();
      m.dispose();
    });
  });
}
export function removeFromWorld(o: WorldObject) {
  if (o.onRemove) o.onRemove();
  if (o.mesh && o.mesh.parent) {
    disposeTree(o.mesh);
    o.mesh.parent.remove(o.mesh);
  }
}
export function sweepGroup(g: WorldGroup) {
  let j = 0;
  for (const o of g.list) {
    if (o.dead) removeFromWorld(o);
    else g.list[j++] = o;
  }
  g.list.length = j;
}
export function sweepWorld() {
  Object.values(WORLD.groups).forEach(sweepGroup);
}
export function clearWorld(tag?: string) {
  Object.values(WORLD.groups).forEach(g =>
    g.list.forEach(o => {
      if (!tag || o.tag === tag) o.dead = true;
    }),
  );
  sweepWorld();
}
export function updateWorldGroup(g: WorldGroup, dt: number) {
  for (let i = 0; i < g.list.length; i++) {
    const o = g.list[i];
    if (!o.dead && o.update) o.update(dt);
  }
  sweepGroup(g);
}
