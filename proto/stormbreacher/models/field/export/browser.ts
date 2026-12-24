import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { pillboxGeometry } from '../../../games/stormbreacher/src/view/pillboxModel.ts';
import { fortWallGeometry } from '../../../games/stormbreacher/src/view/fortWallModel.ts';
import { fortGunGeometry } from '../../../games/stormbreacher/src/view/fortGunModel.ts';
import { shutterPlateGeometry, shutterHousingGeometry } from '../../../games/stormbreacher/src/view/shutterModel.ts';
import { buildWardenShapes, WARDEN_FIT } from '../../../games/stormbreacher/src/view/wardenModel.ts';
import { buildProtoMech } from '../../../games/stormbreacher/src/view/mechProtoModel.ts';
import { buildCraft } from '../../../games/stormbreacher/src/view/shore.ts';
import { buildOutdoor, RubbleSet } from '../../../games/stormbreacher/src/view/outdoor.ts';
import { buildDecor as buildDecorGroup } from '../../../games/stormbreacher/src/view/decor.ts';
import { targetMaterial, surfaceMaterial } from '../../../games/stormbreacher/src/view/surfaces.ts';
import { PROTO_KITS, PROTO_WEAPONS } from '../../../games/stormbreacher/src/data/mechProto.ts';
import { ENEMIES } from '../../../games/stormbreacher/src/data/enemies.ts';
import { M1_SHUTTERS } from '../../../games/stormbreacher/src/data/battery.ts';
import { GATE_SHUTTER } from '../../../games/stormbreacher/src/data/fortress.ts';
import { DECOR_KINDS } from '../../../games/stormbreacher/src/data/types.ts';
import { WARDEN_LAMP_COLOR, WARDEN_VENT_IDLE_COLOR } from '../../../games/stormbreacher/src/data/colors.ts';

// ---------- geometry helpers ----------

function materialFor(color = 0xffffff) {
  return new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.8, metalness: 0.05 });
}

function ensureColor(geometry, hex = 0xffffff) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('color')) {
    const c = new THREE.Color(hex);
    const count = g.getAttribute('position').count;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  return g;
}

// Keep only position, normal and color, non-indexed; this is what the glb carries.
function clean(geometry) {
  const g = ensureColor(geometry);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const src = g.getAttribute(name);
    const array = new Float32Array(src.count * src.itemSize);
    for (let i = 0; i < src.count; i++) {
      for (let k = 0; k < src.itemSize; k++) array[i * src.itemSize + k] = src.array[i * src.itemSize + k];
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, src.itemSize));
  }
  return out;
}

function subset(g, indices) {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const src = g.getAttribute(name);
    const itemSize = src.itemSize;
    const array = new Float32Array(indices.length * itemSize);
    for (let n = 0; n < indices.length; n++) {
      const i = indices[n];
      for (let k = 0; k < itemSize; k++) array[n * itemSize + k] = src.array[i * src.itemSize + k];
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
  }
  return out;
}

function splitTriangles(geometry, predicate) {
  const g = clean(geometry);
  const pos = g.getAttribute('position');
  const yes = [];
  const no = [];
  for (let t = 0; t < pos.count / 3; t++) {
    const i0 = t * 3;
    const cx = (pos.getX(i0) + pos.getX(i0 + 1) + pos.getX(i0 + 2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i0 + 1) + pos.getY(i0 + 2)) / 3;
    const cz = (pos.getZ(i0) + pos.getZ(i0 + 1) + pos.getZ(i0 + 2)) / 3;
    const target = predicate(cx, cy, cz) ? yes : no;
    target.push(i0, i0 + 1, i0 + 2);
  }
  return { yes: subset(g, yes), no: subset(g, no) };
}

function paint(geometry, hex) {
  const g = clean(geometry);
  const c = new THREE.Color(hex);
  const col = g.getAttribute('color');
  for (let i = 0; i < col.count; i++) {
    col.setXYZ(i, c.r, c.g, c.b);
  }
  return g;
}

function translated(geometry, x, y, z) {
  const g = clean(geometry);
  g.translate(x, y, z);
  return g;
}

function localTo(geometry, pivot) {
  const g = clean(geometry);
  g.translate(-pivot[0], -pivot[1], -pivot[2]);
  return g;
}

function addMesh(parent, name, geometry, material, position) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  if (position) mesh.position.set(position[0], position[1], position[2]);
  if (parent) parent.add(mesh);
  return mesh;
}

function ground(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  if (Number.isFinite(box.min.y)) root.position.y -= box.min.y;
  root.updateMatrixWorld(true);
  return root;
}

function rawGeometry(positions, normals, colors) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

// ---------- model builders ----------

function buildPillbox() {
  const source = pillboxGeometry();
  const { yes: gunGeo, no: bodyGeo } = splitTriangles(
    source,
    (x, y, z) => x > 0.2 && x < 0.8 && y > 2.7 && y < 3.3 && z > 1.15 && z < 2.5,
  );
  const mat = materialFor(0xc4c0b8);
  const root = new THREE.Group();
  root.name = 'root';
  root.rotation.y = Math.PI;
  addMesh(root, 'body', bodyGeo, mat);
  const pivot = [0.5, 3.0, 1.2];
  const gun = addMesh(root, 'gun', localTo(gunGeo, pivot), mat, pivot);
  const muzzle = new THREE.Group();
  muzzle.name = 'muzzle';
  muzzle.position.set(0, 0, 1.2);
  gun.add(muzzle);
  ground(root);

  const original = new THREE.Group();
  original.rotation.y = Math.PI;
  const origMat = targetMaterial('concrete', 0xc4c0b8);
  addMesh(original, 'body', clean(pillboxGeometry()), origMat);
  ground(original);
  return { root, original, sourceFn: 'pillboxGeometry()' };
}

function buildFortWall() {
  const mat = materialFor(0xa4a099);
  const root = new THREE.Group();
  root.name = 'root';
  root.rotation.y = Math.PI;
  addMesh(root, 'body', clean(fortWallGeometry()), mat);
  ground(root);

  const original = new THREE.Group();
  original.rotation.y = Math.PI;
  addMesh(original, 'body', clean(fortWallGeometry()), targetMaterial('concrete', 0xa4a099));
  ground(original);
  return { root, original, sourceFn: 'fortWallGeometry()' };
}

function buildFortGun() {
  const source = fortGunGeometry();
  const isBarrel = sx => (x, y, z) => z > 1.71 && z < 3.2 && Math.abs(y - 7) < 0.45 && Math.abs(x - sx * 1.4) < 0.55;
  const leftSplit = splitTriangles(source, isBarrel(1));
  const rightSplit = splitTriangles(leftSplit.no, isBarrel(-1));
  // Source +z is the front; after the 180-degree turn it is -z. Source +x then lands on -x (left).
  const mat = materialFor(0xc4c0b8);
  const root = new THREE.Group();
  root.name = 'root';
  root.rotation.y = Math.PI;
  addMesh(root, 'body', rightSplit.no, mat);
  for (const [name, sx, geo] of [
    ['barrel_L', 1, leftSplit.yes],
    ['barrel_R', -1, rightSplit.yes],
  ]) {
    const pivot = [sx * 1.4, 7, 1.7];
    const barrel = addMesh(root, name, localTo(geo, pivot), mat, pivot);
    const muzzle = new THREE.Group();
    muzzle.name = name === 'barrel_L' ? 'muzzle_L' : 'muzzle_R';
    muzzle.position.set(0, 0, 1.3);
    barrel.add(muzzle);
  }
  ground(root);

  const original = new THREE.Group();
  original.rotation.y = Math.PI;
  addMesh(original, 'body', clean(fortGunGeometry()), targetMaterial('concrete', 0xc4c0b8));
  ground(original);
  return { root, original, sourceFn: 'fortGunGeometry()' };
}

function buildShutter(w, h, d) {
  const mat = materialFor(0xffffff);
  const root = new THREE.Group();
  root.name = 'root';
  root.rotation.y = Math.PI;
  const plateGeo = translated(shutterPlateGeometry(w, h, d), 0, -h / 2, 0);
  addMesh(root, 'plate', plateGeo, mat, [0, h, 0]);
  addMesh(root, 'housing', clean(shutterHousingGeometry(w, d)), mat, [0, h, 0]);
  ground(root);

  const original = new THREE.Group();
  original.rotation.y = Math.PI;
  const origMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const plate = addMesh(original, 'plate', clean(shutterPlateGeometry(w, h, d)), origMat, [0, h / 2, 0]);
  addMesh(plate, 'housing', clean(shutterHousingGeometry(w, d)), origMat, [0, h / 2, 0]);
  ground(original);
  return {
    root,
    original,
    sourceFn: `shutterPlateGeometry(${w}, ${h}, ${d}) + shutterHousingGeometry(${w}, ${d})`,
  };
}

function buildWarden() {
  const boxHeight = ENEMIES.warden.height;
  const height = boxHeight * WARDEN_FIT;
  const scale = PROTO_KITS.warden.scale ?? 1;
  const tall = height / scale;

  const full = buildProtoMech(tall, 'warden', undefined, 'full');
  full.updateMatrixWorld(true);
  const weaponDef = PROTO_WEAPONS[PROTO_KITS.warden.weapon];
  const savedShapes = weaponDef.shapes;
  let bare;
  try {
    weaponDef.shapes = [];
    bare = buildProtoMech(tall, 'warden', undefined, 'full');
    bare.updateMatrixWorld(true);
  } finally {
    weaponDef.shapes = savedShapes;
  }

  const materialKey = m =>
    [m.type, m.color.getHexString(), m.emissive ? m.emissive.getHexString() : '', m.metalness, m.roughness].join('|');
  const bareCounts = new Map();
  bare.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    bareCounts.set(materialKey(o.material), g.getAttribute('position').count);
  });

  const jointWorld = {};
  full.traverse(o => {
    if (o.isBone) jointWorld[o.name] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  });
  let muzzleWorld = null;
  full.traverse(o => {
    if (o.name === 'mech-proto-muzzle') muzzleWorld = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  });

  const buckets = new Map();
  const weaponBucket = { pos: [], nor: [], col: [] };
  const bucketOf = name => {
    let b = buckets.get(name);
    if (!b) {
      b = { pos: [], nor: [], col: [] };
      buckets.set(name, b);
    }
    return b;
  };

  const base = new THREE.Vector3();
  const out = new THREE.Vector3();
  const baseN = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const normalMat = new THREE.Matrix3();

  full.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const mat = o.material;
    const glow = mat.emissive && mat.emissive.getHex() !== 0;
    const color = new THREE.Color(glow ? mat.emissive.getHex() : mat.color.getHex());
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const si = g.getAttribute('skinIndex');
    const sw = g.getAttribute('skinWeight');
    const bareCount = bareCounts.get(materialKey(mat)) ?? 0;
    for (let i = 0; i < pos.count; i++) {
      base.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix);
      out.set(0, 0, 0);
      let firstBone = -1;
      const comps = [
        [si.getX(i), sw.getX(i)],
        [si.getY(i), sw.getY(i)],
        [si.getZ(i), sw.getZ(i)],
        [si.getW(i), sw.getW(i)],
      ];
      for (const [bi, w] of comps) {
        if (!w) continue;
        if (firstBone < 0) firstBone = bi;
        mat4.multiplyMatrices(o.skeleton.bones[bi].matrixWorld, o.skeleton.boneInverses[bi]);
        out.addScaledVector(base.clone().applyMatrix4(mat4), w);
      }
      out.applyMatrix4(o.bindMatrixInverse);
      if (nor) baseN.fromBufferAttribute(nor, i);
      else baseN.set(0, 1, 0);
      if (firstBone >= 0) {
        mat4.multiplyMatrices(o.skeleton.bones[firstBone].matrixWorld, o.skeleton.boneInverses[firstBone]);
        normalMat.getNormalMatrix(mat4);
        baseN.applyMatrix3(normalMat).normalize();
      }
      const boneName = firstBone >= 0 ? o.skeleton.bones[firstBone].name : 'torso';
      const target = i >= bareCount ? weaponBucket : bucketOf(boneName);
      target.pos.push(out.x, out.y, out.z);
      target.nor.push(baseN.x, baseN.y, baseN.z);
      target.col.push(color.r, color.g, color.b);
    }
  });

  const rename = {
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
  const parentOf = {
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

  const mat = materialFor(0xffffff);
  const root = new THREE.Group();
  root.name = 'root';
  const nodes = {};
  for (const bone of Object.keys(rename)) {
    const pivot = jointWorld[bone] ?? new THREE.Vector3();
    const parentBone = parentOf[bone];
    const parentPivot = parentBone ? (jointWorld[parentBone] ?? new THREE.Vector3()) : new THREE.Vector3();
    const name = rename[bone];
    const bucket = buckets.get(bone);
    let node;
    if (bucket && bucket.pos.length > 0) {
      const geo = rawGeometry(bucket.pos, bucket.nor, bucket.col);
      geo.translate(-pivot.x, -pivot.y, -pivot.z);
      node = addMesh(null, name, geo, mat);
    } else {
      node = new THREE.Group();
      node.name = name;
    }
    node.position.copy(pivot).sub(parentPivot);
    nodes[bone] = node;
  }
  root.add(nodes.root);
  for (const [bone, parent] of Object.entries(parentOf)) {
    nodes[parent].add(nodes[bone]);
  }

  // The weapon is removable: its own node under the right forearm, with the muzzle as an empty child.
  const elbowJoint = jointWorld.elbowR ?? new THREE.Vector3();
  const weaponGeo = rawGeometry(weaponBucket.pos, weaponBucket.nor, weaponBucket.col);
  weaponGeo.translate(-elbowJoint.x, -elbowJoint.y, -elbowJoint.z);
  const weaponNode = addMesh(nodes.elbowR, 'weapon_R', weaponGeo, mat);
  const muzzle = new THREE.Group();
  muzzle.name = 'muzzle';
  if (muzzleWorld) muzzle.position.copy(muzzleWorld).sub(elbowJoint);
  weaponNode.add(muzzle);

  // The vents are a separate node on the back, as in view/wardenModel.ts.
  const shapes = buildWardenShapes(boxHeight);
  const torsoJoint = jointWorld.torso ?? new THREE.Vector3();
  const ventGeo = paint(shapes.vents, WARDEN_VENT_IDLE_COLOR);
  ventGeo.translate(-torsoJoint.x, -torsoJoint.y, -torsoJoint.z);
  addMesh(nodes.torso, 'vents', ventGeo, mat);

  ground(root);

  const original = new THREE.Group();
  original.name = 'warden-original';
  const again = buildWardenShapes(boxHeight);
  addMesh(original, 'body', clean(again.body), new THREE.MeshLambertMaterial({ vertexColors: true }));
  addMesh(
    original,
    'lamps',
    clean(again.lamps),
    new THREE.MeshBasicMaterial({ vertexColors: true, color: WARDEN_LAMP_COLOR }),
  );
  addMesh(
    original,
    'vents',
    clean(again.vents),
    new THREE.MeshBasicMaterial({ vertexColors: true, color: WARDEN_VENT_IDLE_COLOR }),
  );
  ground(original);

  return {
    root,
    original,
    sourceFn: `buildWardenShapes(ENEMIES.warden.height) / buildProtoMech(${tall.toFixed(4)}, 'warden')`,
  };
}

function buildLandingCraft() {
  const craft = buildCraft('craft');
  craft.updateMatrixWorld(true);
  const bodyGroup = craft.getObjectByName('craft');
  const rampGroup = craft.getObjectByName('craftRamp');
  const bodyGeos = [];
  bodyGroup.traverse(o => {
    if (o.isMesh) bodyGeos.push(clean(o.geometry));
  });
  const bodyGeo = bodyGeos.length === 1 ? bodyGeos[0] : BufferGeometryUtils.mergeBufferGeometries(bodyGeos);
  const rampGeo = clean(rampGroup.children.find(o => o.isMesh).geometry);

  const mat = materialFor(0xffffff);
  const root = new THREE.Group();
  root.name = 'root';
  addMesh(root, 'body', bodyGeo, mat);
  const ramp = addMesh(root, 'ramp', rampGeo, mat);
  ramp.position.copy(rampGroup.position);
  ramp.rotation.copy(rampGroup.rotation);
  ground(root);

  const original = buildCraft('craft');
  ground(original);
  return { root, original, sourceFn: `buildCraft('craft')` };
}

function extractWreckGeometry(x, z) {
  const build = buildOutdoor([{ kind: 'wreck', x, z, yaw: 0, scale: 1 }], { chunk: 0, chunkMin: 0 });
  const mesh = build.group.children.find(o => o.name === 'wreck');
  return mesh.geometry;
}

function buildWreck(kind, x, z, surface) {
  const mat = materialFor(0xffffff);
  const root = new THREE.Group();
  root.name = 'root';
  addMesh(root, 'body', clean(extractWreckGeometry(x, z)), mat);
  ground(root);

  const original = new THREE.Group();
  const origMat = surfaceMaterial(surface);
  origMat.vertexColors = true;
  addMesh(original, 'body', clean(extractWreckGeometry(x, z)), origMat);
  ground(original);
  return { root, original, sourceFn: `buildOutdoor([wreck at (${x}, ${z})]) → wreckKindAt → ${kind}` };
}

function buildRubble(material) {
  const set = new RubbleSet({ concrete: 1, iron: 1, wood: 1 });
  const mesh = set.group.children.find(o => o.name === `rubble-${material}`);
  const geoSrc = mesh.geometry;
  const surface = { concrete: 'concrete', iron: 'rust', wood: 'wood' }[material];
  const mat = materialFor(0xffffff);
  const root = new THREE.Group();
  root.name = 'root';
  addMesh(root, 'body', clean(geoSrc), mat);
  ground(root);

  const original = new THREE.Group();
  const origMat = surfaceMaterial(surface);
  origMat.vertexColors = true;
  addMesh(original, 'body', clean(geoSrc), origMat);
  ground(original);
  return { root, original, sourceFn: `new RubbleSet(...).group 'rubble-${material}' (RUBBLE_DETAIL.${material})` };
}

function buildDecorModel(kind) {
  const group = buildDecorGroup([{ kind, x: 0, z: 0, yaw: 0, scale: 1 }]);
  const mesh = group.children.find(o => o.name === `decor-${kind}`);
  const geoSrc = mesh.geometry;
  const surface = {
    ammoCrates: 'wood',
    drums: 'rust',
    steelFrame: 'rust',
    lightPole: 'rust',
    sandbagEmplacement: 'concrete',
    commsBox: 'rust',
    brokenFence: 'wood',
  }[kind];
  const mat = materialFor(0xffffff);
  const root = new THREE.Group();
  root.name = 'root';
  addMesh(root, 'body', clean(geoSrc), mat);
  ground(root);

  const original = new THREE.Group();
  const origMat = surfaceMaterial(surface);
  origMat.vertexColors = true;
  addMesh(original, 'body', clean(geoSrc), origMat);
  ground(original);
  return { root, original, sourceFn: `buildDecor([{ kind: '${kind}', ... }]) → decor.ts ${kind}` };
}

function getModel(name) {
  if (name === 'pillbox') return buildPillbox();
  if (name === 'fort_wall') return buildFortWall();
  if (name === 'fort_gun') return buildFortGun();
  if (name.startsWith('shutter_')) {
    if (name === 'shutter_magazine') {
      const d = M1_SHUTTERS.find(s => s.target === 'magazine');
      return buildShutter(d.w, d.h, d.d);
    }
    if (name === 'shutter_fortress_gun') {
      const d = M1_SHUTTERS.find(s => s.target === 'fortress-gun');
      return buildShutter(d.w, d.h, d.d);
    }
    return buildShutter(GATE_SHUTTER.w, GATE_SHUTTER.h, GATE_SHUTTER.d);
  }
  if (name === 'warden') return buildWarden();
  if (name === 'craft') return buildLandingCraft();
  if (name === 'wreck_truck') return buildWreck('truck', 10, 0, 'burnt');
  if (name === 'wreck_boat') return buildWreck('boat', 0, 0, 'wood');
  if (name === 'wreck_armor') return buildWreck('armor', 20, -100, 'rust');
  if (name.startsWith('rubble_')) return buildRubble(name.slice('rubble_'.length));
  if (name.startsWith('decor_')) {
    const map = {
      decor_ammo_crates: 'ammoCrates',
      decor_drums: 'drums',
      decor_steel_frame: 'steelFrame',
      decor_light_pole: 'lightPole',
      decor_sandbag_emplacement: 'sandbagEmplacement',
      decor_comms_box: 'commsBox',
      decor_broken_fence: 'brokenFence',
    };
    return buildDecorModel(map[name]);
  }
  throw new Error(`unknown model ${name}`);
}

const MODEL_NAMES = [
  'pillbox',
  'fort_wall',
  'fort_gun',
  'shutter_magazine',
  'shutter_fortress_gun',
  'shutter_gate',
  'warden',
  'craft',
  'wreck_truck',
  'wreck_boat',
  'wreck_armor',
  'rubble_concrete',
  'rubble_iron',
  'rubble_wood',
  ...DECOR_KINDS.map(
    k =>
      ({
        ammoCrates: 'decor_ammo_crates',
        drums: 'decor_drums',
        steelFrame: 'decor_steel_frame',
        lightPole: 'decor_light_pole',
        sandbagEmplacement: 'decor_sandbag_emplacement',
        commsBox: 'decor_comms_box',
        brokenFence: 'decor_broken_fence',
      })[k],
  ),
];

// ---------- export, read back, stats and compare pictures ----------

function exportGlb(root) {
  return new Promise((resolve, reject) => {
    try {
      new GLTFExporter().parse(root, result => resolve(result), { binary: true, onlyVisible: false });
    } catch (e) {
      reject(e);
    }
  });
}

function loadGlb(buffer) {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(
      buffer,
      '',
      gltf => resolve(gltf),
      err => reject(err),
    );
  });
}

function countStats(scene) {
  let triangles = 0;
  let meshes = 0;
  scene.traverse(o => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    const attr = g.getAttribute('position');
    if (g.index) triangles += g.index.count / 3;
    else if (attr) triangles += attr.count / 3;
  });
  return { triangles, meshes };
}

function treeOf(node) {
  const children = node.children.filter(c => c.name);
  if (children.length === 0) return node.name;
  return `${node.name}>${children.length === 1 ? treeOf(children[0]) : `{${children.map(treeOf).join(',')}}`}`;
}

function boundsOf(scene) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  return {
    height: size.y,
    width: size.x,
    depth: size.z,
    minY: box.min.y,
    center: box.getCenter(new THREE.Vector3()),
    size,
  };
}

let renderer = null;
let compareScene = null;

function initRenderer() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(1440, 720, false);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.autoClear = false;
  compareScene = new THREE.Scene();
  compareScene.background = new THREE.Color(0x7d8791);
  const ambient = new THREE.AmbientLight(0xffffff, 0.35);
  const key = new THREE.DirectionalLight(0xfff3df, 1.6);
  const rim = new THREE.DirectionalLight(0x8fc8ff, 0.55);
  const fill = new THREE.DirectionalLight(0xd8e8ff, 0.55);
  compareScene.add(ambient, key, rim, fill, key.target, rim.target, fill.target);
  compareScene.userData.lights = { key, rim, fill };
}

function poseLights(bounds) {
  const { key, rim, fill } = compareScene.userData.lights;
  const c = bounds.center;
  const r = Math.max(1, bounds.size.length() * 0.5);
  key.position.set(c.x + 0.7 * r, c.y + 1.4 * r, c.z - 1.2 * r);
  rim.position.set(c.x - 0.8 * r, c.y + 0.7 * r, c.z + 1.3 * r);
  fill.position.set(c.x + 1.2 * r, c.y + 0.2 * r, c.z - 0.2 * r);
  key.target.position.copy(c);
  rim.target.position.copy(c);
  fill.target.position.copy(c);
  key.target.updateMatrixWorld();
  rim.target.updateMatrixWorld();
  fill.target.updateMatrixWorld();
}

function cameraFor(bounds, dir, w, h) {
  const cam = new THREE.PerspectiveCamera(35, w / h, 0.01, 10000);
  cam.position
    .copy(bounds.center)
    .addScaledVector(dir.clone().normalize(), ((bounds.size.length() * 0.5) / Math.sin((35 * Math.PI) / 360)) * 1.08);
  cam.lookAt(bounds.center);
  cam.updateProjectionMatrix();
  return cam;
}

function renderCompare(original, loaded, bounds) {
  initRenderer();
  poseLights(bounds);
  const views = {
    front: new THREE.Vector3(0, 0.12, -1),
    rear: new THREE.Vector3(0.65, 0.4, 0.85),
  };
  const result = {};
  for (const [view, dir] of Object.entries(views)) {
    const cam = cameraFor(bounds, dir, 720, 720);
    renderer.setScissorTest(true);
    const draw = (obj, x) => {
      if (obj.parent) obj.parent.remove(obj);
      compareScene.add(obj);
      obj.updateMatrixWorld(true);
      renderer.setViewport(x, 0, 720, 720);
      renderer.setScissor(x, 0, 720, 720);
      renderer.setClearColor(0x7d8791, 1);
      renderer.clear();
      renderer.render(compareScene, cam);
      compareScene.remove(obj);
    };
    draw(original, 0);
    draw(loaded, 720);
    result[view] = renderer.domElement.toDataURL('image/png').split(',')[1];
  }
  renderer.setScissorTest(false);
  return result;
}

async function exportOne(name) {
  const built = getModel(name);
  const root = built.root;
  root.updateMatrixWorld(true);
  const beforeStats = countStats(root);
  const beforeBounds = boundsOf(root);
  const glb = await exportGlb(root);
  const buffer = glb instanceof ArrayBuffer ? glb : glb.buffer;
  const loaded = await loadGlb(buffer.slice(0));
  loaded.scene.updateMatrixWorld(true);
  const readStats = countStats(loaded.scene);
  const afterBounds = boundsOf(loaded.scene);
  const tree = loaded.scene.children
    .filter(c => c.name)
    .map(treeOf)
    .join(';');
  const images = renderCompare(built.original, loaded.scene, beforeBounds);
  return {
    name,
    sourceFn: built.sourceFn,
    glbBase64: toBase64(buffer),
    images,
    stats: {
      triangles: Math.round(readStats.triangles),
      meshes: readStats.meshes,
      nodeTree: tree,
      height: afterBounds.height,
      width: afterBounds.width,
      depth: afterBounds.depth,
      minY: afterBounds.minY,
    },
    verify: {
      triangleMatch: Math.round(beforeStats.triangles) === Math.round(readStats.triangles),
      meshMatch: beforeStats.meshes === readStats.meshes,
      minYZero: Math.abs(afterBounds.minY) < 1e-4,
      exportTriangles: Math.round(beforeStats.triangles),
      exportMeshes: beforeStats.meshes,
      exportBounds: {
        height: beforeBounds.height,
        width: beforeBounds.width,
        depth: beforeBounds.depth,
      },
    },
  };
}

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

window.__fieldModelNames = MODEL_NAMES;
window.__exportFieldModel = exportOne;
window.__fieldReady = true;
