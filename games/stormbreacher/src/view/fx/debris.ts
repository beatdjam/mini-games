// Flying debris chunks and the scrapped pieces on the ground.
import * as THREE from 'three';
import { lookBetween, lookRoll } from '../../logic/dice.ts';
import { upload } from './quads.ts';
import { groundY } from '../../logic/terrain.ts';

export interface DebrisParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  s: number;
  rx: number;
  ry: number;
  w: number;
  t: number;
  l: number;
  c: number;
}

export interface DebrisSystem {
  mesh: THREE.InstancedMesh<THREE.IcosahedronGeometry, THREE.Material>;
  pieces: DebrisParticle[];
  matrix: THREE.Matrix4;
  quaternion: THREE.Quaternion;
  euler: THREE.Euler;
  position: THREE.Vector3;
  scale: THREE.Vector3;
}

function createDebrisGeometry(): THREE.IcosahedronGeometry {
  const geometry = new THREE.IcosahedronGeometry(0.6, 0);
  const attribute = geometry.attributes.position;
  const scales = new Map<string, number>();
  for (let i = 0; i < attribute.count; i++) {
    const key = [attribute.getX(i), attribute.getY(i), attribute.getZ(i)].map(v => v.toFixed(2)).join();
    let scale = scales.get(key);
    if (scale === undefined) {
      scale = lookBetween(0.55, 1.35);
      scales.set(key, scale);
    }
    attribute.setXYZ(i, attribute.getX(i) * scale * 1.25, attribute.getY(i) * scale * 0.65, attribute.getZ(i) * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createDebrisSystem(scene: THREE.Scene, material: THREE.Material): DebrisSystem {
  const mesh = new THREE.InstancedMesh(createDebrisGeometry(), material, 260);
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    mesh,
    pieces: [],
    matrix: new THREE.Matrix4(),
    quaternion: new THREE.Quaternion(),
    euler: new THREE.Euler(),
    position: new THREE.Vector3(),
    scale: new THREE.Vector3(),
  };
}

export function spawnDebris(
  system: DebrisSystem,
  x: number,
  y: number,
  z: number,
  s: number,
  vx: number,
  vy: number,
  vz: number,
  c = 0,
): void {
  if (system.pieces.length > 255) system.pieces.shift();
  system.pieces.push({
    x,
    y,
    z,
    vx,
    vy,
    vz,
    s,
    rx: lookRoll() * 6,
    ry: lookRoll() * 6,
    w: lookBetween(-9, 9),
    t: 0,
    l: lookBetween(5, 9),
    c,
  });
}

export function updateDebris(system: DebrisSystem, dt: number): void {
  let count = 0;
  for (const p of system.pieces) {
    p.t += dt;
    if (p.t > p.l) continue;
    p.vy -= 22 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    const gy = groundY(p.x, p.z) + p.s * 0.3;
    if (p.y < gy) {
      p.y = gy;
      p.vy = p.vy < -3 ? -p.vy * 0.3 : 0;
      p.vx *= 0.6;
      p.vz *= 0.6;
      p.w *= 0.5;
    }
    p.rx += p.w * dt;
    const k = p.s * Math.min(1, (p.l - p.t) * 1.5);
    system.matrix.compose(
      system.position.set(p.x, p.y, p.z),
      system.quaternion.setFromEuler(system.euler.set(p.rx, p.ry, p.rx * 0.6)),
      system.scale.set(k * (0.7 + p.ry * 0.1), k * (1.2 - p.ry * 0.08), k),
    );
    system.mesh.setMatrixAt(count, system.matrix);
    system.pieces[count] = p;
    count++;
  }
  system.pieces.length = count;
  system.mesh.count = count;
  system.mesh.visible = count > 0;
  upload(count, system.mesh.instanceMatrix);
}
