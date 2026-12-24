// Every model shape is built from geometry: each one has vertices and none of them are NaN.
import * as THREE from 'three';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { battery, craft, mech, mortarPit, parts, pillbox, shield } from '../../src/view/models.ts';
import type { BuildGeometries } from '../../src/view/geo.ts';

const mat = new THREE.MeshBasicMaterial();
const glow = new THREE.MeshBasicMaterial();

function hasNaN(geometry: THREE.BufferGeometry): boolean {
  for (const attribute of Object.values(geometry.attributes)) {
    const values = attribute.array;
    for (let i = 0; i < values.length; i++) {
      if (Number.isNaN(values[i])) return true;
    }
  }
  const index = geometry.index;
  if (index) {
    for (let i = 0; i < index.array.length; i++) {
      if (Number.isNaN(index.array[i])) return true;
    }
  }
  return false;
}

function checkGeometry(name: string, geometry: THREE.BufferGeometry): number {
  const position = geometry.getAttribute('position');
  expect(position, `${name}: position`).toBeDefined();
  expect(position.count, `${name}: vertex count`).toBeGreaterThan(0);
  expect(hasNaN(geometry), `${name}: NaN`).toBe(false);
  return position.count;
}

function checkObject(name: string, root: THREE.Object3D): void {
  let vertices = 0;
  root.traverse(object => {
    if (object instanceof THREE.Mesh) vertices += checkGeometry(name, object.geometry);
  });
  expect(vertices, `${name}: total vertices`).toBeGreaterThan(0);
}

function checkParts(name: string, geometries: BuildGeometries): void {
  expect(geometries.solid, `${name}: solid`).not.toBeNull();
  if (geometries.solid) checkGeometry(`${name} solid`, geometries.solid);
  if (geometries.glow) checkGeometry(`${name} glow`, geometries.glow);
}

beforeAll(() => {
  const context = {
    fillStyle: '',
    globalCompositeOperation: '',
    fillRect: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: (kind: string) => (kind === '2d' ? context : null),
  };
  vi.stubGlobal('document', {
    createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`unexpected element: ${tag}`);
      return canvas;
    },
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const shapes: [string, () => THREE.Object3D][] = [
  ['mech', () => mech(mat, glow).root],
  ['mech bare', () => mech(mat, glow, { bare: true, pods: false }).root],
  ['mech twin', () => mech(mat, glow, { twin: true }).root],
  ['craft', () => craft(mat, glow).root],
  ['pillbox', () => pillbox(mat, glow)],
  ['mortarPit', () => mortarPit(mat, glow)],
  ['shield', () => shield(mat, glow).root],
  ['battery', () => battery(mat, glow).root],
];

test.each(shapes)('%s has vertices without NaN', (_name, make) => {
  checkObject(_name, make());
});

const partShapes: [string, () => BuildGeometries][] = Object.entries(parts);

test.each(partShapes)('parts.%s has vertices without NaN', (name, make) => {
  checkParts(`parts.${name}`, make());
});
