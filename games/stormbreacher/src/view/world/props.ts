// Beach obstacles, ruins, crates, sandbags and the lamps on the shore.
import * as THREE from 'three';
import { COLOR } from '../../data/colors.ts';
import { groundY } from '../../logic/terrain.ts';
import { Build } from '../geo.ts';
import { put, solidGeometry } from './put.ts';
import type { SearchLight, WorldMaterials, WorldSolid } from './types.ts';

const SAND_BAG_COLORS = [COLOR.sandbag, COLOR.sandbagLight, COLOR.sandbagDark];

const HEDGE_ANGLES: [number, number][] = [
  [0.6, 0.8],
  [-0.7, 2.3],
  [0.75, 4.1],
];

const RUINS: [number, number, number, number][] = [
  [-21, -104, 0.5, 1],
  [20, -112, -0.4, 0],
  [-22, -130, 0.3, -0.6],
  [22, -142, 0.9, 1],
];

const BAGS: [number, number, number, number][] = [
  [-9, -94, 0.1, 6],
  [8, -97, -0.15, 7],
  [-16, -118, 0.2, 5],
  [4, -120, 0, 6],
  [14, -132, -0.2, 6],
  [-4, -146, 0.1, 7],
  [-12, -186, 0.1, 6],
  [11, -190, -0.1, 6],
  [0, -208, 0, 8],
];

const SEARCH_LIGHTS: [number, number, number][] = [
  [-21, -240, 27],
  [21, -240, 27],
  [-34, -168, 13],
  [34, -168, 13],
];

const CONE_VERTEX_SHADER = `
varying float vY;
varying vec3 vN,vV;
void main() {
  vY=uv.y;
  vec4 m=modelViewMatrix*vec4(position,1.);
  vN=normalize(normalMatrix*normal);
  vV=normalize(-m.xyz);
  gl_Position=projectionMatrix*m;
}`;

const CONE_FRAGMENT_SHADER = `
uniform float k;
uniform vec3 c;
varying float vY;
varying vec3 vN,vV;
void main() {
  float a=pow(abs(dot(vN,vV)),2.2)*pow(max(vY,0.),1.6);
  gl_FragColor=vec4(c*a*.34*k,1.);
}`;

function addHedgehogs(scene: THREE.Scene, mats: WorldMaterials, random: () => number, solids: WorldSolid[]): void {
  const build = new Build();
  for (const [rx, ry] of HEDGE_ANGLES) {
    build.box(0.34, 4.4, 0.34, '#4b3a30', 0, 1.1, 0, { rx, ry, c: 0.03 });
  }
  const hedge = new THREE.InstancedMesh(solidGeometry(build), mats.steelMat, 40);
  hedge.castShadow = true;
  hedge.receiveShadow = true;
  let count = 0;
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 40; i++) {
    const x = (random() - 0.5) * 48;
    const z = i < 26 ? -10 - random() * 62 : -176 - random() * 40;
    if (Math.abs(x) < 5 && z > -20) continue;
    matrix.compose(
      new THREE.Vector3(x, groundY(x, z) - 0.15, z),
      rotation.setFromAxisAngle(up, random() * 6),
      new THREE.Vector3(1, 1, 1),
    );
    hedge.setMatrixAt(count++, matrix);
    solids.push({ x, z, r: 1.1, h: 2 });
  }
  hedge.count = count;
  scene.add(hedge);
}

function addPosts(scene: THREE.Scene, mats: WorldMaterials, random: () => number): void {
  const build = new Build();
  build.box(0.4, 4, 0.4, '#3c2f25', 0, 1.6, 0, { rx: 0.16, c: 0.04 });
  const posts = new THREE.InstancedMesh(solidGeometry(build), mats.steelMat, 46);
  posts.castShadow = true;
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 46; i++) {
    const x = -44 + (i % 23) * 4 + random();
    const z = 1 - Math.floor(i / 23) * 5 + random() * 2;
    matrix.compose(
      new THREE.Vector3(x, groundY(x, z) - (Math.abs(x) < 5 ? 9 : 0), z),
      rotation.setFromAxisAngle(up, random() - 0.5),
      new THREE.Vector3(1, 1, 1),
    );
    posts.setMatrixAt(i, matrix);
  }
  scene.add(posts);
}

function addRuin(
  scene: THREE.Scene,
  mats: WorldMaterials,
  random: () => number,
  solids: WorldSolid[],
  x: number,
  z: number,
  ry: number,
  k: number,
): void {
  const build = new Build();
  const color = '#6b6258';
  const colorDark = '#574f47';
  build.box(7, 3.4 + k, 0.7, color, 0, 1.6 + k / 2, 0, { c: 0.05 });
  build.box(0.7, 2.4, 5, colorDark, -3.2, 1.1, 2.5, { c: 0.05 });
  build.box(2.2, 1.6, 0.72, colorDark, 2, 4.0 + k, 0, { c: 0.05 });
  build.box(1.4, 1.2, 0.12, '#0b0c0d', -1.2, 2.3, 0.33);
  build.box(1.4, 1.2, 0.12, '#0b0c0d', 1.4, 2.3, 0.33);
  for (let i = 0; i < 9; i++) {
    const width = 0.5 + random() * 0.9;
    const height = 0.4 + random() * 0.5;
    const depth = 0.5 + random() * 0.8;
    const boxX = -3 + random() * 7;
    const boxZ = 1 + random() * 2.6;
    const boxRy = random() * 3;
    const boxRz = random() * 0.5;
    build.box(width, height, depth, colorDark, boxX, 0.2, boxZ, { ry: boxRy, rz: boxRz });
  }
  put(scene, build.mesh(mats.conc, mats.glow), x, z, groundY(x, z) - 0.2, ry);
  solids.push({ x, z, r: 2.6, h: 4 });
}

function addBag(
  scene: THREE.Scene,
  mats: WorldMaterials,
  random: () => number,
  x: number,
  z: number,
  ry: number,
  len: number,
): void {
  const build = new Build();
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < len - (row % 2); i++) {
      const bagRy = (random() - 0.5) * 0.12;
      build.box(
        0.95,
        0.36,
        0.55,
        SAND_BAG_COLORS[(i + row) % 3],
        (i - (len - (row % 2) - 1) / 2) * 0.93,
        0.18 + row * 0.32,
        0,
        { c: 0.13, ry: bagRy },
      );
    }
  }
  put(scene, build.mesh(mats.conc, mats.glow), x, z, groundY(x, z) - 0.05, ry);
}

function addSearchLights(
  scene: THREE.Scene,
  random: () => number,
): { coneMat: THREE.ShaderMaterial; search: SearchLight[] } {
  const coneMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      k: { value: 1 },
      c: { value: new THREE.Color(0.75, 0.82, 0.9) },
    },
    vertexShader: CONE_VERTEX_SHADER,
    fragmentShader: CONE_FRAGMENT_SHADER,
  });
  const search: SearchLight[] = [];
  for (const [x, z, y] of SEARCH_LIGHTS) {
    const length = 120;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(7.5, length, 28, 1, true), coneMat);
    cone.geometry.translate(0, -length / 2, 0);
    cone.geometry.rotateX(Math.PI / 2);
    const pv = new THREE.Group();
    pv.position.set(x, y, z);
    pv.add(cone);
    scene.add(pv);
    search.push({ pv, ph: random() * 6 });
  }
  return { coneMat, search };
}

export interface PropsResult {
  solids: WorldSolid[];
  coneMat: THREE.ShaderMaterial;
  search: SearchLight[];
}

export function makeProps(scene: THREE.Scene, mats: WorldMaterials, random: () => number): PropsResult {
  const solids: WorldSolid[] = [];
  addHedgehogs(scene, mats, random, solids);
  addPosts(scene, mats, random);
  for (const [x, z, ry, k] of RUINS) addRuin(scene, mats, random, solids, x, z, ry, k);
  for (const [x, z, ry, len] of BAGS) addBag(scene, mats, random, x, z, ry, len);
  const { coneMat, search } = addSearchLights(scene, random);
  return { solids, coneMat, search };
}
