// The two rings on the floor round a standing altar: where the binding holds, laid out with rope and paper strips, and
// where the player can chant. The outer one glows when the anomaly has come inside.
import * as THREE from 'three';
import { SEAL } from '../data/tune.ts';
import { inField } from '../logic/seal.ts';
import { floorsAt, isClear } from '../logic/space.ts';
import type { Altar, Game } from '../logic/types.ts';
import { isOut } from '../logic/watch.ts';
import type { Part } from './contract.ts';

const LIFT = 0.025; // m above the floor
const ROPE_STEP = 0.24; // m between two pieces of rope
const PAPER_STEP = 0.88; // m between two paper strips
const PIECE = 0.05; // m: what has to be free of furniture for a piece to lie there
const PAPER_COLOR = 0xe6ddc6;
const CALM = 0.62; // how bright the rings are
const LIT = 1;
const GLOW = new THREE.Color(0xff5a3c);
const REST = new THREE.Color(PAPER_COLOR);

interface Ring {
  mesh: THREE.InstancedMesh;
  color: THREE.Color;
}
function strip(): THREE.BufferGeometry {
  // a folded paper strip lying flat, its tail to the middle of the ring
  const shape = new THREE.Shape();
  shape.moveTo(-0.05, 0);
  for (const [x, y] of [
    [0.05, 0],
    [0.05, 0.13],
    [0.12, 0.13],
    [0.12, 0.27],
    [0.05, 0.27],
    [0.05, 0.4],
    [-0.05, 0.4],
    [-0.05, 0.22],
    [0.02, 0.22],
    [0.02, 0.17],
    [-0.05, 0.17],
  ])
    shape.lineTo(x, y);
  return new THREE.ShapeGeometry(shape).scale(1.4, 1.4, 1).rotateX(-Math.PI / 2);
}
export function createWard(scene: THREE.Scene): Part {
  const rings: Ring[] = [];
  const place = new THREE.Object3D();
  let laid: Altar | null = null;
  let t = 0;
  function ring(geometry: THREE.BufferGeometry, most: number): Ring {
    const material = new THREE.MeshBasicMaterial({
      color: PAPER_COLOR,
      transparent: true,
      opacity: CALM,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, most);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
    const r = { mesh, color: material.color };
    rings.push(r);
    return r;
  }
  const flat = (w: number, d: number): THREE.BufferGeometry => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const around = (r: number, step: number): number => Math.round((Math.PI * 2 * r) / step);
  const rope = ring(flat(ROPE_STEP * 0.86, 0.13), around(SEAL.field, ROPE_STEP));
  const papers = ring(strip(), around(SEAL.field, PAPER_STEP));
  const inner = ring(flat(ROPE_STEP * 0.55, 0.08), around(SEAL.chantReach, ROPE_STEP));

  function lay({ mesh }: Ring, g: Game, at: Altar, r: number, step: number): void {
    const n = around(r, step);
    mesh.count = 0;
    for (let i = 0; i < n; i++) {
      const turn = (i / n) * Math.PI * 2;
      const [x, z] = [at.x + Math.sin(turn) * r, at.z + Math.cos(turn) * r];
      const floor = floorsAt(g.school, x, z).filter(y => Math.abs(y - at.y) < 1.2)[0];
      if (floor === undefined || !isClear(g.school, x, z, floor, PIECE)) continue;
      place.position.set(x, floor + LIFT, z);
      place.rotation.set(0, turn, 0);
      place.updateMatrix();
      mesh.setMatrixAt(mesh.count++, place.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  function shine({ mesh, color }: Ring, on: boolean, tint: THREE.Color, dt: number): void {
    const k = 1 - Math.exp(-7 * dt);
    color.lerp(on ? tint : REST, k);
    const { material } = mesh;
    if (Array.isArray(material)) return;
    const goal = on ? LIT * (0.86 + 0.14 * Math.sin(t * 6)) : CALM;
    material.opacity += (goal - material.opacity) * k;
  }
  return {
    update(g, dt) {
      t += dt;
      const shown = !!g.altar && g.stage === 'seal';
      for (const r of rings) r.mesh.visible = shown;
      if (!g.altar || !shown) {
        laid = null;
        return;
      }
      if (!laid || laid.x !== g.altar.x || laid.z !== g.altar.z) {
        lay(rope, g, g.altar, SEAL.field, ROPE_STEP);
        lay(papers, g, g.altar, SEAL.field, PAPER_STEP);
        lay(inner, g, g.altar, SEAL.chantReach, ROPE_STEP);
        laid = { ...g.altar };
      }
      const caught = isOut(g) && inField(g);
      shine(rope, caught, GLOW, dt);
      shine(papers, caught, GLOW, dt);
      shine(inner, g.anomaly.state === 'bound', REST, dt);
    },
    on() {},
  };
}
