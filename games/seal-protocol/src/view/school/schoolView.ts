// The old building as a picture: everything is built once, merged by room and by material, and only the rooms in sight
// are drawn.
import * as THREE from 'three';
import type { School } from '../../data/school/types.ts';
import type { Game, GameEvent } from '../../logic/types.ts';
import type { SchoolView } from '../contract.ts';
import { Build } from '../geo.ts';
import { MOON_COLOR, type NightStage } from '../stage.ts';
import { createBake } from './bake.ts';
import { createCameraBlock } from './cameraBlock.ts';
import { decorate } from './decor.ts';
import { AREA, paintFloor } from './floorMaps.ts';
import { buildFrames } from './frames.ts';
import { furnish } from './furniture.ts';
import { createLamps, hangLamps } from './lamps.ts';
import { buildOutside, createSky } from './outside.ts';
import { roomOf } from './plan.ts';
import { Sheets, createPrints } from './prints.ts';
import { createProps } from './props.ts';
import { createShafts } from './shafts.ts';
import { buildCaster, buildShell } from './shell.ts';
import { createSight } from './sight.ts';
import { STREET_WAY, createShared, createSurface, type Shared } from './surface.ts';
import { createSkins, type SkinId } from './textures.ts';

// what the school shows without the rules: for the title and for looking at it alone
export interface SchoolShow {
  lit: (room: number) => boolean;
  dt: number;
}
export interface FullSchoolView extends SchoolView {
  show: (o: SchoolShow) => void;
  inSight: () => number; // rooms
}

export function createSchoolView(stage: NightStage, school: School): FullSchoolView {
  const { scene, quality, renderer } = stage;
  const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const skins = createSkins(quality.texture, sharp);
  const { shared, setLamp } = createShared(school, skins.grunge);
  const prints = createPrints(quality.texture * 2, sharp);
  const index = (id: string): number => {
    const found = school.rooms.findIndex(r => r.id === id);
    if (found < 0) throw new Error(`no room called ${id}`);
    return found;
  };

  // ---- one builder for each room, and one (the last) beyond the grounds
  const beyond = school.rooms.length;
  const builds = Array.from({ length: beyond + 1 }, () => new Build());
  const sheets = builds.map(() => new Sheets(prints));
  const buildOf = (room: number): Build => builds[room < 0 ? beyond : room];
  const sheetsOf = (room: number): Sheets => sheets[room < 0 ? beyond : room];
  school.blocks.forEach((block, i) => {
    const room = school.rooms.findIndex(
      r => r.level === block.level && block.x0 >= r.x0 && block.x1 <= r.x1 && block.z0 >= r.z0 && block.z1 <= r.z1,
    );
    furnish(school, block, i, buildOf(room), sheetsOf(room));
  });
  decorate(school, index, buildOf, sheetsOf);
  hangLamps(school, buildOf);
  const { lamp } = buildOutside(school, index, buildOf, sheetsOf);
  const frames = buildFrames(school);

  // ---- materials, shared by all the rooms
  const skin = (id: SkinId, o: { rough: number; floor?: boolean; bump?: number }): THREE.Material =>
    createSurface(shared, { use: 'skin', skin: skins[id], mirror: quality.mirror, ...o });
  const paint = createSurface(shared, { use: 'paint' });
  const printed = createSurface(shared, { use: 'skin', rough: 0.85 });
  printed.map = prints.texture;
  printed.alphaTest = 0.4;
  const materials: Record<SkinId, THREE.Material> = {
    wood: skin('wood', { rough: 0.36, floor: true }),
    plaster: skin('plaster', { rough: 0.9 }),
    board: skin('board', { rough: 0.95 }),
    concrete: skin('concrete', { rough: 0.62, floor: true }),
    tile: skin('tile', { rough: 0.32, floor: true }),
    vinyl: skin('vinyl', { rough: 0.3, floor: true }),
    ground: skin('ground', { rough: 1 }),
    grunge: paint,
  };

  // ---- the meshes
  const bake = createBake(school);
  const groups = builds.map(() => {
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    scene.add(group);
    return group;
  });
  const baked: THREE.BufferGeometry[] = [];
  const add = (
    group: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    casts: boolean,
  ): void => {
    bake.apply(geometry);
    baked.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  };
  for (const [room, parts] of buildShell(school)) {
    const group = groups[room < 0 ? beyond : room];
    for (const [id, faces] of parts) add(group, faces.geometry(), materials[id], false);
  }
  builds.forEach((b, i) => {
    if (!b.empty) add(groups[i], b.geometry(), paint, i !== beyond);
    if (!sheets[i].empty) add(groups[i], sheets[i].geometry(), printed, false);
  });
  const frameGeometry = frames.build.geometry();
  add(scene, frameGeometry, paint, false);
  scene.add(frames.glass);

  // what keeps the light out, drawn for the shadows only
  const caster = new THREE.Mesh(
    buildCaster(school, [frameGeometry]),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide }),
  );
  caster.castShadow = true;
  caster.frustumCulled = false;
  scene.add(caster);

  shared.uFloor0.value = paintFloor(school, 0);
  shared.uFloor1.value = paintFloor(school, 1);
  shared.uFloorArea.value.set(AREA.x, AREA.z, 1 / AREA.w, 1 / AREA.d);
  bakeStreet(renderer, scene, shared, quality.streetMap);

  const sky = createSky();
  const shafts = createShafts(school);
  const last = new THREE.Group();
  last.renderOrder = 99; // (behind everything)
  last.add(sky);
  scene.add(last, shafts, lampGlow(lamp));
  const lamps = createLamps(school, stage, setLamp);
  scene.add(lamps.tubes);
  const props = createProps(stage, school, shared, prints);
  const sight = createSight(school);
  const block = createCameraBlock(school);

  const eye = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  let t = 0;
  let count = 0;
  let first = true;
  function show({ lit, dt }: SchoolShow): void {
    t += dt;
    const { camera, torchLight } = stage;
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    const rooms = sight.look(camera);
    const order = new Map([...rooms].map((room, i) => [room, i]));
    groups.forEach((group, i) => {
      group.visible = rooms.has(i);
      group.renderOrder = order.get(i) ?? 0; // the nearest first: what they hide is not worked out
    });
    count = rooms.size;
    if (lamps.update(lit, eye, t) || first) {
      const on = (room: number): boolean => lit(room);
      for (const geometry of baked) bake.relight(geometry, on);
      first = false;
    }
    ahead
      .copy(torchLight.target.position)
      .sub(torchLight.position)
      .normalize()
      .multiplyScalar(12)
      .add(torchLight.position);
    stage.torchHit.distance = Math.max(0.3, block.reach(torchLight.position, ahead, 0.02) * 12);
    props.look(rooms, eye);
  }
  return {
    show,
    inSight: () => count,
    update(g: Game, dt: number) {
      show({ lit: room => !!g.lit[school.rooms[room].id], dt });
      props.update(g, dt);
    },
    on(e: GameEvent, g: Game) {
      if (e.type === 'eaten') {
        const room = e.room ? school.rooms.findIndex(r => r.id === e.room) : roomOf(school, e.at.x, e.at.y, e.at.z);
        if (room >= 0) lamps.eaten(room);
      }
      props.on(e, g);
    },
  };
}

// The light of the street lamp never moves, and nor does what it falls on: its shadows are drawn once.
function bakeStreet(renderer: THREE.WebGLRenderer, scene: THREE.Scene, shared: Shared, size: number): void {
  const target = new THREE.WebGLRenderTarget(size, size / 2, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  });
  const camera = new THREE.OrthographicCamera(-32, 32, 15, -13, 1, 90);
  camera.position.set(0, 2, 8).addScaledVector(STREET_WAY, -42);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 2, 8);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.blending = THREE.NoBlending;
  const hidden: THREE.Object3D[] = [];
  scene.traverse(o => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
      if (!o.castShadow && o.visible) {
        o.visible = false;
        hidden.push(o);
      }
    }
  });
  const [auto, clear, alpha] = [
    renderer.shadowMap.enabled,
    renderer.getClearColor(new THREE.Color()),
    renderer.getClearAlpha(),
  ];
  renderer.shadowMap.enabled = false;
  scene.overrideMaterial = depth;
  renderer.setClearColor(0xffffff, 1);
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.setClearColor(clear, alpha);
  scene.overrideMaterial = null;
  renderer.shadowMap.enabled = auto;
  for (const o of hidden) o.visible = true;
  shared.uStreet.value = target.texture;
  shared.uStreetView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}

// the head of the street lamp, and its halo in the damp air
function lampGlow([x, y, z]: [number, number, number]): THREE.Object3D {
  const group = new THREE.Group();
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.03, 0.42),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.7, 2.9) }),
  );
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 3.6),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { tint: { value: new THREE.Color(MOON_COLOR) } },
      vertexShader: `varying vec2 v;
void main(){ v=uv-.5; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); p.xy+=position.xy; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `uniform vec3 tint; varying vec2 v;
void main(){ float r=length(v)*2.; gl_FragColor=vec4(tint*pow(max(1.-r,0.),2.6)*.3,1.); }`,
    }),
  );
  halo.renderOrder = 16;
  group.add(head, halo);
  group.position.set(x, y, z);
  return group;
}
