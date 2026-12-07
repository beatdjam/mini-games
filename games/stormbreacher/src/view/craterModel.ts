// The shell hole's shape (SB-2410), shared by the hand map's craters and the battle's (SB-2414): a shallow bowl whose
// floor sinks into a dark bottom, ringed by a crest of thrown-up earth. Its outer skirt meets the ground at the sand's
// own colour, and the crest is baked uneven so each copy's turn shows a different stretch of collapsed rim.
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng } from '@engine/core/index.ts';
import { CRATER_COLOR } from '../data/colors.ts';
import { DEFENSE_DETAIL } from '../data/defenses.ts';

// The raw bowl's outer radius (m): the hand map's crater is fit to PROP_SIZE.crater, and the battle scales this shape by
// the hole's radius over it.
export const CRATER_MODEL_RADIUS = DEFENSE_DETAIL.crater.radius;
// The dark floor's edge, as a share of the radius: water is kept inside it.
export const CRATER_FLOOR_SHARE = DEFENSE_DETAIL.crater.floor;
// The floor's height above the ground (m, model units): water sits just above it.
export const CRATER_FLOOR_Y = DEFENSE_DETAIL.crater.floorY;

// Puts one colour on every vertex, so a shape with several colours still draws in one instance. The surface materials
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

const CRATER_SEED = 0x2410cafe; // the crater's own stream, so the game's random sequence is untouched

// A shell crater: a shallow bowl whose floor sinks into a dark bottom, ringed by a crest of thrown-up earth. Its outer
// skirt meets the sand at ground level in the sand's own colour, and the crest is baked uneven so each copy's turn shows
// a different stretch of collapsed rim.
export function craterGeometry(): THREE.BufferGeometry {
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
  return BufferGeometryUtils.mergeBufferGeometries(parts);
}

// The turn a hole takes from its place, as the hand map's craterLook does: the same place gives the same turn every time,
// so neighbours do not share a rim. It draws from a stream of its own, never the game's.
export function craterTurn(x: number, z: number): number {
  const seed = (Math.round(x * 10) * 73856093) ^ (Math.round(z * 10) * 19349663);
  return createRng(seed >>> 0).next() * Math.PI * 2;
}
