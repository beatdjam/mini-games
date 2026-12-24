import type * as THREE from 'three';

// The uniforms shared by the battlefield's shaders.
export interface WorldUniforms {
  time: { value: number };
  zones: { value: THREE.Vector4[] };
  beam: { value: THREE.Vector4 };
  beamP: { value: THREE.Vector4 };
  held: { value: number };
  dawn: { value: number };
  sun: { value: number }; // 1: it comes up ahead (north), -1: behind
  flash: { value: number };
}

export interface WorldMaterials {
  steelMat: THREE.Material;
  conc: THREE.Material;
  glow: THREE.Material;
}

export interface WorldWallPart {
  x0: number;
  x1: number;
  cx?: number;
  need: number; // 0: a part nobody can break
  mesh?: THREE.Object3D;
}

export interface WorldWall {
  id: number;
  z: number;
  parts: WorldWallPart[];
}

export interface SearchLight {
  pv: THREE.Group;
  ph: number;
}

export interface Door {
  m: THREE.Group;
  s: number;
}

export interface WorldGun {
  turret: THREE.Group;
  barrel: THREE.Group;
  maw: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
}

export interface DrillYard {
  barrel: THREE.Group;
  maw: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
}

export interface World {
  drill: DrillYard;
  walls: WorldWall[];
  sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  doors: Door[];
  gun: WorldGun;
  ships: THREE.Group[];
  update: (dt: number, t: number, fog: THREE.Color, dawn: number) => void;
}
