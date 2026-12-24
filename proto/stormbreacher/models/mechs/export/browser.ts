// STORMBREACHER の機体と歩兵を、名前付きの節を持つ単体 glb に書き出す道具（ブラウザ側）。
// 形はゲームの関数をそのまま呼んで作り、写したり作り直したりしない。
// メッシュは SkinnedMesh の頂点を bone（skinIndex）ごとに分け、関節の節に剛体メッシュとして付け替える。
// 材質は頂点の色だけの普通の MeshStandardMaterial に落とす。
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildProtoMech, disposeProtoMech } from '../../../games/stormbreacher/src/view/mechProtoModel.ts';
import { bakeProtoMech } from '../../../games/stormbreacher/src/view/mechProtoBake.ts';
import { buildDroidGeometries } from '../../../games/stormbreacher/src/view/droidModel.ts';
import { PROTO_KITS, PROTO_SKELETON, PROTO_WEAPONS } from '../../../games/stormbreacher/src/data/mechProto.ts';
import { ENEMY_KITS } from '../../../games/stormbreacher/src/data/enemyLooks.ts';
import { ENEMIES } from '../../../games/stormbreacher/src/data/enemies.ts';
import { ALLY_TUNE } from '../../../games/stormbreacher/src/data/allies.ts';
import { MECH_TUNE } from '../../../games/stormbreacher/src/data/tune.ts';
import { SOLDIER_POSE } from '../../../games/stormbreacher/src/data/soldiers.ts';

interface ModelSpec {
  name: string;
  kind: 'mech' | 'droid';
  kit?: string;
  tall?: number;
  detail?: 'full' | 'near';
  original: 'proto' | 'enemy' | 'droid';
  source: string;
  note?: string;
}

const MODELS: ModelSpec[] = [
  {
    name: 'player',
    kind: 'mech',
    kit: 'player',
    tall: MECH_TUNE.height,
    original: 'proto',
    source: "buildProtoMech(MECH_TUNE.height, 'player')",
  },
  {
    name: 'ally_sniper',
    kind: 'mech',
    kit: 'allySniper',
    tall: ALLY_TUNE.height,
    original: 'proto',
    source: "buildAllyMech('run', 'sniper') -> buildProtoMech(ALLY_TUNE.height, 'allySniper')",
  },
  {
    name: 'ally_scout',
    kind: 'mech',
    kit: 'allyScout',
    tall: ALLY_TUNE.height,
    original: 'proto',
    source: "buildAllyMech('run', 'scout') -> buildProtoMech(ALLY_TUNE.height, 'allyScout')",
  },
  {
    name: 'enemy_grunt',
    kind: 'mech',
    kit: ENEMY_KITS.grunt,
    tall: ENEMIES.grunt.height,
    original: 'enemy',
    source:
      "bakeProtoMech(ENEMY_KITS.grunt, ENEMIES.grunt.height, 'full') / buildProtoMech(ENEMIES.grunt.height, 'enemyRifle')",
  },
  {
    name: 'enemy_assault',
    kind: 'mech',
    kit: ENEMY_KITS.assault,
    tall: ENEMIES.assault.height,
    original: 'enemy',
    source:
      "bakeProtoMech(ENEMY_KITS.assault, ENEMIES.assault.height, 'full') / buildProtoMech(ENEMIES.assault.height, 'enemyGunner')",
  },
  {
    name: 'enemy_heavy',
    kind: 'mech',
    kit: ENEMY_KITS.heavy,
    tall: ENEMIES.heavy.height,
    original: 'enemy',
    source:
      "bakeProtoMech(ENEMY_KITS.heavy, ENEMIES.heavy.height, 'full') / buildProtoMech(ENEMIES.heavy.height, 'enemyHeavy')",
  },
  {
    name: 'droid',
    kind: 'droid',
    detail: 'near',
    original: 'droid',
    source: "buildDroidGeometries('near') / soldierMeshes(..., 'near')",
  },
];

// 元の骨の名前 -> glb の節の名前。
const NODE_NAMES: Record<string, string> = {
  root: 'hips',
  torso: 'torso',
  head: 'head',
  shoulderR: 'arm_R',
  elbowR: 'forearm_R',
  shoulderL: 'arm_L',
  elbowL: 'forearm_L',
  thighR: 'leg_R_upper',
  shinR: 'leg_R_lower',
  footR: 'foot_R',
  thighL: 'leg_L_upper',
  shinL: 'leg_L_lower',
  footL: 'foot_L',
};

const BONE_PARENTS: Record<string, string | null> = {
  root: null,
  torso: 'root',
  head: 'torso',
  shoulderR: 'torso',
  elbowR: 'shoulderR',
  shoulderL: 'torso',
  elbowL: 'shoulderL',
  thighR: 'root',
  shinR: 'thighR',
  footR: 'shinR',
  thighL: 'root',
  shinL: 'thighL',
  footL: 'shinL',
};

// 落とした見た目の説明（result 用）。
const DROPPED_MECH = [
  '手続き型の CanvasTexture（色・法線・粗さの絵、汚れ・継ぎ目・リベット）は glb に入れず、パレットの色を頂点の色にした',
  '材質ごとの metalness / roughness / emissive / envMapIntensity は1つの頂点色の MeshStandardMaterial（roughness 0.7, metalness 0.15）にまとめた（発光は明るい頂点色で近似）',
  'SkinnedMesh のスキン（skinIndex / skinWeight）は使わず、関節ごとの剛体メッシュにした',
  'ブーストの炎のコーン（PROTO_BACKS[].exhaust、透明・加算合成）は書き出さない',
];

function specOf(name: string): ModelSpec {
  const spec = MODELS.find(m => m.name === name);
  if (!spec) throw new Error(`unknown model: ${name}`);
  return spec;
}

function materialKey(material: THREE.Material): string {
  const m = material as THREE.MeshStandardMaterial;
  return [m.metalness, m.roughness, m.emissive.getHex(), m.color.getHex()].map(v => String(v)).join('|');
}

function materialColor(material: THREE.Material): [number, number, number] {
  const m = material as THREE.MeshStandardMaterial;
  const color = m.emissive !== undefined && m.emissive.getHex() !== 0 ? m.emissive : m.color;
  return [color.r, color.g, color.b];
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function treeOf(root: THREE.Object3D): string {
  const lines: string[] = [];
  const visit = (object: THREE.Object3D, prefix: string, branch: string) => {
    const label = `${object.name || '(unnamed)'}${(object as THREE.Mesh).isMesh ? ' [mesh]' : ''}`;
    lines.push(branch === '' ? label : `${prefix}${branch}${label}`);
    const children = object.children;
    children.forEach((child, i) => {
      const last = i === children.length - 1;
      const nextPrefix = branch === '' ? '' : prefix + (branch.startsWith('└') ? '   ' : '│  ');
      visit(child, nextPrefix, last ? '└─ ' : '├─ ');
    });
  };
  visit(root, '', '');
  return lines.join('\n');
}

function makeGeometry(
  data: { positions: number[]; normals: number[]; colors: number[] } | undefined,
): THREE.BufferGeometry | null {
  if (!data || data.positions.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function newBuffer(): { positions: number[]; normals: number[]; colors: number[] } {
  return { positions: [], normals: [], colors: [] };
}

interface ExportResult {
  glbBase64: string;
  stats: {
    name: string;
    source: string;
    triangles: number;
    meshes: number;
    materials: number;
    nodes: number;
    tree: string;
    height: number;
    width: number;
    depth: number;
    minY: number;
    maxY: number;
    dropped: string[];
  };
}

async function exportMech(
  spec: ModelSpec,
): Promise<{ root: THREE.Object3D; dropped: string[]; extra: Record<string, unknown> }> {
  const kitId = spec.kit as keyof typeof PROTO_KITS;
  const kit = PROTO_KITS[kitId];
  const tall = spec.tall as number;
  const height = tall * (kit.scale ?? 1);
  const full = buildProtoMech(tall, kitId, undefined, 'full');
  full.updateMatrixWorld(true);

  // 骨の名前・ローカル姿勢（poseProto 後の既定の立ち姿）と、bind 時の rest ワールド位置を得る。
  const boneObjects = new Map<string, THREE.Object3D>();
  let skeleton: THREE.Skeleton | null = null;
  const skinned: THREE.SkinnedMesh[] = [];
  full.traverse(object => {
    if ((object as THREE.Bone).isBone) boneObjects.set(object.name, object);
    const mesh = object as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) {
      skinned.push(mesh);
      if (skeleton === null) skeleton = mesh.skeleton;
    }
  });
  if (skeleton === null) throw new Error(`${spec.name}: no SkinnedMesh`);
  const skel = skeleton as THREE.Skeleton;

  const restWorld = new Map<number, THREE.Vector3>();
  const boneNameByIndex: string[] = [];
  for (let i = 0; i < skel.bones.length; i++) {
    const bone = skel.bones[i];
    boneNameByIndex[i] = bone.name;
    const rest = new THREE.Matrix4().copy(skel.boneInverses[i]).invert();
    restWorld.set(i, new THREE.Vector3().setFromMatrixPosition(rest));
  }

  // 武器だけの形の頂点数を、武器 shapes を空にした同じ関数の結果との差で知る。
  // buildProtoMech は武器 shapes を各材質ビンの最後に足すので、その材質の末尾の頂点が武器になる。
  const weaponId = kit.weapon;
  const weaponPart = PROTO_WEAPONS[weaponId];
  const weaponTable = PROTO_WEAPONS as unknown as Record<string, unknown>;
  const fullCountByKey = new Map<string, number>();
  for (const mesh of skinned) {
    const key = materialKey(mesh.material as THREE.Material);
    const count = mesh.geometry.getAttribute('position').count;
    fullCountByKey.set(key, (fullCountByKey.get(key) ?? 0) + count);
  }
  let withoutWeapon: THREE.Group;
  const saved = weaponTable[weaponId];
  weaponTable[weaponId] = { ...weaponPart, shapes: [] };
  try {
    withoutWeapon = buildProtoMech(tall, kitId, undefined, 'full');
  } finally {
    weaponTable[weaponId] = saved;
  }
  withoutWeapon.updateMatrixWorld(true);
  const noWeaponCountByKey = new Map<string, number>();
  withoutWeapon.traverse(object => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const key = materialKey(mesh.material as THREE.Material);
    const count = mesh.geometry.getAttribute('position').count;
    noWeaponCountByKey.set(key, (noWeaponCountByKey.get(key) ?? 0) + count);
  });
  const weaponCountByKey = new Map<string, number>();
  for (const [key, count] of fullCountByKey) {
    const weaponCount = count - (noWeaponCountByKey.get(key) ?? 0);
    if (weaponCount < 0 || weaponCount % 3 !== 0) {
      throw new Error(`${spec.name}: weapon vertex count ${weaponCount} for ${key} is not a multiple of 3`);
    }
    weaponCountByKey.set(key, weaponCount);
  }

  const mount = weaponPart.mount ?? [0, 0, 0];
  const weaponOriginWorld = new THREE.Vector3(
    mount[0] * height,
    (mount[1] + PROTO_SKELETON.hipY) * height,
    mount[2] * height,
  );
  const elbowRestWorld = restWorld.get(boneNameByIndex.indexOf('elbowR')) as THREE.Vector3;
  const weaponLocalPosition = weaponOriginWorld.clone().sub(elbowRestWorld);

  const muzzleObject = full.getObjectByName('mech-proto-muzzle');
  const muzzleLocalInWeapon = muzzleObject ? muzzleObject.position.clone().sub(weaponLocalPosition) : null;

  const boneData = new Map<string, ReturnType<typeof newBuffer>>();
  const weaponData = newBuffer();
  const dataForBone = (name: string) => {
    let data = boneData.get(name);
    if (data === undefined) {
      data = newBuffer();
      boneData.set(name, data);
    }
    return data;
  };

  for (const mesh of skinned) {
    const geometry = mesh.geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const skinIndex = geometry.getAttribute('skinIndex');
    const key = materialKey(mesh.material as THREE.Material);
    const weaponCount = weaponCountByKey.get(key) ?? 0;
    const weaponStart = position.count - weaponCount;
    const color = materialColor(mesh.material as THREE.Material);
    for (let i = 0; i < position.count; i += 3) {
      const weaponTriangle = weaponCount > 0 && i >= weaponStart;
      let target: ReturnType<typeof newBuffer>;
      let offset: THREE.Vector3;
      if (weaponTriangle) {
        target = weaponData;
        offset = weaponOriginWorld;
      } else {
        const bi = skinIndex.getX(i);
        const boneName = boneNameByIndex[bi];
        target = dataForBone(boneName);
        offset = restWorld.get(bi) as THREE.Vector3;
      }
      for (let k = 0; k < 3; k++) {
        const at = i + k;
        target.positions.push(position.getX(at) - offset.x, position.getY(at) - offset.y, position.getZ(at) - offset.z);
        target.normals.push(normal.getX(at), normal.getY(at), normal.getZ(at));
        target.colors.push(color[0], color[1], color[2]);
      }
    }
  }

  // 元の骨の姿勢を写した節を作る。メッシュは関節の節そのものに付け、子の節はそのままぶら下げる。
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.15,
    name: 'mech_vertex_color',
  });
  const root = new THREE.Group();
  root.name = 'root';
  const nodes = new Map<string, THREE.Object3D>();
  for (const oldName of Object.keys(NODE_NAMES)) {
    const original = boneObjects.get(oldName);
    if (!original) throw new Error(`${spec.name}: missing bone ${oldName}`);
    const geometry = makeGeometry(boneData.get(oldName));
    const node = geometry ? new THREE.Mesh(geometry, material) : new THREE.Object3D();
    node.name = NODE_NAMES[oldName];
    node.position.copy(original.position);
    node.quaternion.copy(original.quaternion);
    node.scale.copy(original.scale);
    nodes.set(oldName, node);
  }
  for (const oldName of Object.keys(NODE_NAMES)) {
    const parentOld = BONE_PARENTS[oldName];
    const node = nodes.get(oldName) as THREE.Object3D;
    if (parentOld === null) root.add(node);
    else (nodes.get(parentOld) as THREE.Object3D).add(node);
  }

  const weaponGeometry = makeGeometry(weaponData);
  let weaponNode: THREE.Object3D | null = null;
  if (weaponGeometry) {
    weaponNode = new THREE.Mesh(weaponGeometry, material);
    weaponNode.name = 'weapon_R';
    weaponNode.position.copy(weaponLocalPosition);
    (nodes.get('elbowR') as THREE.Object3D).add(weaponNode);
  }
  if (muzzleLocalInWeapon && weaponNode) {
    const muzzle = new THREE.Object3D();
    muzzle.name = 'muzzle';
    muzzle.position.copy(muzzleLocalInWeapon);
    weaponNode.add(muzzle);
  }

  const dropped = [...DROPPED_MECH];
  if (!muzzleLocalInWeapon) dropped.push('この kit の武器表に muzzle が無いので muzzle の節は置いていない');

  // 元のグループと、武器を抜いた確認用のグループを片付ける。
  disposeProtoMech(full);
  disposeProtoMech(withoutWeapon);
  return { root, dropped, extra: { kit: String(kitId), tall, height } };
}

async function exportDroid(
  spec: ModelSpec,
): Promise<{ root: THREE.Object3D; dropped: string[]; extra: Record<string, unknown> }> {
  const geometries = buildDroidGeometries(spec.detail ?? 'near');
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.7,
    metalness: 0.1,
    name: 'droid_vertex_color',
  });
  const root = new THREE.Group();
  root.name = 'root';
  const body = new THREE.Mesh(geometries.body, material);
  body.name = 'body';
  body.position.set(0, SOLDIER_POSE.bodyY, 0);
  const head = new THREE.Mesh(geometries.head, material);
  head.name = 'head';
  // droidPose.ts の DROID_POSE.headRise / headLead と同じ、立ち姿の頭の位置
  head.position.set(0, SOLDIER_POSE.headY - SOLDIER_POSE.bodyY, -0.04);
  body.add(head);
  root.add(body);
  for (const geometry of [geometries.body, geometries.head]) {
    geometry.clearGroups();
    if (geometry.getAttribute('uv') !== undefined) geometry.deleteAttribute('uv');
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
  const dropped = [
    '体と頭の「塗り（MeshLambertMaterial）」と「発光（MeshBasicMaterial）」の2材質・2グループを、1つの頂点色の MeshStandardMaterial にまとめた（発光は明るい頂点色で近似）',
    'UV 属性は落とした',
    '遠景用の簡素な形（detail = far）は書き出さず、近景用の near だけを書き出した',
  ];
  return { root, dropped, extra: { detail: spec.detail ?? 'near' } };
}

// 回転した部品の AABB も実際の頂点で測る（Box3.setFromObject はジオメトリの AABB の角を回すので大きめに出る）。
function accurateBox(object: THREE.Object3D): THREE.Box3 {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const skinned: THREE.SkinnedMesh[] = [];
  object.traverse(child => {
    if ((child as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(child as THREE.SkinnedMesh);
  });
  object.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    if (mesh.isSkinnedMesh && skinned.includes(mesh as THREE.SkinnedMesh)) {
      const sm = mesh as THREE.SkinnedMesh;
      for (let i = 0; i < position.count; i++) {
        sm.boneTransform(i, v);
        v.applyMatrix4(mesh.matrixWorld);
        box.expandByPoint(v);
      }
    } else {
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        box.expandByPoint(v);
      }
    }
  });
  return box;
}

async function exportModel(name: string): Promise<ExportResult> {
  const spec = specOf(name);
  const built = spec.kind === 'droid' ? await exportDroid(spec) : await exportMech(spec);
  const root = built.root;
  // 既定の立ち姿のいちばん低い足裏を y = 0 に合わせる（姿勢の関節角はそのまま）
  let box = accurateBox(root);
  if (Math.abs(box.min.y) > 1e-6) {
    for (const child of root.children) child.position.y -= box.min.y;
    box = accurateBox(root);
  }
  const size = box.getSize(new THREE.Vector3());
  let triangles = 0;
  let meshes = 0;
  let nodes = 0;
  const materials = new Set<THREE.Material>();
  root.traverse(object => {
    nodes++;
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const corners = geometry.index === null ? geometry.getAttribute('position').count : geometry.index.count;
    triangles += corners / 3;
    const material = mesh.material as THREE.Material | THREE.Material[];
    if (Array.isArray(material)) material.forEach(m => materials.add(m));
    else materials.add(material);
  });
  const exporter = new GLTFExporter();
  // three 0.128 の GLTFExporter.parse は (input, onDone, options) の3引数
  const result = await new Promise<ArrayBuffer>(resolve => {
    exporter.parse(root, value => resolve(value as ArrayBuffer), { binary: true });
  });
  return {
    glbBase64: toBase64(result),
    stats: {
      name,
      source: spec.source,
      triangles,
      meshes,
      materials: materials.size,
      nodes,
      tree: treeOf(root),
      height: size.y,
      width: size.x,
      depth: size.z,
      minY: box.min.y,
      maxY: box.max.y,
      dropped: built.dropped,
    },
  };
}

// ---- 読み直して元と並べる ----

const SHOT_W = 1280;
const PANEL_W = 640;
const SHOT_H = 720;

interface CompareContext {
  renderer: THREE.WebGLRenderer;
  env: THREE.Texture;
}
let compareContext: CompareContext | null = null;

function getCompareContext(): CompareContext {
  if (compareContext) return compareContext;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(PANEL_W, SHOT_H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  document.body.appendChild(renderer.domElement);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  compareContext = { renderer, env };
  return compareContext;
}

function originalObject(spec: ModelSpec): THREE.Object3D {
  if (spec.kind === 'droid') {
    const geometries = buildDroidGeometries(spec.detail ?? 'near');
    const materials = [
      new THREE.MeshLambertMaterial({ vertexColors: true }),
      new THREE.MeshBasicMaterial({ vertexColors: true }),
    ];
    const group = new THREE.Group();
    const body = new THREE.Mesh(geometries.body, materials);
    body.position.set(0, SOLDIER_POSE.bodyY, 0);
    const head = new THREE.Mesh(geometries.head, materials);
    head.position.set(0, SOLDIER_POSE.headY, -0.04);
    group.add(body, head);
    return group;
  }
  if (spec.original === 'enemy') {
    const baked = bakeProtoMech(spec.kit as never, spec.tall as number, 'full');
    const materials =
      baked.geometry.groups.length > 0
        ? [new THREE.MeshLambertMaterial({ vertexColors: true }), new THREE.MeshBasicMaterial({ vertexColors: true })]
        : new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.Mesh(baked.geometry, materials);
    mesh.frustumCulled = false;
    const group = new THREE.Group();
    group.add(mesh);
    return group;
  }
  return buildProtoMech(spec.tall as number, spec.kit as never, undefined, 'full');
}

function parseGlb(base64: string): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(
      fromBase64(base64),
      '',
      gltf => resolve(gltf.scene),
      error => reject(error),
    );
  });
}

function infoOf(object: THREE.Object3D): {
  meshes: number;
  triangles: number;
  height: number;
  width: number;
  depth: number;
  minY: number;
} {
  const box = accurateBox(object);
  const size = box.getSize(new THREE.Vector3());
  let meshes = 0;
  let triangles = 0;
  object.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    triangles += (geometry.index === null ? geometry.getAttribute('position').count : geometry.index.count) / 3;
  });
  return { meshes, triangles, height: size.y, width: size.x, depth: size.z, minY: box.min.y };
}

function clearObject(object: THREE.Object3D): void {
  object.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[];
    if (Array.isArray(material)) material.forEach(m => m.dispose());
    else material.dispose();
  });
}

interface CompareResult {
  front: string;
  rear: string;
  loaded: { meshes: number; triangles: number; height: number; width: number; depth: number; minY: number };
}

async function compareModel(name: string, glbBase64: string): Promise<CompareResult> {
  const spec = specOf(name);
  const { renderer, env } = getCompareContext();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x161b22);
  scene.environment = env;
  scene.add(new THREE.HemisphereLight(0xcfefff, 0x141c26, 0.75));
  const key = new THREE.DirectionalLight(0xfff3df, 1.1);
  key.position.set(-3, 6, -5);
  const rim = new THREE.DirectionalLight(0x8fc8ff, 0.8);
  rim.position.set(3, 4, 4);
  const fill = new THREE.DirectionalLight(0xd8e8ff, 0.55);
  fill.position.set(4, 3, -4);
  scene.add(key, rim, fill);

  const original = originalObject(spec);
  const loaded = await parseGlb(glbBase64);
  // どちらも同じ原点・同じ大きさの枠で、1体ずつ同じカメラと光で撮る
  const boxOrig = accurateBox(original);
  const boxGlb = accurateBox(loaded);
  const sizeOrig = boxOrig.getSize(new THREE.Vector3());
  const sizeGlb = boxGlb.getSize(new THREE.Vector3());
  const centerOrig = boxOrig.getCenter(new THREE.Vector3());
  const centerGlb = boxGlb.getCenter(new THREE.Vector3());
  const maxW = Math.max(sizeOrig.x, sizeGlb.x);
  const maxH = Math.max(sizeOrig.y, sizeGlb.y);
  const maxD = Math.max(sizeOrig.z, sizeGlb.z);
  const target = new THREE.Vector3(
    (centerOrig.x + centerGlb.x) / 2,
    (centerOrig.y + centerGlb.y) / 2,
    (centerOrig.z + centerGlb.z) / 2,
  );
  const camera = new THREE.PerspectiveCamera(35, PANEL_W / SHOT_H, 0.01, 1000);
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const dist = Math.max((maxW * 0.5) / Math.tan(hFov / 2), (maxH * 0.5) / Math.tan(vFov / 2), maxD * 1.3) * 1.18;

  const renderPanel = (object: THREE.Object3D, dir: THREE.Vector3): HTMLCanvasElement => {
    scene.add(object);
    object.updateMatrixWorld(true);
    camera.position.copy(target).add(dir.clone().normalize().multiplyScalar(dist));
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
    const panel = document.createElement('canvas');
    panel.width = PANEL_W;
    panel.height = SHOT_H;
    (panel.getContext('2d') as CanvasRenderingContext2D).drawImage(renderer.domElement, 0, 0);
    scene.remove(object);
    return panel;
  };

  const compose = (left: HTMLCanvasElement, right: HTMLCanvasElement, label: string): string => {
    const out = document.createElement('canvas');
    out.width = SHOT_W;
    out.height = SHOT_H;
    const g = out.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(left, 0, 0);
    g.drawImage(right, PANEL_W, 0);
    g.font = 'bold 22px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(0,0,0,0.85)';
    g.fillStyle = '#ffffff';
    for (const [text, x, y] of [
      ['元 (original)', PANEL_W * 0.5, 30],
      ['glb (読み直し)', PANEL_W * 1.5, 30],
      [`${name} / ${label}`, SHOT_W * 0.5, SHOT_H - 24],
    ] as const) {
      g.strokeText(text, x, y);
      g.fillText(text, x, y);
    }
    return out.toDataURL('image/png').split(',')[1];
  };

  const frontDir = new THREE.Vector3(0, 0.12, -1);
  const rearDir = new THREE.Vector3(0.62, 0.32, 0.9);
  const front = compose(renderPanel(original, frontDir), renderPanel(loaded, frontDir), '正面');
  const rear = compose(renderPanel(original, rearDir), renderPanel(loaded, rearDir), '斜め後ろ');

  const loadedInfo = infoOf(loaded);
  scene.remove(original, loaded);
  if (spec.original === 'proto') disposeProtoMech(original);
  clearObject(original);
  clearObject(loaded);

  return { front, rear, loaded: loadedInfo };
}

declare global {
  interface Window {
    __sbModels: string[];
    __exportModel: (name: string) => Promise<ExportResult>;
    __compareModel: (name: string, glbBase64: string) => Promise<CompareResult>;
  }
}

window.__sbModels = MODELS.map(m => m.name);
window.__exportModel = exportModel;
window.__compareModel = compareModel;
