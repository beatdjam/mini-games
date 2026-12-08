// The shape tools of render/mechShapes.ts and render/modelKit.ts: each shape is one geometry of a known size and
// triangle count, it fits the box it is given, and the same seed builds the same model.
import { expect, test } from 'vitest';
import * as THREE from 'three';
import {
  bakeGeometry,
  boltsGeometry,
  flameGeometry,
  mergeShapes,
  pistonGeometry,
  plateGeometry,
  projectUV,
  ringGeometry,
  tubeGeometry,
} from '../src/render/mechShapes.ts';
import { createKit, sequence } from '../src/render/modelKit.ts';

const triangles = (geometry: THREE.BufferGeometry): number =>
  (geometry.index === null ? geometry.getAttribute('position').count : geometry.index.count) / 3;

function sizeOf(geometry: THREE.BufferGeometry): THREE.Vector3 {
  geometry.computeBoundingBox();
  return geometry.boundingBox!.getSize(new THREE.Vector3());
}

const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

test('a plate fills exactly its width, height and depth, and the taper keeps the box it started with', () => {
  const plain = plateGeometry(2, 1, 0.6, 0.1);
  const size = sizeOf(plain);
  // the bevel sits inside the size asked for
  expect(size.x).toBeLessThanOrEqual(2 + 1e-6);
  expect(size.x).toBeGreaterThan(1.8);
  expect(size.y).toBeLessThanOrEqual(1 + 1e-6);
  expect(size.y).toBeGreaterThan(0.9);
  expect(size.z).toBeLessThanOrEqual(0.6 + 1e-6);
  expect(size.z).toBeGreaterThan(0.5);
  expect(triangles(plain)).toBeGreaterThan(0);
  // the same size and count each time it is built
  const again = plateGeometry(2, 1, 0.6, 0.1);
  expect(Array.from(again.getAttribute('position').array)).toEqual(Array.from(plain.getAttribute('position').array));
  // a top taper narrows the top but leaves the bottom at the width given
  const tapered = plateGeometry(2, 1, 0.6, 0.1, 1, { top: 0.5 });
  const taperedSize = sizeOf(tapered);
  expect(taperedSize.x).toBeLessThanOrEqual(2 + 1e-6);
  expect(taperedSize.x).toBeGreaterThan(1.8);
  expect(taperedSize.y).toBeLessThanOrEqual(1 + 1e-6);
  expect(taperedSize.y).toBeGreaterThan(0.9);
  expect(taperedSize.z).toBeLessThanOrEqual(0.6 + 1e-6);
  expect(taperedSize.z).toBeGreaterThan(0.5);
});

test('a tube keeps its radius and length on each axis', () => {
  const up = tubeGeometry(0.25, 2, 'y');
  const upSize = sizeOf(up);
  near(upSize.x, 0.5);
  near(upSize.y, 2);
  near(upSize.z, 0.5);
  expect(triangles(up)).toBe(48);
  const along = sizeOf(tubeGeometry(0.25, 2, 'x'));
  near(along.x, 2);
  near(along.y, 0.5);
  near(along.z, 0.5);
});

test('a ring lies across its axis with the tube it was given', () => {
  const flat = sizeOf(ringGeometry(0.5, 0.1, 'z'));
  expect(flat.x).toBeLessThanOrEqual(1.2 + 1e-6);
  expect(flat.x).toBeGreaterThan(1.1);
  expect(flat.y).toBeLessThanOrEqual(1.2 + 1e-6);
  expect(flat.y).toBeGreaterThan(1.1);
  expect(flat.z).toBeLessThanOrEqual(0.2 + 1e-6);
  expect(flat.z).toBeGreaterThan(0.1);
  expect(triangles(ringGeometry(0.5, 0.1, 'z'))).toBe(216);
  const side = sizeOf(ringGeometry(0.5, 0.1, 'y'));
  expect(side.x).toBeLessThanOrEqual(1.2 + 1e-6);
  expect(side.x).toBeGreaterThan(1.1);
  expect(side.y).toBeLessThanOrEqual(0.2 + 1e-6);
  expect(side.y).toBeGreaterThan(0.1);
  expect(side.z).toBeLessThanOrEqual(1.2 + 1e-6);
  expect(side.z).toBeGreaterThan(1.1);
});

test('a piston runs its length along the axis, and its sleeve, rod and eyes add up', () => {
  const piston = pistonGeometry(0.1, 2, 'y');
  const size = sizeOf(piston);
  // the eyes at the ends reach a little past the length
  expect(size.y).toBeLessThanOrEqual(2.1);
  expect(size.y).toBeGreaterThan(2);
  expect(size.x).toBeLessThan(2);
  expect(size.z).toBeLessThan(2);
  expect(triangles(piston)).toBe(456);
  const lying = sizeOf(pistonGeometry(0.1, 2, 'x'));
  expect(lying.x).toBeLessThanOrEqual(2.1);
  expect(lying.x).toBeGreaterThan(2);
});

test('a ring of bolts puts each head on the circle and stays inside it', () => {
  const bolts = boltsGeometry(0.3, 6, 0.05, 'y');
  const size = sizeOf(bolts);
  expect(size.x).toBeLessThanOrEqual(0.7 + 1e-6);
  expect(size.x).toBeGreaterThan(0.68);
  expect(size.z).toBeLessThanOrEqual(0.7 + 1e-6);
  expect(size.z).toBeGreaterThan(0.6);
  near(size.y, 0.07);
  expect(triangles(bolts)).toBe(144);
});

test('a flame starts at zero and runs the length given', () => {
  const flame = flameGeometry(0.2, 1.5, 8);
  flame.computeBoundingBox();
  const box = flame.boundingBox!;
  near(box.min.z, 0);
  near(box.max.z, 1.5);
  near(box.max.x - box.min.x, 0.4);
  near(box.max.y - box.min.y, 0.4);
  expect(triangles(flame)).toBe(16);
});

test('bake puts a shape where it is asked, and projectUV writes one uv for every vertex', () => {
  const baked = bakeGeometry(tubeGeometry(0.25, 2, 'y'), [1, 2, 3]);
  baked.computeBoundingBox();
  const middle = baked.boundingBox!.getCenter(new THREE.Vector3());
  near(middle.x, 1);
  near(middle.y, 2);
  near(middle.z, 3);
  const geometry = projectUV(plateGeometry(2, 1, 0.6, 0.1), 2);
  const uv = geometry.getAttribute('uv');
  expect(uv.count).toBe(geometry.getAttribute('position').count);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i < position.count; i++) {
    const ax = Math.abs(normal.getX(i));
    const ay = Math.abs(normal.getY(i));
    const az = Math.abs(normal.getZ(i));
    const [u, v] =
      ax >= ay && ax >= az
        ? [position.getZ(i), position.getY(i)]
        : ay >= az
          ? [position.getX(i), position.getZ(i)]
          : [position.getX(i), position.getY(i)];
    near(uv.getX(i), u / 2);
    near(uv.getY(i), v / 2);
  }
});

test('mergeShapes joins shapes into one, with a group per shape when asked', () => {
  const a = plateGeometry(1, 1, 1, 0.05);
  const b = tubeGeometry(0.2, 1, 'y');
  const merged = mergeShapes([a, b]);
  expect(merged.getAttribute('position').count).toBe(
    a.getAttribute('position').count + b.getAttribute('position').count,
  );
  const groups = mergeShapes([a, b], true);
  expect(groups.groups).toHaveLength(2);
  expect(() => mergeShapes([])).toThrow(/at least one shape/);
});

test('a kit builds one coloured geometry that fits the box it is given and repeats with its seed', () => {
  // the same sequence of draws gives the same numbers
  const rand = sequence(7);
  const again = sequence(7);
  for (let i = 0; i < 20; i++) expect(rand()).toBe(again());

  const build = () => {
    const kit = createKit(7);
    const color = kit.hex(0x808080);
    kit.box(0, 2, 0, 1, -1, 1, color);
    kit.rod([0, 1, 0], [0, 2, 0], 0.1, 0.1, 8, color);
    kit.bag([1, 0.5, 0], [1, 1, 1], 0, 0, color);
    kit.darken(0, 1, 0.7);
    return kit;
  };
  const kit = build();
  const geometry = kit.geometry();
  expect(triangles(geometry)).toBe(kit.count());
  expect(kit.count()).toBeGreaterThan(12);
  expect(geometry.getAttribute('color').count).toBe(geometry.getAttribute('position').count);
  expect(geometry.getAttribute('uv').count).toBe(geometry.getAttribute('position').count);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  // the box, the rod on it and the bag at (1, 0.5, 0) all stay within 0.5 m of the box's own sides
  expect(box.min.x).toBeGreaterThanOrEqual(-0.5);
  expect(box.max.x).toBeLessThanOrEqual(2.5);
  expect(box.min.y).toBeGreaterThanOrEqual(-0.5);
  expect(box.max.y).toBeLessThanOrEqual(2.5);
  expect(box.min.z).toBeGreaterThanOrEqual(-1.5);
  expect(box.max.z).toBeLessThanOrEqual(1.5);
  // the same seed gives the same vertices, colours and uvs
  const other = build().geometry();
  for (const name of ['position', 'normal', 'uv', 'color'])
    expect(Array.from(other.getAttribute(name).array), name).toEqual(Array.from(geometry.getAttribute(name).array));
});

test('a kit lays a decal flat on the face it is given', () => {
  const kit = createKit(3);
  const color = kit.hex(0xffffff);
  const face = kit.face([0, 1, 0], [1, 0, 0], [0, 0, 1]);
  kit.decal(
    face,
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
    0.1,
    color,
  );
  expect(kit.count()).toBe(2);
  const geometry = kit.geometry();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  near(box.min.z, 0.1);
  near(box.max.z, 0.1);
  near(box.min.y, -1);
  near(box.max.y, 1);
  near(box.min.x, -1);
  near(box.max.x, 1);
});
