// The allied mech of the mission script as the screen draws it (SB-170, SB-2082): the three views' sniper or scout type
// (data/mechProto.ts's allySniper and allyScout) at a smaller size, with the friendly side's band and number, running
// along its way and facing the nearest enemy (its shot is the game's `allyFire`, drawn from that event, SB-2301), and the
// same machine dark, lying over once it has fallen. It reads GameModel and never writes it. A model is built when its ally
// is first drawn. During the landing the five are aboard the crafts beside the player's and are drawn standing on their
// decks, but they do not shoot (the logic holds them until the mech is ashore); the other cutscenes hide them.
//
// The rig moves every frame: the legs swing with the speed the model moved at since the last frame, the arms pull back on
// the frame of a shot, and a fallen ally tips over to the wreck's tilt and sinks before the wreck takes its place
// (SB-2415).
import * as THREE from 'three';
import { type Rng } from '@engine/core/index.ts';
import { scene } from '@engine/render/index.ts';
import { ALLY_FALL, ALLY_FIRE_TUNE, ALLY_TUNE, allyKitOf, type AllyKit, type AllyShape } from '../data/allies.ts';
import { BLAST_LIFT } from '../data/boom.ts';
import { type ProtoAllyKitId } from '../data/mechProto.ts';
import { CUTSCENE_SEC } from '../data/script.ts';
import type { AllyState } from '../logic/allies.ts';
import { cutsceneSail } from '../logic/cutscene.ts';
import type { GameModel } from '../logic/game.ts';
import { nearestFoe } from '../logic/support.ts';
import type { Battle } from './battle/index.ts';
import { spawnBoom } from './boom.ts';
import { spawnMuzzleFlash, type GunfireView } from './gunfire.ts';
import { animateProtoMech, buildProtoMech, disposeProtoMech, protoMuzzle } from './mechProtoModel.ts';

export const ALLY_MESH_NAME = 'ally';

interface AllyModel {
  run: THREE.Group; // the ally standing and running
  wreck: THREE.Group; // the same boxes dark, lying over; shown in place of `run` once the ally is down
  fireT: number; // seconds until its next tracer (s)
  lastX: number; // where it stood last frame, so its speed is how far it moved (m)
  lastZ: number;
  fallT: number | null; // seconds into its fall; null while it stands, ALLY_FALL.sec once the wreck is shown
}

export interface AllyView {
  models: Map<string, AllyModel>; // by the ally's id
}

export function buildAllyView(): AllyView {
  return { models: new Map() };
}

// The two kits' names in the table of data/mechProto.ts.
const KIT_OF: Record<AllyKit, ProtoAllyKitId> = { sniper: 'allySniper', scout: 'allyScout' };

// Builds the ally's machine, running or wrecked. The parts are the sniper's or the scout's with the friendly band and
// number, and the wreck is the same model in the dark palette (the ammo and the lamps blackened). The meshes get the
// ally's name, so a count of the player's mech's meshes (named 'mech-proto') does not take them. The dev view builds
// one without adding it to the scene.
export function buildAllyMech(shape: AllyShape, kit: AllyKit = 'sniper'): THREE.Group {
  const group = buildProtoMech(ALLY_TUNE.height, KIT_OF[kit], shape === 'wreck' ? 'allyWreck' : undefined);
  group.name = ALLY_MESH_NAME;
  group.traverse(object => {
    object.name = ALLY_MESH_NAME;
  });
  return group;
}

function buildModel(shape: AllyShape, kit: AllyKit): THREE.Group {
  const group = buildAllyMech(shape, kit);
  scene.add(group);
  return group;
}

function modelOf(view: AllyView, ally: AllyState): AllyModel {
  let model = view.models.get(ally.id);
  if (model === undefined) {
    const kit = allyKitOf(ally.id);
    model = {
      run: buildModel('run', kit),
      wreck: buildModel('wreck', kit),
      fireT: ALLY_TUNE.fireEvery,
      lastX: ally.x,
      lastZ: ally.z,
      // one already down when first drawn (a checkpoint's ally) starts as the wreck, as it always did
      fallT: ally.down ? ALLY_FALL.sec : null,
    };
    // the e2e finds one ally among the five by its id
    model.run.userData.allyId = ally.id;
    model.wreck.userData.allyId = ally.id;
    view.models.set(ally.id, model);
  }
  return model;
}

// Puts each ally at its place, or its wreck once it is down, and has the ones on their feet face the nearest enemy within
// its kit's range, or show a tracer ahead when none is near (that one is only a look). The shot at an enemy is drawn
// from the game's `allyFire` event instead, so what is seen is what takes health (SB-2301), and the enemies' shot at an
// ally is drawn from its `allyTargeted` event (SB-2302). One that has reached the end of its way keeps facing its post.
export function drawAllies(
  view: AllyView,
  game: GameModel,
  battle: Battle,
  gunfire: GunfireView,
  rng: Rng,
  dt: number,
): void {
  const cutscene = game.script.cutscene;
  const aboard = cutscene !== null && cutscene.id === 'landing';
  const shown = cutscene === null || aboard;
  // While the landing brings the craft in, the five ride on their decks: the game's allies stand at the shore's deck
  // points, so the picture moves them seaward with the craft (the models only; their state stays put).
  const sail = cutscene !== null && aboard ? cutsceneSail(cutscene.id, CUTSCENE_SEC[cutscene.id] - cutscene.left) : 0;
  const enemies = game.enemies.filter(enemy => enemy.hp > 0);
  const speed = ALLY_TUNE.tracerSpeed;
  for (const ally of game.allies) {
    if (!shown && !view.models.has(ally.id)) continue;
    const model = modelOf(view, ally);
    const fired = game.events.some(event => event.kind === 'allyFire' && event.id === ally.id);
    const downEvent = shown && game.events.some(event => event.kind === 'allyDown' && event.id === ally.id);
    // A fall starts on its own event, with one small blast. One that is already down without one (a checkpoint's ally, a
    // state set by hand) starts as the wreck.
    if (model.fallT === null && (downEvent || ally.down)) {
      model.fallT = downEvent ? 0 : ALLY_FALL.sec;
      if (downEvent) spawnBoom('small', ally.x, ally.y + BLAST_LIFT.small, ally.z);
    }
    const fall = model.fallT ?? ALLY_FALL.sec;
    const falling = ally.down && fall < ALLY_FALL.sec;
    const fallen = ally.down && !falling;
    // the fall eases in and out, so the machine goes over rather than snapping to the wreck's tilt
    const share = Math.min(1, Math.max(0, fall / ALLY_FALL.sec));
    const smooth = share * share * (3 - 2 * share);
    const tilt = falling ? ALLY_TUNE.wreckTilt * smooth : 0;
    // its speed is how far it moved since the last frame; aboard the craft or down, it does not walk
    const moved = dt > 0 ? Math.hypot(ally.x - model.lastX, ally.z - model.lastZ) / dt : 0;
    model.lastX = ally.x;
    model.lastZ = ally.z;
    model.run.visible = shown && !fallen;
    model.wreck.visible = shown && fallen;
    model.run.position.set(ally.x, ally.y - (falling ? ALLY_FALL.sink * smooth : 0), ally.z + sail);
    model.run.rotation.set(0, ally.yaw, tilt, 'YXZ');
    model.wreck.position.set(ally.x, ally.y, ally.z + sail);
    model.wreck.rotation.set(0, ally.yaw, ALLY_TUNE.wreckTilt, 'YXZ');
    // the fall moves on after this frame is drawn, so the event's own frame still stands upright
    if (falling) model.fallT = fall + dt;
    if (!shown) continue;
    // the same pick as the game's shot, so the mech faces the enemy it fires at and a sleeping nest it never shoots is not one
    const enemy = aboard || ally.down ? null : nearestFoe(enemies, ally, ALLY_FIRE_TUNE[allyKitOf(ally.id)].range);
    // it faces its enemy every frame, so the body does not snap back between shots; the state's yaw is left alone
    if (enemy !== null) model.run.rotation.y = Math.atan2(-(enemy.x - ally.x), -(enemy.z - ally.z));
    // with no enemy near it shows a tracer ahead now and then, which takes nothing
    let look = false;
    if (!aboard && !ally.down && enemy === null) {
      model.fireT -= dt;
      if (model.fireT <= 0) {
        model.fireT = ALLY_TUNE.fireEvery;
        look = true;
      }
    }
    animateProtoMech(
      model.run,
      {
        speed: !aboard && !ally.down ? moved : 0,
        grounded: true,
        boosting: false,
        landSpeed: null,
        fired: fired || look,
      },
      dt,
    );
    if (!look) continue;
    // The look's tracer and flash leave the rifle's mouth once the arm has this frame's pose; the scout's scanner has no
    // mouth, so it keeps the older place ahead of its feet.
    const muzzle = protoMuzzle(model.run);
    const at = muzzle ?? {
      x: ally.x - Math.sin(ally.yaw) * ALLY_TUNE.fireAhead,
      y: ally.y + ALLY_TUNE.fireHeight,
      z: ally.z - Math.cos(ally.yaw) * ALLY_TUNE.fireAhead,
    };
    spawnMuzzleFlash(gunfire, ALLY_FIRE_TUNE[allyKitOf(ally.id)].flash, at.x, at.y, at.z);
    const fx = -Math.sin(ally.yaw);
    const fz = -Math.cos(ally.yaw);
    battle.tracer(at, {
      x: fx * speed + rng.rand(-ALLY_TUNE.tracerSpread, ALLY_TUNE.tracerSpread),
      y: rng.rand(-ALLY_TUNE.tracerSpread, ALLY_TUNE.tracerSpread) / 2,
      z: fz * speed,
    });
  }
}

// Where the ally's rifle mouth is in the world this frame, for the tracer and the flash the game's `allyFire` event
// draws (SB-2415); null when the model is not built or its kit has no muzzle (the scout's scanner). The vector is the
// muzzle helper's own, so the caller uses it that frame only.
export function allyMuzzle(view: AllyView, id: string): THREE.Vector3 | null {
  const model = view.models.get(id);
  if (model === undefined) return null;
  return protoMuzzle(model.run);
}

// Takes the models out of the scene.
export function removeAllyView(view: AllyView): void {
  for (const model of view.models.values()) {
    for (const group of [model.run, model.wreck]) {
      scene.remove(group);
      disposeProtoMech(group);
    }
  }
  view.models.clear();
}
