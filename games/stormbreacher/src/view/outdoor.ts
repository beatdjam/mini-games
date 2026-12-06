// Turns the beach's layout (layout.ts) into what the screen draws: one instanced mesh per kind of thing, merged shapes
// so a hedgehog or a bunker costs one draw, and the chunks chunkInstances makes of the heavy kinds.
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '@engine/core/index.ts';
import { chunkInstances, type Chunk } from '@engine/render/index.ts';
import {
  BURNT_COLOR,
  CRATER_COLOR,
  DEFENSE_COLOR,
  DRY_SAND_COLOR,
  FORT_COLOR,
  RUBBLE_COLOR,
  RUST_COLOR,
  WRECK_COLOR,
  WET_SAND_COLOR,
} from '../data/colors.ts';
import { DEFENSE_DETAIL } from '../data/defenses.ts';
import { PROP_SIZE, TARGET_SIZE, TILE_SIZE, type PropSize, type TargetSize } from '../data/props.ts';
import {
  RUBBLE_DETAIL,
  RUBBLE_OF,
  SCORCH_DETAIL,
  type RubbleMaterial,
  type RubblePiece,
  type RubbleShade,
} from '../data/rubble.ts';
import { SAND_SURFACE } from '../data/surfaces.ts';
import type { Prop, PropKind, TargetKind, TargetPlace } from '../data/types.ts';
import { WRECK_DETAIL, WRECK_KINDS, type WreckKind } from '../data/wrecks.ts';
import { fortGunGeometry } from './fortGunModel.ts';
import { fortWallGeometry } from './fortWallModel.ts';
import { pillboxGeometry } from './pillboxModel.ts';
import { groundMaterial, scorchMaterial, surfaceMaterial, targetMaterial, type SurfaceName } from './surfaces.ts';

export interface OutdoorBuildOpts {
  chunk: number; // the chunk side (m); 0 leaves everything in one instanced mesh per kind
  chunkMin: number; // only kinds with at least this many triangles in all are split into chunks
  slotProps?: ReadonlySet<Prop>; // props to find a slot for beside the breakable ones (a blast's hedgehogs)
  rubble?: RubbleSet; // where broken props and targets are drawn (the caller gives its capacity)
}

export interface PropSlot {
  mesh: THREE.InstancedMesh; // the mesh the copy stands in after the chunks were made
  index: number; // the copy's place among that mesh's matrices
}

export interface OutdoorBuild {
  group: THREE.Group; // everything built, at the origin
  chunks: Chunk[]; // the chunks chunkInstances split out; empty when chunk is 0
  slots: Map<Prop, PropSlot>; // where each breakable or blast-opened prop is drawn
  rubble: RubbleSet | null; // the broken props' and targets' rubble, when the caller gave one
  build: number; // how long the build took (ms)
}

// The order the kinds are built in (and drawn, until the chunks reorder them).
const KINDS: PropKind[] = [
  'tile',
  'hedgehog',
  'block',
  'bunker',
  'seawall',
  'cliff',
  'crater',
  'wreck',
  'lowWall',
  'stairs',
  'ramp',
  'fortWall',
];

// The kinds that are never split into chunks, however many triangles they hold in all (see buildOutdoor). The crater's
// eleven holes are spread over the whole map, so one draw for them all is cheaper than a chunk for each stretch of it.
// The wreck's three shapes are few and spread over the whole map, and each must stay one instanced mesh (SB-2411).
// The seawall's detail takes its 48 pieces past CHUNK_MIN, so it stays one mesh and one draw (SB-2413); the fortress's
// walls are few and spread over the whole map, so chunks would turn one draw into one per chunk in view (SB-2052).
const WHOLE_KINDS: PropKind[] = ['fortWall', 'crater', 'wreck', 'seawall'];

// Each kind's colour. The tile has none: its ground plane takes its colour from the look (view/look.ts). The concrete
// kinds sit around a grey 0x8a8780 so the overcast light does not turn them into glowing white boxes.
const KIND_COLOR: Record<Exclude<PropKind, 'tile'>, number> = {
  hedgehog: RUST_COLOR,
  block: 0x8a8780,
  bunker: 0x74716a,
  seawall: 0x7f7c76,
  cliff: 0x6e6759,
  crater: 0xffffff, // the soil is carried by the shape's vertex colours, a multiplier of the sand's own
  wreck: BURNT_COLOR,
  lowWall: 0x827f78,
  stairs: 0x88857e,
  ramp: 0x88857e,
  fortWall: 0xa4a099, // a wall piece is built in view/fortWallModel.ts (SB-2052); its details are multipliers of this grey
};

// The kinds that wear a surface picture (view/surfaces.ts). The cliff keeps its colour alone; the crater wears the sand
// picture so its rim carries the ground's grain.
const KIND_SURFACE: Partial<Record<PropKind, SurfaceName>> = {
  block: 'concrete',
  bunker: 'concrete',
  seawall: 'concrete',
  lowWall: 'concrete',
  stairs: 'concrete',
  ramp: 'concrete',
  fortWall: 'concrete',
  hedgehog: 'rust',
  crater: 'sand',
};

// Each wreck shape wears the picture its parts are made of: soot on the truck, boards on the boat, rust on the armour.
const WRECK_SURFACE: Record<WreckKind, SurfaceName> = {
  truck: 'burnt',
  boat: 'wood',
  armor: 'rust',
};

// Puts one colour on every vertex, so a kind with several colours still draws in one instance. The surface materials
// read these colours and multiply them by the kind's own colour and the picture.
function tint<T extends THREE.BufferGeometry>(geometry: T, color: number): T {
  const at = geometry.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < at.count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

// A box with its place baked in (the base sits on y = 0 when y is half its height). The colour is white unless a part
// of a detailed shape asks for its own; every shape carries the attribute so the surfaces can read it in one draw.
function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  turnY = 0,
  turnZ = 0,
): THREE.BoxGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d);
  if (turnZ) geometry.rotateZ(turnZ);
  if (turnY) geometry.rotateY(turnY);
  geometry.translate(x, y, z);
  return tint(geometry, 0xffffff);
}

// Joins parts into one shape, so one copy of the thing is one draw.
function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return BufferGeometryUtils.mergeBufferGeometries(parts);
}

// Stretches a shape's bounding box to the size the table gives and puts its footprint over the item's place. A height
// of 0 leaves the shape's own height: the ground tiles and the craters are flat.
function fitBox(geometry: THREE.BufferGeometry, size: PropSize | TargetSize): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (bounds === null) return geometry;
  const center = bounds.getCenter(new THREE.Vector3());
  const own = bounds.getSize(new THREE.Vector3());
  geometry.translate(-center.x, -bounds.min.y, -center.z);
  const sx = own.x > 0 ? size.w / own.x : 1;
  const sy = size.h > 0 && own.y > 0 ? size.h / own.y : 1;
  const sz = own.z > 0 ? size.d / own.z : 1;
  return geometry.scale(sx, sy, sz);
}

// One beam as an L: a web and a flange sharing a corner, so the steel reads as angle iron rather than a square bar.
// Two boxes keep the many hedgehogs cheap (the beach can hold hundreds).
function hedgehogBeamGeometry(): THREE.BufferGeometry {
  const { beam, web, length } = DEFENSE_DETAIL.hedgehog;
  const half = beam / 2;
  return merge([box(web, length, beam, -half + web / 2, 0, 0), box(beam, length, web, 0, 0, -half + web / 2)]);
}

// Three L beams crossed at the middle, with a plate welded over the crossing: the anti-tank hedgehog's shape.
function hedgehogGeometry(): THREE.BufferGeometry {
  const { length, tilt, plate, plateThick } = DEFENSE_DETAIL.hedgehog;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const geometry = hedgehogBeamGeometry();
    geometry.rotateZ(tilt);
    geometry.rotateY((i * Math.PI) / 3);
    geometry.translate(0, length / 2, 0);
    parts.push(geometry);
  }
  parts.push(tint(box(plate, plateThick, plate, 0, length / 2, 0), DEFENSE_COLOR.hedgehogPlate));
  return merge(parts);
}

// A box whose twelve edges and eight corners are cut back, the low-poly chamfer of the bunker's concrete. Each face
// keeps its own normal and gets a UV from the plane it lies in, so the concrete picture still runs across it. The cut is
// held to a quarter of each side (as view/mechShapes.ts does), so a thin piece keeps a real side face instead of a wedge.
export function chamferBoxGeometry(w: number, h: number, d: number, cut: number): THREE.BufferGeometry {
  const hx = w / 2,
    hy = h / 2,
    hz = d / 2;
  const bevel = Math.min(cut, w * 0.24, h * 0.24, d * 0.24);
  const cx = Math.max(0.001, hx - bevel),
    cy = Math.max(0.001, hy - bevel),
    cz = Math.max(0.001, hz - bevel);
  const half = [hx, hy, hz],
    inset = [cx, cy, cz];
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [];
  const triangle = (a: number[], b: number[], c: number[], n: number[]) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const second = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < 0 ? c : b;
    const third = second === b ? c : b;
    for (const p of [a, second, third]) {
      positions.push(p[0], p[1], p[2]);
      normals.push(n[0], n[1], n[2]);
      const ax = Math.abs(n[0]),
        ay = Math.abs(n[1]),
        az = Math.abs(n[2]);
      if (ax >= ay && ax >= az) uvs.push((p[2] + hz) / (2 * hz), (p[1] + hy) / (2 * hy));
      else if (ay >= az) uvs.push((p[0] + hx) / (2 * hx), (p[2] + hz) / (2 * hz));
      else uvs.push((p[0] + hx) / (2 * hx), (p[1] + hy) / (2 * hy));
    }
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[]) => {
    triangle(a, b, c, n);
    triangle(a, c, d, n);
  };

  // the six flat faces, inset along both of their edges
  quad([hx, -cy, -cz], [hx, cy, -cz], [hx, cy, cz], [hx, -cy, cz], [1, 0, 0]);
  quad([-hx, -cy, -cz], [-hx, -cy, cz], [-hx, cy, cz], [-hx, cy, -cz], [-1, 0, 0]);
  quad([-cx, hy, -cz], [cx, hy, -cz], [cx, hy, cz], [-cx, hy, cz], [0, 1, 0]);
  quad([-cx, -hy, -cz], [-cx, -hy, cz], [cx, -hy, cz], [cx, -hy, -cz], [0, -1, 0]);
  quad([-cx, -cy, hz], [cx, -cy, hz], [cx, cy, hz], [-cx, cy, hz], [0, 0, 1]);
  quad([-cx, -cy, -hz], [-cx, cy, -hz], [cx, cy, -hz], [cx, -cy, -hz], [0, 0, -1]);

  // the twelve edge strips between those faces
  for (const [i, j] of [
    [0, 1],
    [0, 2],
    [1, 2],
  ] as const) {
    const k = 3 - i - j;
    for (const si of [1, -1]) {
      for (const sj of [1, -1]) {
        const n = [0, 0, 0];
        n[i] = si;
        n[j] = sj;
        const length = Math.hypot(n[0], n[1], n[2]);
        const normal = (contrib: number) => contrib / length;
        const at = (face: number, sk: number): number[] => {
          const p = [0, 0, 0];
          p[i] = face === i ? si * half[i] : si * inset[i];
          p[j] = face === j ? sj * half[j] : sj * inset[j];
          p[k] = sk * inset[k];
          return p;
        };
        quad(at(i, 1), at(j, 1), at(j, -1), at(i, -1), n.map(normal));
      }
    }
  }

  // the eight corner triangles
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      for (const sz of [1, -1]) {
        const n = [sx, sy, sz];
        const length = Math.hypot(sx, sy, sz);
        triangle(
          [sx * hx, sy * cy, sz * cz],
          [sx * cx, sy * hy, sz * cz],
          [sx * cx, sy * cy, sz * hz],
          n.map(component => component / length),
        );
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // the boxes it merges with are indexed, so this one is too
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
  return tint(geometry, 0xffffff);
}

// A concrete block with one top corner broken away, the bars left standing in it and a crack down the face.
function blockGeometry(): THREE.BufferGeometry {
  const D = DEFENSE_DETAIL.block;
  const hx = D.bodyW / 2;
  const lowerH = Math.max(0, D.bodyH - D.chipH);
  return merge([
    box(D.bodyW, lowerH, D.bodyD, 0, lowerH / 2, 0),
    box(D.bodyW - D.chipW, D.chipH, D.bodyD, -D.chipW / 2, lowerH + D.chipH / 2, 0),
    // the bars' angles are shape dimensions, kept here rather than in the table
    tint(
      new THREE.BoxGeometry(D.rebar, D.rebarLength, D.rebar)
        .rotateZ(0.22)
        .translate(hx - D.chipW, D.bodyH, D.bodyD * 0.18),
      DEFENSE_COLOR.rebar,
    ),
    tint(
      new THREE.BoxGeometry(D.rebar, D.rebarLength, D.rebar)
        .rotateZ(-0.34)
        .translate(hx - D.chipW * 0.6, lowerH + D.chipH * 0.4, -D.bodyD * 0.16),
      DEFENSE_COLOR.rebar,
    ),
    tint(
      box(D.crack, D.crackLength, 0.02, D.crackX, D.crackY, D.bodyD / 2 + 0.015, 0, D.crackTurn),
      DEFENSE_COLOR.crack,
    ),
    tint(
      box(D.crack * 0.8, D.crackLength * 0.45, 0.02, D.crack2X, D.crack2Y, D.bodyD / 2 + 0.015, 0, D.crack2Turn),
      DEFENSE_COLOR.crack,
    ),
  ]);
}

// A concrete bunker: a chamfered mass and roof, a dark embrasure framed on the front, sandbags and grass above, and a
// dark entrance on the side. Everything merges into one shape, so the bunker still costs one draw.
function bunkerGeometry(): THREE.BufferGeometry {
  const D = DEFENSE_DETAIL.bunker;
  const roofTop = D.bodyH + D.roofH;
  const slitY = D.bodyH - D.slitHeight / 2 - D.slitBar / 2;
  const frameDepth = D.slitDepth + D.frameProud;
  const frameZ = D.bodyD / 2 + frameDepth / 2;
  const darkZ = D.bodyD / 2 + D.slitDepth / 2 - D.slitInset;
  const parts: THREE.BufferGeometry[] = [
    chamferBoxGeometry(D.bodyW, D.bodyH, D.bodyD, D.bevel).translate(0, D.bodyH / 2, 0),
    chamferBoxGeometry(D.roofW, D.roofH, D.roofD, D.bevel).translate(0, D.bodyH + D.roofH / 2, 0),
    // the dark inside, framed above, below and at both ends so it reads as a slot going in
    tint(box(D.slitWidth, D.slitHeight, D.slitDepth, 0, slitY, darkZ), DEFENSE_COLOR.bunkerSlit),
    box(D.slitWidth + D.slitPost * 2, D.slitBar, frameDepth, 0, slitY - D.slitHeight / 2 - D.slitBar / 2, frameZ),
    box(D.slitWidth + D.slitPost * 2, D.slitBar, frameDepth, 0, slitY + D.slitHeight / 2 + D.slitBar / 2, frameZ),
    box(D.slitPost, D.slitHeight + D.slitBar * 2, frameDepth, -D.slitWidth / 2 - D.slitPost / 2, slitY, frameZ),
    box(D.slitPost, D.slitHeight + D.slitBar * 2, frameDepth, D.slitWidth / 2 + D.slitPost / 2, slitY, frameZ),
    // a back parapet (its 1.2 m height and 1 m depth are shape dimensions, kept here rather than in the table)
    box(D.bodyW * 0.95, 1.2, 1, 0, D.bodyH + 0.6, -D.roofD / 2 + 0.5),
    // the side entrance, a dark plate on the left wall (only its 0.06 m inset lies inside the wall; the 0.1 m and
    // 0.06 m steps of its lintel are shape dimensions)
    tint(
      box(D.doorD, D.doorH, D.doorW, -D.bodyW / 2 - D.doorD / 2 + D.slitInset, D.doorH / 2, -D.bodyD / 4),
      DEFENSE_COLOR.bunkerDoor,
    ),
    box(D.doorD * 1.5, D.slitBar * 0.7, D.doorW + D.slitPost, -D.bodyW / 2 - D.doorD / 4, D.doorH + 0.1, -D.bodyD / 4),
  ];

  // sandbags in two rows, turned a little so they do not read as one long box
  for (let i = 0; i < D.bags; i++) {
    const row = i % 2,
      col = Math.floor(i / 2),
      cols = Math.ceil(D.bags / 2);
    parts.push(
      tint(
        box(
          D.bagW,
          D.bagH,
          D.bagD,
          (col - (cols - 1) / 2) * D.bagW * 1.06,
          roofTop + D.bagH / 2,
          (row - 0.5) * D.bagD,
          (i % 2 === 0 ? 1 : -1) * D.bagTurn,
        ),
        DEFENSE_COLOR.bunkerBag,
      ),
    );
  }
  for (let i = 0; i < D.grass; i++) {
    parts.push(
      tint(
        box(
          D.grassW,
          D.grassH,
          D.grassW,
          (i - (D.grass - 1) / 2) * D.grassW * 3,
          roofTop + D.grassH / 2,
          (i % 2 === 0 ? 1 : -1) * D.roofD * 0.3,
          i * D.grassTurn,
        ),
        DEFENSE_COLOR.bunkerGrass,
      ),
    );
  }
  return merge(parts);
}

// The seawall piece: a footing, a body and a coping slab, dressed like the fortress's wall (SB-2052): the joints between
// the pieces and the formwork line, water outlets with the rust below them, rain streaks down both faces, and the rusty
// angle along the coping's seaward edge, which read best from the game's high camera. The coping's top stays a flat, plain
// floor: its joint and grime are kept close to the concrete's own tone.
function seawallGeometry(): THREE.BufferGeometry {
  const D = DEFENSE_DETAIL.seawall;
  const bodyTop = D.plinthH + D.bodyH;
  const capTop = bodyTop + D.capH;
  const face = D.bodyD / 2;
  const parts: THREE.BufferGeometry[] = [
    box(D.plinthW, D.plinthH, D.plinthD, 0, D.plinthH / 2, 0),
    box(D.bodyW, D.bodyH, D.bodyD, 0, D.plinthH + D.bodyH / 2, 0),
    box(D.capW, D.capH, D.capD, 0, bodyTop + D.capH / 2, 0),
  ];

  // the joints down both faces: the piece's end and the formwork line in the middle
  for (const z of [face + D.jointDepth / 2, -face - D.jointDepth / 2]) {
    for (const x of [D.jointX, D.pourX]) {
      parts.push(tint(box(D.jointW, D.bodyH, D.jointDepth, x, D.plinthH + D.bodyH / 2, z), FORT_COLOR.groove));
      parts.push(tint(box(D.jointW, D.plinthH, D.jointDepth, x, D.plinthH / 2, z), FORT_COLOR.groove));
    }
    // the dirty band where the ground splashes up the footing
    parts.push(tint(box(D.bodyW, D.footBandH, D.jointDepth, 0, D.plinthH, z), FORT_COLOR.footBand));
  }

  // the water outlets on the seaward face, and the rust running down from them
  for (const x of D.drainXs) {
    const z = face + D.drainDepth / 2;
    parts.push(tint(box(D.drainW, D.drainH, D.drainDepth, x, D.drainY, z), FORT_COLOR.tieHole));
    parts.push(
      tint(box(D.rustW, D.rustDrop, D.jointDepth, x, D.drainY - D.drainH / 2 - D.rustDrop / 2, z), FORT_COLOR.rust),
    );
  }

  // rain streaks down both faces, some washing the concrete and some staining it
  D.streakXs.forEach((x, i) => {
    const color = i % 2 === 0 ? FORT_COLOR.streakLight : DEFENSE_COLOR.pillboxStain;
    for (const z of [face + D.jointDepth / 2, -face - D.jointDepth / 2]) {
      parts.push(tint(box(D.streakW, D.streakLength, D.jointDepth, x, bodyTop - D.streakLength / 2, z), color));
    }
  });

  // the coping's top: a faint joint and grime patches, and the rusted angle along the seaward edge
  parts.push(
    tint(
      box(D.capSeamW, D.capLineH, D.capSeamZ, -D.capW / 2 + D.capSeamInset, capTop + D.capLineH / 2, 0),
      FORT_COLOR.capSeam,
    ),
  );
  for (const [x, z] of D.grimePlaces) {
    parts.push(tint(box(D.grimeW, D.capLineH, D.grimeD, x, capTop + D.capLineH / 2, z), FORT_COLOR.capGrime));
  }
  parts.push(
    tint(box(D.capW, D.capEdgeH, D.capEdgeW, 0, capTop + D.capEdgeH / 2, D.capD / 2 - D.capEdgeW / 2), FORT_COLOR.rust),
  );
  return merge(parts);
}

function cliffGeometry(): THREE.BufferGeometry {
  return merge([box(20, 24, 16, 0, 12, 0), box(8, 30, 10, 6, 15, 2)]);
}

// A shell crater: a shallow bowl whose floor sinks into a dark bottom, ringed by a crest of thrown-up earth. Its outer
// skirt meets the sand at ground level in the sand's own colour, and the crest is baked uneven so each copy's turn shows
// a different stretch of collapsed rim.
const CRATER_SEED = 0x2410cafe; // the crater's own stream, so the game's random sequence is untouched
function craterGeometry(): THREE.BufferGeometry {
  const C = DEFENSE_DETAIL.crater;
  const radius = C.radius;
  const wobble = (angle: number): number => Math.sin(angle * 3 + 0.8) * 0.6 + Math.sin(angle * 5 + 2.1) * 0.4;
  const collapse = (angle: number): number => Math.max(0, Math.sin(angle + 1.2)) ** 3;
  const crestY = (angle: number): number => C.crestY * (1 - C.collapse * collapse(angle));
  // the rings from the outer edge to the middle: the share of the radius, the height, the colour
  const rings = [
    { r: 1, y: 0, color: CRATER_COLOR.sand },
    { r: C.foot, y: C.footY, color: CRATER_COLOR.sand },
    { r: C.crest, y: C.crestY, color: CRATER_COLOR.rim },
    { r: C.shoulder, y: C.shoulderY, color: CRATER_COLOR.rim },
    { r: C.wall, y: C.wallY, color: CRATER_COLOR.wall },
    { r: C.floor, y: C.floorY, color: CRATER_COLOR.floor },
  ];
  const ringColors = rings.map(ring => new THREE.Color(ring.color));
  const point = (ring: number, i: number): THREE.Vector3 => {
    const angle = (i / C.segments) * Math.PI * 2;
    let r = rings[ring].r * radius;
    let y = rings[ring].y;
    if (ring >= 1 && ring <= 3) {
      r *= 1 + C.wobble * wobble(angle);
      if (ring === 2) y = crestY(angle);
    }
    return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  };
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const vertex = (p: THREE.Vector3, color: THREE.Color): void => {
    positions.push(p.x, p.y, p.z);
    uvs.push(p.x / (2 * radius) + 0.5, p.z / (2 * radius) + 0.5);
    colors.push(color.r, color.g, color.b);
  };
  const triangle = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
  ): void => {
    vertex(a, ca);
    vertex(b, cb);
    vertex(c, cc);
  };
  for (let band = 0; band < rings.length - 1; band++) {
    for (let i = 0; i < C.segments; i++) {
      const j = (i + 1) % C.segments;
      const outer0 = point(band, i),
        outer1 = point(band, j);
      const inner0 = point(band + 1, i),
        inner1 = point(band + 1, j);
      const co = ringColors[band],
        cn = ringColors[band + 1];
      triangle(outer0, inner0, outer1, co, cn, co);
      triangle(outer1, inner0, inner1, co, cn, cn);
    }
  }
  // the floor fans into the middle, dark all the way
  const center = new THREE.Vector3(0, C.floorY * 0.8, 0);
  const last = rings.length - 1;
  for (let i = 0; i < C.segments; i++) {
    const j = (i + 1) % C.segments;
    const color = ringColors[last];
    triangle(point(last, i), center, point(last, j), color, color, color);
  }
  const bowl = new THREE.BufferGeometry();
  bowl.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  bowl.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  bowl.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  bowl.computeVertexNormals();
  // lumps of earth on the crest, so the lip reads as broken rather than drawn
  const parts: THREE.BufferGeometry[] = [bowl];
  const rng = createRng(CRATER_SEED);
  for (let i = 0; i < C.clods; i++) {
    const angle = rng.next() * Math.PI * 2;
    const r = radius * C.crest * (0.94 + rng.next() * 0.12) * (1 + C.wobble * wobble(angle));
    const y = crestY(angle) + C.clodLift;
    const size = C.clodSize * (0.65 + rng.next() * 0.7);
    const clod = new THREE.TetrahedronGeometry(size, 0)
      .scale(1.3, 0.6, 0.95)
      .rotateY(rng.next() * Math.PI)
      .translate(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const uv = clod.getAttribute('uv') as THREE.BufferAttribute;
    // one spot of the sand picture, so a lump does not look striped
    for (let v = 0; v < uv.count; v++) uv.setXY(v, 0.5, 0.5);
    parts.push(tint(clod, CRATER_COLOR.clod));
  }
  return merge(parts);
}

// The shape a wreck takes follows its place on the hand map: the beach draws boats and trucks, and the yard and the
// field behind the seawall draw trucks and armoured cars. A stable number from the coordinates mixes each zone's two
// (or three) kinds, so a wreck keeps its shape between builds. Values are provisional.
const YARD_Z = -74; // the seawall's line (m); landward of it are the yard and the field
const BEACH_BOAT_SHARE = 50; // of 100: the rest of the beach's wrecks are trucks
const YARD_TRUCK_SHARE = 45; // of 100: below this the yard's and field's wrecks are trucks ...
const YARD_ARMOR_SHARE = 90; // ... below this armoured cars, and above it the odd boat
const SHARE_STEPS = 100;
const WRECK_HASH_X = 7; // the two multipliers of the coordinate hash; they only have to give a stable, mixed share
const WRECK_HASH_Z = 13;

function wreckKindAt(x: number, z: number): WreckKind {
  const share = Math.abs(Math.round(x * WRECK_HASH_X + z * WRECK_HASH_Z)) % SHARE_STEPS;
  if (z > YARD_Z) return share < BEACH_BOAT_SHARE ? 'boat' : 'truck';
  if (share < YARD_TRUCK_SHARE) return 'truck';
  return share < YARD_ARMOR_SHARE ? 'armor' : 'boat';
}

// A wheel on an axle across z, or one thrown off and lying at a tilt.
function wheel(radius: number, width: number, segments: number, x: number, y: number, z: number, tilt = 0) {
  const geometry = new THREE.CylinderGeometry(radius, radius, width, segments);
  if (tilt === 0) geometry.rotateX(Math.PI / 2);
  else geometry.rotateZ(tilt);
  geometry.translate(x, y, z);
  return tint(geometry, WRECK_COLOR.rubber);
}

// A burnt truck: a long chassis, the driver's cab toward -x with a burnt roof, the cargo bed behind it with its boards
// and tailgate, four wheels still on the axles and one thrown off beside the bed.
function truckGeometry(): THREE.BufferGeometry {
  const T = WRECK_DETAIL.truck;
  const frameTop = T.wheelR + T.frameH;
  const bedTop = frameTop + T.bedH;
  const boardY = bedTop + T.boardH / 2;
  const parts: THREE.BufferGeometry[] = [
    tint(box(T.frameW, T.frameH, T.frameD, 0, T.wheelR + T.frameH / 2, 0), WRECK_COLOR.rustDark),
    tint(box(T.cabW, T.cabH, T.cabD, T.cabX, frameTop + T.cabH / 2, 0), WRECK_COLOR.paint),
    tint(box(T.cabRoofW, T.cabRoofH, T.cabRoofD, T.cabX, frameTop + T.cabH + T.cabRoofH / 2, 0), WRECK_COLOR.burnt),
    tint(box(T.bedW, T.bedH, T.bedD, T.bedX, frameTop + T.bedH / 2, 0), WRECK_COLOR.rust),
    tint(box(T.boardT, T.boardH, T.bedD, T.bedX + (T.bedW - T.boardT) / 2, boardY, 0), WRECK_COLOR.paintLight),
  ];
  for (const side of [1, -1]) {
    parts.push(
      tint(box(T.bedW, T.boardH, T.boardT, T.bedX, boardY, (side * (T.bedD - T.boardT)) / 2), WRECK_COLOR.paintLight),
    );
  }
  for (const axleX of [T.frontAxleX, T.rearAxleX]) {
    for (const side of [1, -1]) {
      parts.push(wheel(T.wheelR, T.wheelW, T.wheelSegments, axleX, T.wheelR, side * T.axleZ));
    }
  }
  parts.push(wheel(T.spareR, T.spareW, T.wheelSegments, T.spareX, T.spareR, T.spareZ, T.spareTilt));
  parts.push(
    tint(
      new THREE.CylinderGeometry(T.hubR, T.hubR, T.hubW, T.wheelSegments)
        .rotateZ(T.spareTilt)
        .translate(T.spareX, T.spareR, T.spareZ),
      WRECK_COLOR.steel,
    ),
  );
  return merge(parts);
}

// A boat washed up on the sand: a long hull with a bow turned 45 degrees so its point reads from above, a raised rim,
// the dark inside, the ribs standing across it, a thwart and broken planks.
function boatGeometry(): THREE.BufferGeometry {
  const B = WRECK_DETAIL.boat;
  const hullTop = B.hullH;
  const parts: THREE.BufferGeometry[] = [
    tint(box(B.hullW, B.hullH, B.hullD, B.hullX, B.hullH / 2, 0), WRECK_COLOR.rust),
    tint(box(B.bowW, B.bowH, B.bowD, B.bowX, B.bowH / 2, 0, B.bowTurn), WRECK_COLOR.rust),
    tint(box(B.holdW, B.holdH, B.holdD, B.holdX, hullTop + B.holdH / 2, 0), WRECK_COLOR.burnt),
    tint(box(B.seatW, B.seatH, B.seatD, B.seatX, hullTop + B.seatH / 2, 0), WRECK_COLOR.wood),
  ];
  for (const side of [1, -1]) {
    parts.push(
      tint(
        box(B.hullW, B.gunwaleH, B.gunwaleT, B.hullX, hullTop + B.gunwaleH / 2, (side * (B.hullD - B.gunwaleT)) / 2),
        WRECK_COLOR.paintLight,
      ),
    );
  }
  parts.push(
    tint(
      box(B.gunwaleT, B.gunwaleH, B.hullD, B.hullX - (B.hullW - B.gunwaleT) / 2, hullTop + B.gunwaleH / 2, 0),
      WRECK_COLOR.paintLight,
    ),
  );
  for (let i = 0; i < B.ribCount; i++) {
    const x = B.holdX + (i - (B.ribCount - 1) / 2) * B.ribGap;
    parts.push(tint(box(B.ribT, B.ribH, B.holdD, x, B.ribY + B.ribH / 2, 0), WRECK_COLOR.wood));
  }
  parts.push(
    tint(box(B.plankW, B.plankH, B.plankD, B.plankX, hullTop + B.plankLift, B.plankZ, B.plankTurn), WRECK_COLOR.paint),
  );
  parts.push(
    tint(
      box(B.plankW * 0.8, B.plankH, B.plankD, B.plankX - 1.8, hullTop + B.plankLift * 0.8, -B.plankZ, -0.4, 0.35),
      WRECK_COLOR.paint,
    ),
  );
  return merge(parts);
}

// A broken armoured car: a chamfered body over two tracks with grousers, the turret knocked askew with its gun out
// toward +x and its hatch open, and side skirts, one hanging loose.
function armorGeometry(): THREE.BufferGeometry {
  const A = WRECK_DETAIL.armor;
  const hullTop = A.hullY + A.hullH;
  const parts: THREE.BufferGeometry[] = [
    tint(
      chamferBoxGeometry(A.hullW, A.hullH, A.hullD, A.hullBevel).translate(0, A.hullY + A.hullH / 2, 0),
      WRECK_COLOR.paint,
    ),
  ];
  for (const side of [1, -1]) {
    parts.push(tint(box(A.trackW, A.trackH, A.trackD, 0, A.trackH / 2, side * A.trackZ), WRECK_COLOR.rustDark));
    for (let i = 0; i < A.links; i++) {
      const x = (i - (A.links - 1) / 2) * (A.trackW / A.links) * 0.8;
      parts.push(tint(box(A.linkW, A.linkH, A.linkD, x, A.trackH + A.linkH / 2, side * A.trackZ), WRECK_COLOR.steel));
    }
    parts.push(
      tint(
        box(A.skirtW, A.skirtH, A.skirtT, A.skirtX, A.hullY + A.skirtH / 2, side * A.skirtZ, 0, side * A.skirtTilt),
        WRECK_COLOR.paintLight,
      ),
    );
  }
  const turret = merge([
    tint(chamferBoxGeometry(A.turretW, A.turretH, A.turretD, A.turretBevel), WRECK_COLOR.burnt),
    tint(box(A.gunL, A.gunT, A.gunD, A.gunX, 0, 0), WRECK_COLOR.burntAsh),
    tint(
      new THREE.CylinderGeometry(A.hatchR, A.hatchR, A.hatchH, 8).translate(0, A.turretH / 2 + A.hatchH / 2, 0),
      WRECK_COLOR.steel,
    ),
  ]);
  turret.rotateZ(A.turretTilt);
  turret.rotateY(A.turretTurn);
  turret.translate(A.turretX, hullTop + A.turretH / 2 - A.turretDrop, 0);
  parts.push(turret);
  return merge(parts);
}

// Puts a shape's middle over the item's place and its lowest point on the ground without stretching it, so a wreck
// sits at its own size inside PROP_SIZE.wreck's box.
function seat(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox;
  if (bounds === null) return geometry;
  const center = bounds.getCenter(new THREE.Vector3());
  return geometry.translate(-center.x, -bounds.min.y, -center.z);
}

const WRECK_SHAPES: Record<WreckKind, () => THREE.BufferGeometry> = {
  truck: () => seat(truckGeometry()),
  boat: () => seat(boatGeometry()),
  armor: () => seat(armorGeometry()),
};

// A low wall with a broken end, a bar left in it and a crack down the face.
function lowWallGeometry(): THREE.BufferGeometry {
  const D = DEFENSE_DETAIL.lowWall;
  const hw = D.bodyW / 2;
  const lowerH = Math.max(0, D.bodyH - D.chipH);
  return merge([
    box(D.bodyW, lowerH, D.bodyD, 0, lowerH / 2, 0),
    box(D.bodyW - D.chipW, D.chipH, D.bodyD, -D.chipW / 2, lowerH + D.chipH / 2, 0),
    // the bar's angle is a shape dimension, kept here rather than in the table
    tint(
      new THREE.BoxGeometry(D.rebarLength, D.rebar, D.rebar)
        .rotateZ(0.18)
        .translate(hw - D.chipW * 0.5, lowerH, D.bodyD * 0.2),
      DEFENSE_COLOR.rebar,
    ),
    tint(
      box(D.crack, D.crackLength, 0.02, D.crackX, D.bodyH * D.crackYShare, D.bodyD / 2 + 0.015, 0, D.crackTurn),
      DEFENSE_COLOR.crack,
    ),
  ]);
}

// A flight of stairs drawn as a slope (its rects are steps, but a slope reads better from afar): a box whose near top
// edge is lowered to the ground, so the top climbs towards -z and meets each step's far edge.
function stairsGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(8, 6, 13.5);
  geometry.translate(0, 3, 0);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    if (at.getZ(i) > 0 && at.getY(i) > 0) at.setY(i, 0);
  }
  geometry.computeVertexNormals();
  return tint(geometry, 0xffffff);
}

// A wedge for a ramp: the low edge on the ground at +z, the high edge at -z, a slanted top and two triangular sides.
// Its corners are laid out by hand so every face keeps its own normal; the slanted face then points up and towards +z
// instead of taking the near-horizontal normal a box's face would leave.
function rampGeometry(): THREE.BufferGeometry {
  const hw = PROP_SIZE.ramp.w / 2;
  const h = PROP_SIZE.ramp.h;
  const hd = PROP_SIZE.ramp.d / 2;
  // a: the low edge (+z, y 0); b: the high edge's foot (-z, y 0); c: the high edge's top (-z, y h)
  const a0 = [-hw, 0, hd];
  const a1 = [hw, 0, hd];
  const b0 = [-hw, 0, -hd];
  const b1 = [hw, 0, -hd];
  const c0 = [-hw, h, -hd];
  const c1 = [hw, h, -hd];
  const positions = [
    // the slanted top (up and towards +z)
    ...a0,
    ...a1,
    ...c1,
    ...a0,
    ...c1,
    ...c0,
    // the two triangular sides
    ...a0,
    ...c0,
    ...b0,
    ...a1,
    ...b1,
    ...c1,
    // the high end and the bottom
    ...b0,
    ...c1,
    ...b1,
    ...b0,
    ...c0,
    ...c1,
    ...a0,
    ...b0,
    ...b1,
    ...a0,
    ...b1,
    ...a1,
  ];
  // The concrete picture (view/surfaces.ts) needs UVs: across the width for u, and up the climb (the run plus the
  // height, so the slanted face and the high end both get their share) for v.
  const uvs: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    uvs.push((x + hw) / (2 * hw), (hd - z + y) / (2 * hd + h));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return tint(geometry, 0xffffff);
}

const SHAPES: Record<Exclude<PropKind, 'tile' | 'wreck'>, () => THREE.BufferGeometry> = {
  hedgehog: () => fitBox(hedgehogGeometry(), PROP_SIZE.hedgehog),
  block: () => fitBox(blockGeometry(), PROP_SIZE.block),
  bunker: () => fitBox(bunkerGeometry(), PROP_SIZE.bunker),
  seawall: () => fitBox(seawallGeometry(), PROP_SIZE.seawall),
  cliff: () => fitBox(cliffGeometry(), PROP_SIZE.cliff),
  crater: () => fitBox(craterGeometry(), PROP_SIZE.crater),
  lowWall: () => fitBox(lowWallGeometry(), PROP_SIZE.lowWall),
  stairs: () => fitBox(stairsGeometry(), PROP_SIZE.stairs),
  ramp: () => fitBox(rampGeometry(), PROP_SIZE.ramp),
  fortWall: () => fitBox(fortWallGeometry(), PROP_SIZE.fortWall),
};

const UP = new THREE.Vector3(0, 1, 0);

const BREAK_TINT = 0xd2402e; // the red a breakable prop leans towards
export const BROKEN_SCALE_Y = 0.2; // how far the original copy is squashed before it is buried under the rubble
export const BROKEN_SINK = 0.05; // how far below the ground the squashed copy's top is pushed, as a share of its height
export const BROKEN_COLOR = 0x2a2622; // the dark colour the buried copy keeps, in case a sliver shows

// How close a copy's place must be to a prop's own x and z for it to be that prop's copy (m).
const SLOT_TOLERANCE = 0.01;

// The ground: one plane over all the tiles, so the sand's picture repeats in the world's metres and no tile seam shows.
// Its vertex colour fades from the dry sand inland to the wet sand within reach of the sea.
function addGround(group: THREE.Group, items: Prop[]) {
  if (items.length === 0) return; // no tiles: no plane (the bounds below would stay infinite and give a NaN size)
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const item of items) {
    minX = Math.min(minX, item.x - TILE_SIZE / 2);
    maxX = Math.max(maxX, item.x + TILE_SIZE / 2);
    minZ = Math.min(minZ, item.z - TILE_SIZE / 2);
    maxZ = Math.max(maxZ, item.z + TILE_SIZE / 2);
  }
  const width = maxX - minX,
    depth = maxZ - minZ;
  const geometry = new THREE.PlaneGeometry(width, depth, 1, SAND_SURFACE.wetRows)
    .rotateX(-Math.PI / 2)
    .translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const at = geometry.getAttribute('position'),
    uv = geometry.getAttribute('uv'),
    colors = new Float32Array(at.count * 3);
  const dry = new THREE.Color(DRY_SAND_COLOR),
    wet = new THREE.Color(WET_SAND_COLOR),
    wetR = wet.r / dry.r,
    wetG = wet.g / dry.g,
    wetB = wet.b / dry.b;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i),
      z = at.getZ(i);
    uv.setXY(i, x / SAND_SURFACE.repeatM, z / SAND_SURFACE.repeatM);
    const inland = Math.max(0, Math.min(1, (maxZ - z) / SAND_SURFACE.wetBand));
    const wetness = 1 - inland * inland * (3 - 2 * inland); // smooth: wet at the sea's edge, dry inland
    colors[i * 3] = 1 + (wetR - 1) * wetness;
    colors[i * 3 + 1] = 1 + (wetG - 1) * wetness;
    colors[i * 3 + 2] = 1 + (wetB - 1) * wetness;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, groundMaterial());
  mesh.name = 'tile';
  group.add(mesh);
}

// The size, turn and stretch a crater takes from its place: the same numbers every time the map is built, so a hole
// keeps its look between visits and neighbours do not share a rim.
function craterLook(item: Prop): { size: number; turn: number; stretch: number } {
  const seed = (Math.round(item.x * 10) * 73856093) ^ (Math.round(item.z * 10) * 19349663);
  const rng = createRng(seed >>> 0);
  return {
    size: 0.8 + rng.next() * 0.4,
    turn: rng.next() * Math.PI * 2,
    stretch: 0.94 + rng.next() * 0.12,
  };
}

// One instanced mesh per kind, with each copy's place, turn and size in its matrix. A kind with a breakable prop gets an
// instance colour for every copy (white material, the kind's colour in the buffer), so the breakable ones can lean red
// without adding a draw. A kind with a surface picture always carries its colour that way, so one shared material can
// serve several kinds.
function addInstances(
  group: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: Prop[],
  baseColor: number,
  colored: boolean,
) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.name = name;
  const matrix = new THREE.Matrix4(),
    at = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    size = new THREE.Vector3(),
    base = new THREE.Color(baseColor),
    breakColor = base.clone().lerp(new THREE.Color(BREAK_TINT), 0.45);
  items.forEach((item, i) => {
    // a crater takes its size, turn and stretch from its place (craterLook); every other kind stands as the map puts it
    const look = name === 'crater' ? craterLook(item) : null;
    const scale = item.scale * (look?.size ?? 1);
    at.set(item.x, 0, item.z);
    turn.setFromAxisAngle(UP, item.yaw + (look?.turn ?? 0));
    size.set(scale * (look?.stretch ?? 1), scale, scale / (look?.stretch ?? 1));
    matrix.compose(at, turn, size);
    mesh.setMatrixAt(i, matrix);
    if (colored) mesh.setColorAt(i, item.breakable === true ? breakColor : base);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);
}

// The wrecks split into one instanced mesh per shape: each shape has its own material, and the vertex colours carry the
// rust, soot and peeled paint. Three draws replace the one the old single shape had.
function addWreckKind(group: THREE.Group, items: Prop[]) {
  const byShape = new Map<WreckKind, Prop[]>();
  for (const item of items) {
    const shape = wreckKindAt(item.x, item.z);
    const list = byShape.get(shape);
    if (list) list.push(item);
    else byShape.set(shape, [item]);
  }
  for (const shape of WRECK_KINDS) {
    const list = byShape.get(shape);
    if (!list) continue;
    addInstances(group, 'wreck', WRECK_SHAPES[shape](), surfaceMaterial(WRECK_SURFACE[shape]), list, 0xffffff, true);
  }
}

function addKind(group: THREE.Group, kind: PropKind, items: Prop[]) {
  if (kind === 'tile') {
    addGround(group, items);
    return;
  }
  if (kind === 'wreck') {
    addWreckKind(group, items);
    return;
  }
  const surface = KIND_SURFACE[kind];
  const tinted = items.some(item => item.breakable === true);
  const colored = surface !== undefined || tinted;
  const material = surface
    ? surfaceMaterial(surface)
    : new THREE.MeshLambertMaterial({ color: tinted ? 0xffffff : KIND_COLOR[kind] });
  addInstances(group, kind, SHAPES[kind](), material, items, KIND_COLOR[kind], colored);
}

// The whole beach: the items grouped by kind, built, and split into chunks when asked.
export function buildOutdoor(items: Prop[], opts: OutdoorBuildOpts): OutdoorBuild {
  const start = performance.now();
  const group = new THREE.Group();
  group.name = 'outdoor';

  const byKind = new Map<PropKind, Prop[]>();
  for (const item of items) {
    const list = byKind.get(item.kind);
    if (list) list.push(item);
    else byKind.set(item.kind, [item]);
  }
  for (const kind of KINDS) {
    const list = byKind.get(kind);
    if (list) addKind(group, kind, list);
  }

  // A kind in WHOLE_KINDS stays one mesh when the rest are split: its copies are few and spread over the whole map, so
  // chunks would turn one draw into one per chunk in view (the fortress's twenty walls, SB-2052)
  const whole = group.children.filter(child => WHOLE_KINDS.includes(child.name as PropKind));
  for (const mesh of whole) group.remove(mesh);
  const chunks = opts.chunk > 0 ? chunkInstances(group, opts.chunk, opts.chunkMin) : [];
  for (const mesh of whole) group.add(mesh);
  // The chunks remake the matrices, so a prop is found by its kind and its place, not by an index.
  const slots = new Map<Prop, PropSlot>();
  for (const item of items) {
    if (item.breakable !== true && item.collapse !== true && opts.slotProps?.has(item) !== true) continue;
    const slot = findSlot(group, item);
    if (slot) slots.set(item, slot);
  }
  // The rubble stands outside the chunks: one mesh per material (and one for the scorch) whatever the number broken, so
  // a broken prop never adds a draw and the chunks do not cut the pile into more.
  if (opts.rubble) group.add(opts.rubble.group);
  return { group, chunks, slots, rubble: opts.rubble ?? null, build: performance.now() - start };
}

// The copy of `prop` under `group` (inside the chunk roots too), or null when none is that close to its place.
export function findSlot(group: THREE.Group, prop: Prop): PropSlot | null {
  const matrix = new THREE.Matrix4(),
    at = new THREE.Vector3();
  let found: PropSlot | null = null;
  group.traverse(child => {
    if (found || !(child instanceof THREE.InstancedMesh) || child.name !== prop.kind) return;
    for (let i = 0; i < child.count; i++) {
      child.getMatrixAt(i, matrix);
      at.setFromMatrixPosition(matrix);
      if (Math.abs(at.x - prop.x) > SLOT_TOLERANCE || Math.abs(at.z - prop.z) > SLOT_TOLERANCE) continue;
      found = { mesh: child, index: i };
      return;
    }
  });
  return found;
}

// Buried the original copy and leaves the kind's rubble where it stood: the same meshes, so the number of draws does
// not grow with the number of broken props. The copy is squashed and pushed so its top sits below the ground, out of
// sight under the pile; its dark colour is kept only in case a sliver shows.
export function breakPropSlot(slot: PropSlot, rubble: RubbleSet | null = null): void {
  const matrix = new THREE.Matrix4(),
    at = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    size = new THREE.Vector3();
  slot.mesh.getMatrixAt(slot.index, matrix);
  matrix.decompose(at, turn, size);
  const kind = slot.mesh.name as PropKind;
  const prop = PROP_SIZE[kind];
  const groundY = at.y;
  const height = prop ? prop.h * size.y : 0;
  size.y *= BROKEN_SCALE_Y;
  at.y = groundY - height * (BROKEN_SCALE_Y + BROKEN_SINK);
  matrix.compose(at, turn, size);
  slot.mesh.setMatrixAt(slot.index, matrix);
  slot.mesh.instanceMatrix.needsUpdate = true;
  if (slot.mesh.instanceColor) {
    slot.mesh.setColorAt(slot.index, new THREE.Color(BROKEN_COLOR));
    slot.mesh.instanceColor.needsUpdate = true;
  }
  const material = prop ? RUBBLE_OF[kind] : null;
  if (material && rubble) {
    rubble.add(material, new THREE.Vector3(at.x, groundY, at.z), turn, prop.w * size.x, prop.d * size.z);
  }
}

// The colours a rubble piece takes: the material's own tone, its dark and light tones, and the steel left in it.
const RUBBLE_SHADE: Record<RubbleMaterial, Record<RubbleShade, number>> = {
  concrete: {
    base: RUBBLE_COLOR.concrete,
    dark: RUBBLE_COLOR.concreteDark,
    light: RUBBLE_COLOR.concreteLight,
    steel: RUBBLE_COLOR.steel,
  },
  iron: {
    base: RUBBLE_COLOR.iron,
    dark: RUBBLE_COLOR.ironDark,
    light: RUBBLE_COLOR.ironLight,
    steel: RUBBLE_COLOR.steel,
  },
  wood: {
    base: RUBBLE_COLOR.wood,
    dark: RUBBLE_COLOR.woodDark,
    light: RUBBLE_COLOR.wood,
    steel: RUBBLE_COLOR.steel,
  },
};

// The picture each material's rubble wears (view/surfaces.ts).
const RUBBLE_SURFACE: Record<RubbleMaterial, SurfaceName> = { concrete: 'concrete', iron: 'rust', wood: 'wood' };

// One piece of a material's rubble, at its place in the 1 m footprint.
function rubblePiece(piece: RubblePiece, material: RubbleMaterial): THREE.BufferGeometry {
  const geometry =
    piece.cut > 0
      ? chamferBoxGeometry(piece.w, piece.h, piece.d, piece.cut)
      : new THREE.BoxGeometry(piece.w, piece.h, piece.d);
  if (piece.turnZ) geometry.rotateZ(piece.turnZ);
  if (piece.turnY) geometry.rotateY(piece.turnY);
  geometry.translate(piece.x, piece.y, piece.z);
  return tint(geometry, RUBBLE_SHADE[material][piece.shade]);
}

// All of a material's pieces joined into one shape: one copy of the rubble is one draw.
function rubbleGeometry(material: RubbleMaterial): THREE.BufferGeometry {
  return merge(RUBBLE_DETAIL[material].pieces.map(piece => rubblePiece(piece, material)));
}

// A flat square for the burnt ground under a broken thing, carrying the pool picture's soft round edge (surfaces.ts).
function scorchGeometry(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
}

// The rubble and the scorch share their surface materials with the props (three's material cache is by name), and an
// InstancedMesh with an instance colour needs its buffer on every draw: a white colour for the whole capacity keeps the
// shared material's shader the same whether or not an individual mesh has ever been coloured.
function fillInstanceWhite(mesh: THREE.InstancedMesh, capacity: number): void {
  mesh.instanceColor = new THREE.BufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
}

// Where broken props and targets are drawn: one instanced mesh per material and one for the scorch, all built with the
// number the map could break, so nothing is added to the scene when one breaks. The caller adds the group to the world.
export class RubbleSet {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<RubbleMaterial, THREE.InstancedMesh>();
  private readonly capacity = new Map<RubbleMaterial, number>();
  private readonly scorch: THREE.InstancedMesh | null;

  constructor(capacity: Readonly<Record<RubbleMaterial, number>>) {
    this.group.name = 'rubble';
    let total = 0;
    for (const material of ['concrete', 'iron', 'wood'] as const) {
      const count = Math.max(0, Math.floor(capacity[material]));
      if (count === 0) continue;
      total += count;
      this.capacity.set(material, count);
      const mesh = new THREE.InstancedMesh(rubbleGeometry(material), surfaceMaterial(RUBBLE_SURFACE[material]), count);
      mesh.name = `rubble-${material}`;
      fillInstanceWhite(mesh, count);
      mesh.count = 0;
      mesh.visible = false;
      // the copies stand all over the map, so the shape's own bounds do not tell the renderer where they are
      mesh.frustumCulled = false;
      this.meshes.set(material, mesh);
      this.group.add(mesh);
    }
    this.scorch = total > 0 ? new THREE.InstancedMesh(scorchGeometry(), scorchMaterial(), total) : null;
    if (this.scorch) {
      this.scorch.name = 'rubble-scorch';
      fillInstanceWhite(this.scorch, total);
      this.scorch.count = 0;
      this.scorch.visible = false;
      this.scorch.frustumCulled = false;
      this.scorch.renderOrder = 1;
      this.group.add(this.scorch);
    }
  }

  // Adds one pile of `material` under a thing `w` by `d` metres across, here and turned this way, with a scorched ring
  // on the ground at `at`. A set built without room for it (no such prop in the map) leaves it out rather than growing.
  add(material: RubbleMaterial, at: THREE.Vector3, turn: THREE.Quaternion, w: number, d: number): void {
    const mesh = this.meshes.get(material);
    const capacity = this.capacity.get(material) ?? 0;
    if (!mesh || mesh.count >= capacity) return;
    const spread = RUBBLE_DETAIL.spread;
    const matrix = new THREE.Matrix4();
    matrix.compose(
      at,
      turn,
      new THREE.Vector3(
        Math.max(0.01, w * spread),
        Math.max(0.01, Math.min(w, d) * spread),
        Math.max(0.01, d * spread),
      ),
    );
    mesh.setMatrixAt(mesh.count, matrix);
    mesh.count++;
    mesh.visible = true;
    mesh.instanceMatrix.needsUpdate = true;
    this.addScorch(at, Math.max(w, d) * SCORCH_DETAIL.share);
  }

  private addScorch(at: THREE.Vector3, radius: number): void {
    if (!this.scorch || this.scorch.count >= this.scorch.instanceMatrix.count) return;
    const matrix = new THREE.Matrix4();
    matrix.compose(
      new THREE.Vector3(at.x, at.y + SCORCH_DETAIL.y, at.z),
      new THREE.Quaternion(),
      new THREE.Vector3(radius * 2, 1, radius * 2),
    );
    this.scorch.setMatrixAt(this.scorch.count, matrix);
    this.scorch.count++;
    this.scorch.visible = true;
    this.scorch.instanceMatrix.needsUpdate = true;
  }
}

// The mission's targets, each a shape with its own colour so the four kinds are told apart from above: a low wide
// pillbox, a pile of crates for the depot, a base and barrel for the gun, and a square magazine.
// A pillbox is built in view/pillboxModel.ts (SB-2050): one shape, so it is still one draw.
function pillboxTargetGeometry(): THREE.BufferGeometry {
  return pillboxGeometry();
}

function depotTargetGeometry(): THREE.BufferGeometry {
  return merge([box(4, 2, 4, -2, 1, 0), box(4, 2, 4, 2, 1, 0.5), box(4, 2, 4, 0, 3, 0.2), box(2, 1.4, 2, -2, 2.7, -1)]);
}

function gunTargetGeometry(): THREE.BufferGeometry {
  return merge([box(4, 1.4, 4, 0, 0.7, 0), box(1.2, 1.2, 5, 0, 1.7, 1.5)]);
}

function magazineTargetGeometry(): THREE.BufferGeometry {
  return merge([box(7, 4, 7, 0, 2, 0), box(8, 0.7, 8, 0, 4.3, 0), box(2, 2, 1, 0, 1, 4)]);
}

// The fortress's heavy machine-gun nest is built in view/fortGunModel.ts (SB-2052): one shape, so it is still one draw.
function fortressGunTargetGeometry(): THREE.BufferGeometry {
  return fortGunGeometry();
}

const TARGET_SHAPES: Record<TargetKind, () => THREE.BufferGeometry> = {
  pillbox: () => fitBox(pillboxTargetGeometry(), TARGET_SIZE.pillbox),
  depot: () => fitBox(depotTargetGeometry(), TARGET_SIZE.depot),
  gun: () => fitBox(gunTargetGeometry(), TARGET_SIZE.gun),
  magazine: () => fitBox(magazineTargetGeometry(), TARGET_SIZE.magazine),
  fortressGun: () => fitBox(fortressGunTargetGeometry(), TARGET_SIZE.fortressGun),
};

const TARGET_COLORS: Record<TargetKind, number> = {
  pillbox: 0xc4c0b8, // the concrete's own grey; the red of the target mark is a vertex colour (view/pillboxModel.ts)
  depot: 0xd4a017,
  gun: 0x3f6f8f,
  magazine: 0x7a4fa0,
  fortressGun: 0xc4c0b8, // the concrete's own grey, like the pillbox's; the metal and the red and white are vertex colours
};

// The surface each target wears; its own colour still tells the kinds apart from above.
const TARGET_SURFACE: Record<TargetKind, SurfaceName> = {
  pillbox: 'concrete',
  depot: 'wood',
  gun: 'rust',
  magazine: 'concrete',
  fortressGun: 'concrete',
};

// The mission's targets as one group, each turned the way the map says.
export function buildTargets(targets: readonly TargetPlace[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'targets';
  for (const target of targets) {
    const mesh = new THREE.Mesh(
      TARGET_SHAPES[target.kind](),
      targetMaterial(TARGET_SURFACE[target.kind], TARGET_COLORS[target.kind]),
    );
    mesh.name = target.id;
    mesh.position.set(target.x, target.y ?? 0, target.z);
    mesh.rotation.y = target.yaw;
    group.add(mesh);
  }
  return group;
}
