// A shade that falls while the binding holds feeds the ropes: ash and paper stream from where it fell to the altar
import * as THREE from 'three';
import type { Game, Vec } from '../logic/types.ts';
import type { Part } from './contract.ts';

const PIECES = 34; // of one stream
const STREAMS = 3; // at once; a later one takes the place of the oldest
const FLY = 0.75; // s one piece is on its way
const SPREAD = 0.45; // s between the first piece and the last
const ROPE = { r: 1.05, y: 1.25 }; // m: the rope round the altar
const ARC = 0.9; // m: how high the stream rises
const PAPER = new THREE.Color(0xffe2b8);
const EMBER = new THREE.Color(0xff6a3c);

interface Stream {
  from: Vec;
  to: Vec;
  t: number;
}
export function createFed(scene: THREE.Scene): Part {
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const count = PIECES * STREAMS;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.15), material, count);
  mesh.instanceColor = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  const place = new THREE.Object3D();
  const streams: Stream[] = [];
  let fell: Vec | null = null; // where the last shade broke
  function start(g: Game): void {
    if (!g.altar || !fell) return;
    streams.push({
      from: { ...fell, y: fell.y + 0.9 },
      to: { x: g.altar.x, y: g.altar.y + ROPE.y, z: g.altar.z },
      t: 0,
    });
    if (streams.length > STREAMS) streams.shift();
  }
  return {
    update(_, dt) {
      mesh.count = 0;
      for (const s of streams) {
        s.t += dt;
        for (let i = 0; i < PIECES; i++) {
          const k = (s.t - (i / PIECES) * SPREAD) / FLY;
          if (k <= 0 || k >= 1) continue;
          const e = k * k * (3 - 2 * k);
          const own = i * 2.399; // each one its own way round, and its own place on the rope
          const loose = (1 - k) * 0.35 + 0.05;
          const [tx, tz] = [s.to.x + Math.sin(own) * ROPE.r, s.to.z + Math.cos(own) * ROPE.r];
          place.position.set(
            s.from.x + (tx - s.from.x) * e + Math.sin(own + k * 7) * loose,
            s.from.y + (s.to.y - s.from.y) * e + Math.sin(k * Math.PI) * ARC + Math.cos(own * 3 + k * 5) * loose * 0.5,
            s.from.z + (tz - s.from.z) * e + Math.cos(own + k * 6) * loose,
          );
          place.rotation.set(own + k * 9, own * 2 + k * 6, k * 5);
          place.scale.setScalar(Math.min(1, k * 6, (1 - k) * 5));
          place.updateMatrix();
          mesh.setMatrixAt(mesh.count, place.matrix);
          mesh.setColorAt(mesh.count++, i % 3 ? PAPER : EMBER);
        }
      }
      while (streams.length && streams[0].t > FLY + SPREAD) streams.shift();
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    on(e, g) {
      if (e.type === 'foe' && e.what === 'dead') fell = { ...e.at };
      if (e.type === 'fed') start(g);
    },
  };
}
