// The decorations of the fortress's yard and the field before the battery (SB-2413): the crates, drums, steel frames,
// lamp posts, abandoned sandbags, radio boxes and broken fences. They are drawn only: no hit box, no health and no place
// in the editor. Each kind is one vertex-coloured shape, so every kind costs one instanced mesh and one draw.
import * as THREE from 'three';
import { DECOR_COLOR } from '../data/colors.ts';
import { DECOR_KINDS, type DecorKind, type DecorPlace } from '../data/types.ts';
import { createKit, type Kit } from '@engine/render/index.ts';
import { surfaceMaterial, type SurfaceName } from './surfaces.ts';

const UP = new THREE.Vector3(0, 1, 0);

function crate(k: Kit, centre: [number, number, number], size: [number, number, number], turnY: number): void {
  k.turned(centre, size, turnY, 0, k.hex(DECOR_COLOR.crate));
  for (const share of [-0.28, 0.28]) {
    k.turned(
      [centre[0], centre[1] + size[1] * share, centre[2]],
      [size[0] + 0.04, 0.06, size[2] + 0.04],
      turnY,
      0,
      k.hex(DECOR_COLOR.crateSlat),
    );
  }
}

// A pile of three ammunition crates, the top one turned so the pile does not read as one box.
function ammoCratesGeometry(): THREE.BufferGeometry {
  const k = createKit(24131);
  crate(k, [-0.55, 0.35, 0.05], [1.2, 0.7, 0.9], 0.15);
  crate(k, [0.55, 0.35, -0.05], [1.2, 0.7, 0.9], -0.1);
  crate(k, [0.05, 1.0, 0], [1.1, 0.6, 0.8], 0.35);
  k.turned([0.05, 1.31, 0], [0.5, 0.02, 0.3], 0.35, 0, k.hex(DECOR_COLOR.crateBand));
  return k.geometry();
}

// One fuel drum: its body, two rolled rims, two ribs, a painted band and the bung on the lid.
function drumsGeometry(): THREE.BufferGeometry {
  const k = createKit(24132);
  const body = k.hex(DECOR_COLOR.drum);
  const rim = k.hex(DECOR_COLOR.drumRim);
  k.rod([0, 0.12, 0], [0, 1.35, 0], 0.42, 0.42, 10, body);
  for (const y of [0.16, 1.24]) k.rod([0, y, 0], [0, y + 0.1, 0], 0.46, 0.46, 8, rim);
  for (const y of [0.55, 0.92]) k.rod([0, y, 0], [0, y + 0.07, 0], 0.45, 0.45, 8, body);
  k.rod([0, 0.68, 0], [0, 0.76, 0], 0.43, 0.43, 8, k.hex(DECOR_COLOR.drumMark));
  k.rod([0.16, 1.35, 0.1], [0.16, 1.43, 0.1], 0.07, 0.05, 6, rim);
  return k.geometry();
}

// A bent steel frame: two I-columns on base plates, a cross beam and a diagonal brace, with rust at the joints.
function steelFrameGeometry(): THREE.BufferGeometry {
  const k = createKit(24133);
  const steel = k.hex(DECOR_COLOR.steel);
  const light = k.hex(DECOR_COLOR.steelLight);
  const rust = k.hex(DECOR_COLOR.rust);
  for (const x of [-1.1, 1.1]) {
    k.box(x - 0.32, x - 0.18, 0, 2.4, -0.3, 0.3, steel);
    k.box(x + 0.18, x + 0.32, 0, 2.4, -0.3, 0.3, steel);
    k.box(x - 0.18, x + 0.18, 0, 2.4, -0.08, 0.08, steel);
    k.box(x - 0.46, x + 0.46, 0, 0.1, -0.46, 0.46, light);
    k.box(x - 0.2, x + 0.2, 1.4, 1.7, -0.31, 0.31, rust);
  }
  k.box(-1.3, 1.3, 2.2, 2.32, -0.26, 0.26, steel);
  k.box(-1.3, 1.3, 2.32, 2.46, -0.12, 0.12, light);
  k.tilted([0, 1.28, 0], [2.9, 0.12, 0.12], 0, 0, 0.66, steel);
  return k.geometry();
}

// A lamp post: a concrete-footed steel pole, a short arm and a hooded head with its glass turned down.
function lightPoleGeometry(): THREE.BufferGeometry {
  const k = createKit(24134);
  const steel = k.hex(DECOR_COLOR.steel);
  const light = k.hex(DECOR_COLOR.steelLight);
  k.bevelBox(-0.4, 0.4, 0, 0.3, -0.4, 0.4, 0.06, steel);
  k.rod([0, 0.25, 0], [0, 5.0, 0], 0.09, 0.06, 6, steel);
  k.box(-0.08, 0.08, 4.82, 4.94, 0, 0.9, steel);
  k.tilted([0, 4.74, 0.72], [0.52, 0.16, 0.44], 0.28, 0, 0, steel);
  k.tilted([0, 4.63, 0.72], [0.38, 0.025, 0.32], 0.28, 0, 0, k.hex(DECOR_COLOR.lamp));
  k.box(-0.14, 0.14, 4.54, 4.62, 0.62, 0.82, light);
  return k.geometry();
}

// The remains of a sandbag position: six bags in a broken U and two on top, weathered and sunk into the ground.
function sandbagEmplacementGeometry(): THREE.BufferGeometry {
  const k = createKit(24135);
  const bag = k.hex(DECOR_COLOR.sandbag);
  const dark = k.hex(DECOR_COLOR.sandbagDark);
  const places: [number, number, number, number][] = [
    [-0.9, 0.24, -0.4, 0.2],
    [-0.3, 0.24, -0.55, -0.1],
    [0.4, 0.24, -0.55, 0.15],
    [1.0, 0.24, -0.35, -0.2],
    [-0.8, 0.24, 0.35, 0.3],
    [0.9, 0.24, 0.35, -0.25],
    [-0.55, 0.52, -0.35, 0.1],
    [0.6, 0.52, -0.35, -0.15],
  ];
  places.forEach(([x, y, z, turn], i) => {
    k.bag([x, y, z], [1.05, 0.5, 0.62], turn, i % 2 === 0 ? 0.05 : -0.04, i < 6 ? bag : dark);
  });
  k.box(-1.1, 1.2, 0, 0.025, -0.8, 0.6, k.hex(DECOR_COLOR.sandbagDark));
  return k.geometry();
}

// A radio box: a painted body with a dark lid and panel, two dials, an aerial and a cable spool.
function commsBoxGeometry(): THREE.BufferGeometry {
  const k = createKit(24136);
  const body = k.hex(DECOR_COLOR.comms);
  const dark = k.hex(DECOR_COLOR.commsDark);
  const light = k.hex(DECOR_COLOR.steelLight);
  k.bevelBox(-0.75, 0.75, 0, 0.72, -0.55, 0.55, 0.05, body);
  k.box(-0.78, 0.78, 0.72, 0.8, -0.58, 0.58, dark);
  k.box(-0.5, 0.5, 0.22, 0.58, 0.55, 0.58, dark);
  for (const x of [-0.28, 0.02]) k.box(x, x + 0.14, 0.36, 0.5, 0.58, 0.6, light);
  k.rod([0.5, 0.78, 0], [0.5, 2.3, 0], 0.03, 0.015, 5, k.hex(DECOR_COLOR.antenna));
  k.rod([-0.45, 0.95, 0], [0.45, 0.95, 0], 0.18, 0.18, 8, dark);
  k.box(-0.5, -0.4, 0.8, 0.98, -0.08, 0.08, light);
  return k.geometry();
}

// A broken fence: four posts, one fallen, with two rails left on one side and a short rail on the other.
function brokenFenceGeometry(): THREE.BufferGeometry {
  const k = createKit(24137);
  const wood = k.hex(DECOR_COLOR.fence);
  const dark = k.hex(DECOR_COLOR.fenceDark);
  const posts: [number, number, number][] = [
    [-1.8, 0.04, 0],
    [-0.6, -0.08, 0.3],
    [0.6, 0.35, 0.1],
    [1.8, -0.05, 0],
  ];
  for (const [x, lean, z] of posts) {
    k.tilted([x, 0.65, z], [0.14, 1.3, 0.14], 0, 0, lean, wood);
  }
  k.tilted([-0.6, 1.0, 0], [2.5, 0.1, 0.08], 0, 0, 0.06, wood);
  k.tilted([0.7, 0.55, 0], [1.8, 0.1, 0.08], 0, 0, -0.04, dark);
  k.tilted([1.35, 0.9, 0], [0.9, 0.1, 0.08], 0, 0, 0.12, wood);
  return k.geometry();
}

const SHAPES: Record<DecorKind, () => THREE.BufferGeometry> = {
  ammoCrates: ammoCratesGeometry,
  drums: drumsGeometry,
  steelFrame: steelFrameGeometry,
  lightPole: lightPoleGeometry,
  sandbagEmplacement: sandbagEmplacementGeometry,
  commsBox: commsBoxGeometry,
  brokenFence: brokenFenceGeometry,
};

// The picture each kind wears; its colours are on the shape's vertices, the way the props' are.
const SURFACE: Record<DecorKind, SurfaceName> = {
  ammoCrates: 'wood',
  drums: 'rust',
  steelFrame: 'rust',
  lightPole: 'rust',
  sandbagEmplacement: 'concrete',
  commsBox: 'rust',
  brokenFence: 'wood',
};

// One instanced mesh per kind, with each copy's place, turn and size in its matrix.
export function buildDecor(items: readonly DecorPlace[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'decor';
  const byKind = new Map<DecorKind, DecorPlace[]>();
  for (const item of items) {
    const list = byKind.get(item.kind);
    if (list) list.push(item);
    else byKind.set(item.kind, [item]);
  }
  const matrix = new THREE.Matrix4(),
    at = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    size = new THREE.Vector3();
  for (const kind of DECOR_KINDS) {
    const list = byKind.get(kind);
    if (!list) continue;
    const mesh = new THREE.InstancedMesh(SHAPES[kind](), surfaceMaterial(SURFACE[kind]), list.length);
    mesh.name = `decor-${kind}`;
    // the surfaces are shared with the props' meshes, which carry an instance colour: give the decor one too (white), so
    // the renderer keeps the colour attribute it compiled the shared material with
    mesh.instanceColor = new THREE.BufferAttribute(new Float32Array(list.length * 3).fill(1), 3);
    list.forEach((item, i) => {
      at.set(item.x, 0, item.z);
      turn.setFromAxisAngle(UP, item.yaw);
      size.set(item.scale, item.scale, item.scale);
      matrix.compose(at, turn, size);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }
  return group;
}
