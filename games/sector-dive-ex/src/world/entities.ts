import type {
  Boss,
  EBullet,
  Enemy,
  PBullet,
  Pickup,
  PickupKind,
  RegularEnemy,
  Medic,
  Shielded,
  Sniper,
  Trooper,
  Wave,
  Weapon,
} from '../data/types.ts';
import * as THREE from 'three';
import { clamp, rand } from '@engine/core/index.ts';
import { spawn, worldGroup } from '@engine/core/index.ts';
import { sfx } from '@engine/audio/index.ts';
import { basicMat, disposeTree, dynGroup } from '@engine/render/index.ts';
import { T, blocked, floorY, isFloor, tileCoord, tileIndex, walkable } from '@engine/world/index.ts';
import { aimFan, ringAngles, takeFromPool } from '@engine/world/index.ts';
import { ENEMY, ENEMY_TUNE } from '../data/enemies.ts';
import { geoCache } from './render.ts';
import { level } from './levelState.ts';
import { plainLooks } from './looks.ts';
import { dressEBullet } from './models/ebulletLooks.ts';
const WAVE_FRONT_OPACITY = 1; // a shockwave with the looks on (its picture already fades it out upward)
// the picture on a shockwave's wall: from the floor up, a white-hot line, then light that thins out to nothing
let waveTex: THREE.CanvasTexture | null = null;
function waveFront(): THREE.CanvasTexture {
  if (waveTex) return waveTex;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!,
    up = g.createLinearGradient(0, 128, 0, 0);
  up.addColorStop(0, 'rgba(255,255,255,1)');
  up.addColorStop(0.1, 'rgba(255,255,255,.95)');
  up.addColorStop(0.22, 'rgba(255,255,255,.5)');
  up.addColorStop(0.6, 'rgba(255,255,255,.16)');
  up.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = up;
  g.fillRect(0, 0, 4, 128);
  waveTex = new THREE.CanvasTexture(c);
  return waveTex;
}
const TRACER_HOT = 0xfff0c4; // a tracer's colour
const ROCKET_STEEL = 0x6f777f; // a rocket's body

import { player, run } from '../actors/player.ts';
import { damageScaleAt } from '../core/stages.ts';
import { buildEnemyMesh, buildPickupMesh, makeLaser } from './models.ts';
import { COLOR } from '../data/colors.ts';
// ================= entities =================
// What an enemy, a pickup and a shockwave do each frame. That code reads this file and the screens above it, so it is
// handed over at the start-up (flow/update.ts boot)
interface EntityUpdates {
  enemy: (e: Enemy, dt: number) => void;
  pickup: (p: Pickup, dt: number) => void;
  wave: (w: Wave, dt: number) => void;
}
let updates!: EntityUpdates;
export function setEntityUpdates(u: EntityUpdates) {
  updates = u;
}
const HOMING_SIZE = 1.3; // size of the bosses' homing bullets (shootHoming)
// pickups and shockwaves live in the engine world (engine/src/core/world.ts) with tag 'pickup' / 'wave'
// enemies (bosses included) are an engine world group updated at order 10; `enemies` is that group's list
export const ENEMY_GROUP = worldGroup('enemy', 10);
// the living enemies: the group's list
export const enemies = ENEMY_GROUP.list as Enemy[];
export let boss: Boss | null = null; // the boss of this stage (set by setBoss)
export let nearPickup: Pickup | null = null; // the pickup in reach for the interact key (set by setNear)
export let nearPickupDist = 1.9; // its distance (m)
export let target: AimTarget | null = null; // aim assist / autofire lock (set by setTarget)
// what the aim assist / autofire locks onto: an enemy and the point on it (a body of a multi-body boss)
export interface AimTarget {
  e: Enemy;
  p: THREE.Vector3;
}
export function setBoss(b: Boss | null) {
  boss = b;
}
export function setTarget(e: AimTarget | null) {
  target = e;
}
// the weapon pickup nearest to the player (and its distance, if given)
export function setNear(w: Pickup | null, d?: number) {
  nearPickup = w;
  if (d !== undefined) nearPickupDist = d;
}
export const pBullets: PBullet[] = [],
  eBullets: EBullet[] = [];
// far / farMul: rail damage bonus past `far` metres; kb: knockback; rail: punches through shields; shot: id of the trigger pull
// direct: the rocket's extra on the enemy it hits
interface ShotOptions {
  far?: number;
  farMul?: number;
  direct?: number;
  kb?: number;
  rail?: boolean;
  shot?: number;
}
export function spawnPBullet(
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  speed: number,
  dmg: number,
  pierce: number,
  blast: number,
  color: number,
  grav: number,
  opt?: ShotOptions,
) {
  // a very fast gun with many split rounds can have hundreds in the air: when the pool is full the oldest round is
  // reused, so a new shot is never silently dropped (it used to vanish, hits and all)
  const b = takeFromPool(pBullets, geoCache.pbullet, 480, true);
  if (!b) return;
  b.alive = true;
  b.x = pos.x;
  b.y = pos.y;
  b.z = pos.z;
  b.vx = dir.x * speed;
  b.vy = dir.y * speed;
  b.vz = dir.z * speed;
  b.dmg = dmg;
  b.pierce = pierce;
  b.blast = blast || 0;
  b.grav = grav || 0;
  b.life = blast ? 4 : 1.6;
  b.color = color;
  b.hit.clear();
  b.ox = pos.x;
  b.oz = pos.z;
  const o: ShotOptions = opt || {};
  b.far = o.far || 0;
  b.farMul = o.farMul || 1; // rail gun: bonus beyond `far` metres
  b.direct = o.direct || 0;
  b.kb = o.kb || 0;
  b.rail = !!o.rail;
  b.shot = o.shot || 0;
  // With the looks on, a bullet is a tracer: a short white-hot streak, whatever the weapon (a rail round stays a long
  // bolt in the weapon's colour: it is not a bullet). A rocket is dark steel
  const tracer = !plainLooks() && !blast && !o.rail;
  b.mesh.geometry = blast ? geoCache.rocket : tracer ? geoCache.tracer! : geoCache.pbullet;
  b.mesh.material = basicMat(blast ? (plainLooks() ? 0xd8dde3 : ROCKET_STEEL) : tracer ? TRACER_HOT : color);
  b.mesh.visible = true;
  b.mesh.position.set(b.x, b.y, b.z);
  b.mesh.lookAt(b.x + dir.x, b.y + dir.y, b.z + dir.z);
}
function spawnEBullet(
  x: number,
  y: number,
  z: number,
  vx: number,
  vy: number,
  vz: number,
  dmg: number,
  color: number,
  size?: number,
  homing?: number,
  needle?: boolean,
) {
  const b = takeFromPool(eBullets, geoCache.ebullet, 360);
  if (!b) return;
  b.alive = true;
  b.x = x;
  b.y = y;
  b.z = z;
  b.ox = x;
  b.oz = z;
  b.vx = vx;
  b.vy = vy;
  b.vz = vz;
  b.dmg = dmg;
  b.life = 6;
  b.size = size || 1;
  b.homing = homing || 0;
  b.speed = Math.hypot(vx, vy, vz);
  b.mesh.material = basicMat(color || COLOR.mag);
  b.mesh.scale.setScalar(b.size);
  b.mesh.visible = true;
  b.mesh.position.set(x, y, z);
  dressEBullet(b, color || COLOR.mag, needle);
}
export function shootAngle(
  x: number,
  y: number,
  z: number,
  ang: number,
  speed: number,
  dmg: number,
  color: number,
  size?: number,
) {
  const s = Math.sin(ang),
    c = Math.cos(ang);
  spawnEBullet(x + s * 1.8, y, z + c * 1.8, s * speed, 0, c * speed, dmg, color, size);
}
export function ring(
  x: number,
  y: number,
  z: number,
  n: number,
  speed: number,
  off: number,
  dmg: number,
  color: number,
  size?: number,
) {
  ringAngles(n, off).forEach(a => shootAngle(x, y, z, a, speed, dmg, color, size));
  sfx('eshot', 60);
}
export function fanAt(
  x: number,
  y: number,
  z: number,
  n: number,
  spread: number,
  speed: number,
  dmg: number,
  color: number,
) {
  // aimed at the player's chest, with a little random spread per bullet
  aimFan(x, y, z, player.x, player.fy + 1.2, player.z, n, spread, 0.03).forEach(([dx, dy, dz]) =>
    spawnEBullet(x, y, z, dx * speed, dy * speed, dz * speed, dmg, color),
  );
  sfx('eshot', 60);
}
// one bullet from (x, y, z) straight at the point (tx, ty, tz); needle: drawn as a thin needle (SURGEON's)
export function shootAtPoint(
  x: number,
  y: number,
  z: number,
  tx: number,
  ty: number,
  tz: number,
  speed: number,
  dmg: number,
  color: number,
  size?: number,
  needle?: boolean,
) {
  const vx = tx - x,
    vy = ty - y,
    vz = tz - z;
  const l = Math.hypot(vx, vy, vz) || 1;
  spawnEBullet(x, y, z, (vx / l) * speed, (vy / l) * speed, (vz / l) * speed, dmg, color, size, undefined, needle);
}
// a homing bullet flying out sideways at angle ang from `reach` m off (x, z); rise: its climb (m/s); homing: how hard it turns toward the player
export function shootHoming(
  x: number,
  y: number,
  z: number,
  ang: number,
  speed: number,
  dmg: number,
  color: number,
  opt: { reach: number; rise: number; homing: number },
) {
  const s = Math.sin(ang),
    c = Math.cos(ang);
  spawnEBullet(
    x + s * opt.reach,
    y,
    z + c * opt.reach,
    s * speed,
    opt.rise,
    c * speed,
    dmg,
    color,
    HOMING_SIZE,
    opt.homing,
  );
}

export function spawnEnemy(type: string, x: number, z: number, room: number, diff: number): RegularEnemy {
  const def = ENEMY[type],
    m = buildEnemyMesh(def),
    fy = floorY(x, z);
  m.g.position.set(x, fy + def.y, z);
  dynGroup.add(m.g);
  m.g.userData.anim = m.anim; // how a look's parts move (actors/enemies.ts); undefined for a plain model
  const e: RegularEnemy = {
    type,
    def,
    mesh: m.g,
    body: m.body,
    mat: m.mat,
    baseEI: m.glow, // group, spinning body, body material, normal glow
    x,
    z,
    fy, // position on the floor and feet height
    y: def.y, // body height above the feet
    r: def.r,
    hitR: def.hitR, // collision radius, hit sphere radius
    hp: def.hp * diff,
    maxHp: def.hp * diff,
    dmg: def.dmg * ENEMY_TUNE.dmgMul * (run ? damageScaleAt(run.stage) : 1),
    room, // room index (-1 = not tied to a room, e.g. boss minions)
    floor: level.floor, // the building floor the room is on (-1 outside a building)
    active: false, // wakes up when the player comes near (see wakeCheck)
    cd: rand(0.8, 1.8), // ranged / sniper cooldown
    mcd: 0, // melee cooldown
    t: rand(0, 6), // animation clock
    flash: 0, // hit flash timer
    side: Math.random() < 0.5 ? -1 : 1, // strafe direction for `keep` enemies
    face: 0, // facing angle (turns gradually when def.turn is set)
    stun: 0, // seconds of stagger left (shield break)
    burstN: 0,
    burstT: 0, // rounds left in a burst, time to the next (trooper)
    // set later by behaviour code: fuse (bomber), detonated, kbShot (last shot that knocked it back)
  };
  if (def.shield) {
    e.shieldHp = def.shieldHp! * diff; // shield breaks at 0
    e.shieldParts = m.g.userData.shield; // plate + outline meshes, removed on break
  }
  if (def.sniper) {
    e.laser = makeLaser(COLOR.mag);
    e.aim = 0;
    e.lock = [0, 0, 0];
  }
  if (def.medic) {
    e.laser = makeLaser(COLOR.repair); // the repair beam
    e.patient = null;
    e.pickT = 0;
  }
  if (def.humanoid) {
    // head, chest and legs are hit separately (kept in place by poseHumanoid); walk cycle state
    e.rig = m.g.userData.rig;
    e.walk = 0;
    e.px = x;
    e.pz = z;
    e.kick = 0;
    e.parts = [
      { p: new THREE.Vector3(), r: 0.36 },
      { p: new THREE.Vector3(), r: 0.62 },
      { p: new THREE.Vector3(), r: 0.5 },
    ];
  }
  return spawnEnemyObj(e);
}
// type guards: the fields of a shield / sniper / trooper / repair drone are set by spawnEnemy for exactly those types
export const isShielded = (e: Enemy): e is Shielded => !e.boss && !!e.def.shield;
// a shield's full plate: its type's shieldHp at the same depth as its hit points
export const shieldMax = (e: RegularEnemy): number => e.def.shieldHp! * (e.maxHp / e.def.hp); // called only for a shield
export const isSniper = (e: Enemy): e is Sniper => !e.boss && !!e.def.sniper;
export const isTrooper = (e: Enemy): e is Trooper => !e.boss && !!e.def.humanoid;
export const isMedic = (e: Enemy): e is Medic => !e.boss && !!e.def.medic;
// joins the enemy group; each frame the engine calls updateEnemy (src/actors/enemies.ts)
export function spawnEnemyObj<T extends Enemy>(e: T): T {
  e.tag = 'enemy';
  e.update = (dt: number) => updates.enemy(e, dt);
  return spawn(e);
}
export function removeEnemyMesh(e: Enemy) {
  disposeTree(e.mesh);
  dynGroup.remove(e.mesh);
  if (e.laser) {
    disposeTree(e.laser);
    dynGroup.remove(e.laser);
    e.laser = null;
  }
  if (e.extra)
    e.extra.forEach((o: THREE.Object3D) => {
      disposeTree(o);
      (o.parent || dynGroup).remove(o);
    });
}

// keep drops out of portal range so they can be picked up without touching the gate
function clearOfPortals(x: number, z: number): [number, number] {
  const R = 3.2;
  for (const pt of level.portals) {
    const dx = x - pt.x,
      dz = z - pt.z,
      d = Math.hypot(dx, dz);
    if (d >= R - 0.05) continue;
    const base = d > 0.01 ? Math.atan2(dz, dx) : Math.random() * Math.PI * 2;
    for (let k = 0; k < 12; k++) {
      const a = base + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI) / 6;
      const nx = pt.x + Math.cos(a) * R,
        nz = pt.z + Math.sin(a) * R;
      const tile = tileIndex(nx, nz);
      if (!blocked(nx, nz, 0.4) && walkable(tile) && !level.hazardTiles[tile]) return clearOfPortals(nx, nz);
    }
  }
  return [x, z];
}
// A drop lands a little to the side of whoever drops it, and by a wall that is inside the wall: its ground is the
// floor's, not the deck's, so by a wall on a deck a weapon would lie 2 m down, out of reach for good. It goes back to
// the nearest floor tile round it
const WALL_GAP = 0.3; // from the wall (m)
function outOfWalls(x: number, z: number): [number, number] {
  const i = tileCoord(x),
    j = tileCoord(z);
  if (isFloor(i, j)) return [x, z];
  let best: [number, number] = [x, z],
    bestD = Infinity;
  for (let b = j - 1; b <= j + 1; b++)
    for (let a = i - 1; a <= i + 1; a++) {
      if (!isFloor(a, b)) continue;
      const nx = clamp(x, a * T + WALL_GAP, (a + 1) * T - WALL_GAP),
        nz = clamp(z, b * T + WALL_GAP, (b + 1) * T - WALL_GAP),
        d = Math.hypot(nx - x, nz - z);
      if (d >= bestD) continue;
      best = [nx, nz];
      bestD = d;
    }
  return best;
}
export function addPickup(
  kind: PickupKind,
  x: number,
  z: number,
  extra?: { value?: number; w?: Weapon; rare?: boolean },
): Pickup {
  const [px, pz] = outOfWalls(...clearOfPortals(x, z));
  const mesh = buildPickupMesh(kind, extra?.w);
  const baseY = (kind === 'bit' ? 0.5 : 1.0) + floorY(px, pz);
  mesh.position.set(px, baseY, pz);
  dynGroup.add(mesh);
  const p: Pickup = Object.assign(
    { tag: 'pickup' as const, kind, x: px, z: pz, y: baseY, mesh, t: rand(0, 6), dead: false },
    extra || {},
  );
  p.update = (dt: number) => updates.pickup(p, dt);
  return spawn(p);
}
export function dropBits(x: number, z: number, total: number) {
  const n = clamp(Math.round(total / 4), 1, 10),
    per = total / n;
  for (let k = 0; k < n; k++) addPickup('bit', x + rand(-0.9, 0.9), z + rand(-0.9, 0.9), { value: per });
}
export function spawnWave(x: number, z: number, speed: number, max: number, dmg: number, color: number) {
  // With the looks on, a shockwave is a front of fire along the ground: white-hot at the floor, its colour above
  // that, gone by the top (a picture on the ring's wall, added to what is behind it). The plain one is a flat band
  const front = plainLooks() ? null : waveFront();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: front ? WAVE_FRONT_OPACITY : 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
    ...(front ? { map: front, blending: THREE.AdditiveBlending } : {}),
  });
  const m = new THREE.Mesh(geoCache.wave, mat);
  m.position.set(x, floorY(x, z) + 0.55, z);
  m.scale.set(0.5, 1, 0.5);
  dynGroup.add(m);
  const w: Wave = spawn({ tag: 'wave' as const, x, z, r: 0.5, speed, max, dmg, hit: false, mesh: m, dead: false });
  w.update = (dt: number) => updates.wave(w, dt);
}
