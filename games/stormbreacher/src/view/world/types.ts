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
  line?: WorldWall;
  x0: number;
  x1: number;
  cx?: number;
  z: number;
  h: number;
  need: number;
  mesh?: THREE.Object3D;
  alive: boolean;
}

export interface WorldWall {
  id: number;
  z: number;
  h: number;
  gap: WorldWallPart | null;
  parts: WorldWallPart[];
}

export interface WorldSolid {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface SearchLight {
  pv: THREE.Group;
  ph: number;
}

export interface DoorFly {
  t: number;
  vx: number;
  vz: number;
  vy: number;
  w: number;
}

export interface Door {
  m: THREE.Group;
  s: number;
  fly?: DoorFly | null;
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
  solids: WorldSolid[];
  animated: THREE.Object3D[];
  mats: WorldMaterials;
  sea: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  coneMat: THREE.ShaderMaterial;
  search: SearchLight[];
  doors: Door[];
  gateLine: WorldWall;
  gun: WorldGun;
  far: THREE.Group;
  ships: THREE.Group[];
  sink: number;
  update: (dt: number, t: number, fog: THREE.Color, dawn: number) => void;
}
