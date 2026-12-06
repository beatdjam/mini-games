// The map as the screen draws it: the ground tiles and props, the mission's targets, and the fog and camera range they
// are seen through. The game and the dev views that walk a map both build it from here.
import * as THREE from 'three';
import { camera, scene } from '@engine/render/index.ts';
import { M1_SHUTTERS, type ShutterDef } from '../data/battery.ts';
import { SKY_COLOR } from '../data/colors.ts';
import { FORTRESS_SHUTTER_TUNE, GATE_SHUTTER } from '../data/fortress.ts';
import { PILLBOX_BREAK } from '../data/pillbox.ts';
import { TARGET_SIZE, TILE_SIZE, WRECK_SCALE_Y } from '../data/props.ts';
import { RUBBLE_OF, TARGET_RUBBLE, type RubbleMaterial } from '../data/rubble.ts';
import { FADE_TUNE } from '../data/tune.ts';
import type { MapBounds, MapDef, Prop } from '../data/types.ts';
import type { GameModel } from '../logic/game.ts';
import { blastPropIndexes } from '../logic/blasts.ts';
import { blockingPropIndexes, cameraBlockers } from '../logic/mapShapes.ts';
import { cameraBoxesOfRect } from './camera.ts';
import { buildAtmosphere } from './atmosphere.ts';
import { buildDecor } from './decor.ts';
import { addFadeProp, dropFade, lowRects, newFadeSet, type FadeSet } from './fade.ts';
import { buildShore } from './shore.ts';
import { shutterHousingGeometry, shutterPlateGeometry } from './shutterModel.ts';
import { breakPropSlot, buildOutdoor, buildTargets, RubbleSet, type OutdoorBuild, type PropSlot } from './outdoor.ts';

const FOG_NEAR = 100; // m
const FOG_FAR = 240; // m; the map is 340 m deep, so the far end appears as the mech comes closer
const CHUNK = 32; // m
const CHUNK_MIN = 3000; // triangles
const WRECK_COLOR = 0x1f1c18; // the colour a broken pillbox keeps as it sinks

// The fog's numbers the map views set; #view-fx starts from the same ones when its own look is off.
export const MAP_FOG = { near: FOG_NEAR, far: FOG_FAR } as const;

export interface World {
  built: OutdoorBuild; // the ground and props, and their chunks
  targets: Map<string, THREE.Mesh>; // the mission's targets by id
  targetGroup: THREE.Group; // every target and shutter, to take out when the world is built again
  shutters: Map<string, THREE.Mesh>; // the armour plate before a target, by the target's id; hidden once it is open
  gate: THREE.Mesh | null; // the sea gate's plate (SB-2300); null on a map without the gate, hidden once it is open
  shore: THREE.Group; // the sea and the landing craft, to take out with them
  fade: FadeSet; // the low props that turn see-through when they stand between the camera and the mech (SB-2048)
  slots: Map<number, PropSlot>; // a breakable or blast-opened prop's place in map.props -> where it is drawn
  broken: Set<number>; // the props already drawn broken or opened
  opened: Set<string>; // the blast points whose hole is already open in the draw, so the props are not searched again
  breaks: Map<string, number>; // a target's id -> the seconds since it broke, for the pillboxes' sink
  wrecked: Set<string>; // the targets already hidden and given their rubble
}

// The tiles that cover the whole bounds. The last row and column may hang a little past the edge, so no gap is left.
export function groundTiles(bounds: MapBounds): Prop[] {
  const cols = Math.ceil((bounds.maxX - bounds.minX) / TILE_SIZE);
  const rows = Math.ceil((bounds.maxZ - bounds.minZ) / TILE_SIZE);
  const tiles: Prop[] = [];
  for (let row = 0; row < rows; row++) {
    const z = bounds.minZ + TILE_SIZE / 2 + row * TILE_SIZE;
    for (let col = 0; col < cols; col++) {
      const x = bounds.minX + TILE_SIZE / 2 + col * TILE_SIZE;
      tiles.push({ kind: 'tile', x, z, yaw: 0, scale: 0.9 + ((row + col) % 3) * 0.07 });
    }
  }
  return tiles;
}

// The props a blast point would take out of its line, for the draw: their copies get a slot now, so a blast can lower
// them where they stand without a new mesh.
function blastPropsOf(map: MapDef): Set<Prop> {
  const props = new Set<Prop>();
  for (const blast of map.blasts ?? []) {
    for (const index of blastPropIndexes(map, blast)) props.add(map.props[index]);
  }
  return props;
}

// How many piles of each material the map may leave: every breakable or collapsing prop, every blast-opened prop, and
// every target but the pillbox. The rubble meshes are built once with this many places, so breaking one adds no draw.
function rubbleCapacity(map: MapDef, blastProps: ReadonlySet<Prop>): Record<RubbleMaterial, number> {
  const capacity: Record<RubbleMaterial, number> = { concrete: 0, iron: 0, wood: 0 };
  for (const prop of map.props) {
    if (prop.breakable !== true && prop.collapse !== true && !blastProps.has(prop)) continue;
    const material = RUBBLE_OF[prop.kind];
    if (material) capacity[material]++;
  }
  for (const target of map.targets) {
    const material = TARGET_RUBBLE[target.kind];
    if (material) capacity[material]++;
  }
  return capacity;
}

// Builds the walkable map into the scene and returns what was built. Hiding the start-up field is left to the caller.
// `air` false leaves out the beach's air (its smoke, haze, fires and grade): #view-fx's stage 0 asks for no effects.
export function buildWorld(map: MapDef, air = true): World {
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : new THREE.Fog(SKY_COLOR, FOG_NEAR, FOG_FAR);
  fog.near = FOG_NEAR;
  fog.far = FOG_FAR;
  scene.fog = fog;
  camera.far = FOG_FAR + 20;
  camera.updateProjectionMatrix();

  const blastProps = blastPropsOf(map);
  const built = buildOutdoor([...groundTiles(map.bounds), ...map.props], {
    chunk: CHUNK,
    chunkMin: CHUNK_MIN,
    slotProps: blastProps,
    rubble: new RubbleSet(rubbleCapacity(map, blastProps)),
  });
  // the decorations are drawn with the props, so they go when the world is built again; they add no hit box (SB-2413)
  built.group.add(buildDecor(map.decor ?? []));
  scene.add(built.group);

  const targetGroup = buildTargets(map.targets);
  scene.add(targetGroup);
  const shore = buildShore(map.bounds);
  scene.add(shore);
  // the air over the beach: its smoke, haze, fires and screen grade (SB-1440). A new map replaces the last one's
  if (air) buildAtmosphere(map);
  const targets = new Map<string, THREE.Mesh>();
  for (const child of targetGroup.children) {
    if (child instanceof THREE.Mesh) targets.set(child.name, child);
  }

  // a shutter's plate stands in front of its target, toward the sea (+z); it is a stage prop and stops no shot itself
  const shutters = new Map<string, THREE.Mesh>();
  for (const def of M1_SHUTTERS) {
    const place = map.targets.find(target => target.id === def.target);
    if (!place) continue;
    // the plate and, standing on its top edge, the winding machine (view/shutterModel.ts, SB-2052); both take their colours
    // from their vertices
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const plate = new THREE.Mesh(shutterPlateGeometry(def.w, def.h, def.d), material);
    plate.name = `sb-shutter-${def.target}`;
    const housing = new THREE.Mesh(shutterHousingGeometry(def.w, def.d), material);
    housing.name = `sb-shutter-housing-${def.target}`;
    housing.position.y = def.h / 2;
    plate.add(housing);
    const baseY = place.y ?? 0; // a nest stands on the wall's top
    plate.userData.baseY = baseY;
    plate.position.set(place.x, baseY + def.h / 2, place.z + TARGET_SIZE[place.kind].d / 2 + def.gap + def.d / 2);
    targetGroup.add(plate);
    shutters.set(def.target, plate);
  }

  // the sea gate's plate (SB-2300): as wide as the gate and as tall as the wall, with the winding machine on its top
  // edge over the wall. It stands in the gate's opening and rolls up like the nest's plate when the nest falls.
  let gate: THREE.Mesh | null = null;
  if (map.targets.some(target => GATE_SHUTTER.opensWhen.some(id => id === target.id))) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const plate = new THREE.Mesh(shutterPlateGeometry(GATE_SHUTTER.w, GATE_SHUTTER.h, GATE_SHUTTER.d), material);
    plate.name = 'sb-gate-shutter';
    const housing = new THREE.Mesh(shutterHousingGeometry(GATE_SHUTTER.w, GATE_SHUTTER.d), material);
    housing.name = 'sb-gate-shutter-housing';
    housing.position.y = GATE_SHUTTER.h / 2;
    plate.add(housing);
    plate.userData.baseY = 0;
    plate.position.set(GATE_SHUTTER.x, GATE_SHUTTER.h / 2, GATE_SHUTTER.z);
    targetGroup.add(plate);
    gate = plate;
  }

  // cameraBoxesOfRect runs over cameraBlockers' rects, which put the blocking props first in map.props' order, so the
  // boxes of rect i belong to blockingPropIndexes(map)[i]: the fade below takes the low props' boxes. The targets and
  // the three crafts' rects come after the props'.
  const rects = cameraBlockers(map);
  const boxesByRect = rects.map(cameraBoxesOfRect);
  // A low prop is no wall: it fades when it is between the camera and the mech, and the rects past the props' are never
  // low (SB-2048).
  const owners = blockingPropIndexes(map);
  const lowRect = lowRects(map, rects.length, FADE_TUNE);
  const slots = new Map<number, PropSlot>();
  map.props.forEach((prop, index) => {
    const slot = built.slots.get(prop);
    if (slot) slots.set(index, slot);
  });

  const fade = newFadeSet(built.group, built.slots);
  lowRect.forEach((low, i) => {
    if (!low) return;
    for (const box of boxesByRect[i]) addFadeProp(fade, owners[i], map.props[owners[i]], box);
  });

  return {
    built,
    targets,
    targetGroup,
    shutters,
    gate,
    shore,
    fade,
    slots,
    broken: new Set(),
    opened: new Set(),
    breaks: new Map(),
    wrecked: new Set(),
  };
}

// The nest's plate rolls up and the nest rises over FORTRESS_SHUTTER_TUNE.openSec once the shutter is open (SB-2051); shut,
// the plate stands full and the nest sits sunk into the wall.
function rollShutter(
  world: World,
  game: GameModel,
  plate: THREE.Mesh,
  def: ShutterDef,
  open: boolean,
  dt: number,
): void {
  const k = rollPlate(plate, def.h, open, FORTRESS_SHUTTER_TUNE.openSec, dt);
  const baseY = typeof plate.userData.baseY === 'number' ? plate.userData.baseY : 0;
  const target = game.targets.find(item => item.id === def.target);
  const mesh = world.targets.get(def.target);
  if (mesh && target && target.hp > 0) mesh.position.y = baseY - FORTRESS_SHUTTER_TUNE.sink * (1 - k);
}

// Rolls a plate up under its fixed top edge over `sec` seconds (1 open, 0 shut) and returns the smooth share. The
// progress is the plate's own (`userData.open`): a plate first seen open (a checkpoint or a suspend brings one back)
// starts fully open, and one seen shut starts at 0, so the state needs nothing more than the game's own. The winding
// machine over the plate keeps its height.
function rollPlate(plate: THREE.Mesh, h: number, open: boolean, sec: number, dt: number): number {
  const before = typeof plate.userData.open === 'number' ? plate.userData.open : 1;
  const share = open ? Math.min(1, before + (sec <= 0 ? 1 : dt / sec)) : 0;
  plate.userData.open = share;
  const k = share * share * (3 - 2 * share); // smooth in and out
  const baseY = typeof plate.userData.baseY === 'number' ? plate.userData.baseY : 0;
  plate.visible = k < 1;
  plate.scale.y = Math.max(0.001, 1 - k);
  plate.position.y = baseY + h - (h * plate.scale.y) / 2;
  const housing = plate.children[0];
  if (housing) housing.scale.y = 1 / plate.scale.y;
  return k;
}

// The sea gate's plate rolls up once the wall's nest is down (SB-2300), at the nest's own plate's speed.
function rollGate(world: World, game: GameModel, dt: number): void {
  if (!world.gate) return;
  const open = GATE_SHUTTER.opensWhen.every(id => (game.targets.find(target => target.id === id)?.hp ?? 0) <= 0);
  rollPlate(world.gate, GATE_SHUTTER.h, open, GATE_SHUTTER.openSec, dt);
}

// Breaks every target whose health is gone, hides every shutter that is open, and every prop the game has broken or a
// blast has opened: its copy is buried and the kind's rubble and scorch take its place. A blasted line is drawn open
// from the first frame after a checkpoint or a suspend brings it back. A pillbox goes down over PILLBOX_BREAK.sec
// instead, so its fall reads as the road opening: the seconds live here, in the view, and a save or a checkpoint needs
// nothing new. Called every frame: a pillbox keeps sinking until PILLBOX_BREAK.sec, while every other broken target is
// left as it is once its rubble is down, and a blast point's hole is searched only on the frame it opens.
export function syncWorld(world: World, game: GameModel, dt: number): void {
  for (const target of game.targets) {
    if (target.hp > 0) continue;
    const mesh = world.targets.get(target.id);
    if (!mesh) continue;
    if (target.kind === 'pillbox') {
      // A pillbox already down when the world is built (a checkpoint or a suspend brings one back) has no seconds yet:
      // start it fully down, so it does not sink again.
      const before = world.breaks.get(target.id) ?? PILLBOX_BREAK.sec;
      const at = Math.min(PILLBOX_BREAK.sec, before + dt);
      world.breaks.set(target.id, at);
      const share = PILLBOX_BREAK.sec <= 0 ? 1 : Math.min(1, at / PILLBOX_BREAK.sec);
      const k = share * share * (3 - 2 * share); // smooth in and out
      mesh.scale.y = 1 + (WRECK_SCALE_Y - 1) * k;
      mesh.position.y = -PILLBOX_BREAK.sink * k;
      mesh.rotation.x = -PILLBOX_BREAK.lean * k; // toward the land (-z); the yaw in rotation.y stays
      if (mesh.material instanceof THREE.MeshLambertMaterial) mesh.material.color.setHex(WRECK_COLOR);
    } else {
      // Every other target hides in place and leaves its material's rubble: one pile and one scorch, added once, at
      // the target's own base height (the sea wall's nest stands on the wall) and turned the way it stood.
      if (world.wrecked.has(target.id)) continue;
      world.wrecked.add(target.id);
      mesh.visible = false;
      const material = TARGET_RUBBLE[target.kind];
      const size = TARGET_SIZE[target.kind];
      if (material && world.built.rubble) {
        const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, mesh.rotation.y, 0));
        world.built.rubble.add(material, mesh.position.clone(), turn, size.w, size.d);
      }
    }
  }
  for (const shutter of game.shutters) {
    const plate = world.shutters.get(shutter.target);
    if (!plate) continue;
    const def = M1_SHUTTERS.find(item => item.target === shutter.target);
    if (def?.opensOnFlag === undefined) {
      plate.visible = !shutter.open;
      continue;
    }
    rollShutter(world, game, plate, def, shutter.open, dt);
  }
  rollGate(world, game, dt);
  for (const breakable of game.breakables) {
    if (breakable.hp > 0) continue;
    breakPropAt(world, breakable.prop);
  }
  for (const blast of game.blasts) {
    if (!blast.blasted || world.opened.has(blast.id)) continue;
    world.opened.add(blast.id);
    for (const prop of blastPropIndexes(game.map, blast)) breakPropAt(world, prop);
  }
  // The fortress blast's walls and its land door (SB-1860): the game keeps their places in map.props, and every one is
  // lowered once, whether it was broken this frame or is already down after a checkpoint or a suspend.
  for (const prop of game.brokenProps) breakPropAt(world, prop);
}

// Buries one prop where it stands and leaves its rubble, once.
function breakPropAt(world: World, prop: number): void {
  if (world.broken.has(prop)) return;
  // a prop that is fading has its copy in the see-through twin: put it back before the break buries it
  dropFade(world.fade, prop);
  const slot = world.slots.get(prop);
  if (slot) breakPropSlot(slot, world.built.rubble);
  world.broken.add(prop);
}
