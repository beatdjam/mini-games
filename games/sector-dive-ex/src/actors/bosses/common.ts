import type { Boss, BossKind, Enemy, RegularEnemy } from '../../data/types.ts';
import * as THREE from 'three';
import { clamp, el } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { sfx } from '@engine/audio/index.ts';
import { dynGroup } from '@engine/render/index.ts';
import { burst, fireball } from '@engine/render/index.ts';
import { clearPool } from '@engine/world/index.ts';
import { floorY, tileIndex } from '@engine/world/index.ts';
import { banner, toast } from '@engine/ui/index.ts';
import { BOSS_META, BOSS_TUNE } from '../../data/bosses.ts';
import { hpGrowth } from '../../data/progress.ts';
import { modeTune } from '../../core/save.ts';
import { progressOf } from '../../core/rules.ts';
import { bossAreaOn } from '../../core/bossArea.ts';
import { arenaCenter } from '../../world/level.ts';
import { level } from '../../world/levelState.ts';
import { BOSS_POOL_SIDE } from '../../world/models/bosses/shared.ts';
import { bossHullMat, groundPool } from '../../world/models/machine.ts';
import { plainLooks } from '../../world/looks.ts';
import { eBullets, enemies, setBoss, spawnEnemy, spawnEnemyObj } from '../../world/entities.ts';
import { damageScaleAt, difficultyAt, stageInfo } from '../../core/stages.ts';
import { run } from '../player.ts';
import { screenFx } from '../../ui/hud.ts';
import { COLOR } from '../../data/colors.ts';
// ================= bosses =================
// the bosses' shared timings and heights
export const FIRST_SHOT_DELAY = 0.3; // a pattern waits this long before its first round (s)
export const RING_Y = 1.3; // height of ring and spiral bullets above the floor (m)
export const LAND_DY = 1.5; // a landing crushes a player whose feet are this close to the floor it lands on (m)
// a boss as createBoss makes it
const BOSS_START_OFFSET_Z = 6; // it appears this far from the arena centre along z (m)
const BOSS_BODY_R = 1.8; // collision radius of the body (m)
const BOSS_DEF_R = 1.8; // r of the boss's `def` (the enemy-def shape the generic enemy code expects) (m)
const BOSS_GLOW = 0.3; // emissive intensity of the body at rest (baseEI)
const BOSS_FIRST_TIMER = 2.2; // starting value of the pattern timer (s); bosses that need another set it in their spawn
const BOSS_BASE_DMG = 10; // attack damage before damageScaleAt
// boss health multiplier: 1.33 x hpMul at the D1 boss (progress 4), then x growth per depth (about 4.0 at D3),
// sliding down to x lateGrowth per depth deeper in (hpGrowth in src/data/progress.ts)
export function bossDifficulty() {
  return 1.33 * BOSS_TUNE.hpMul * hpGrowth((progressOf(run.stage) - 4) / 5, BOSS_TUNE.growth, BOSS_TUNE.lateGrowth);
}
// A boss's health multiplier by the place it is fought in and the mode (MODE_TUNE's bossHp): a sector's boss, a boss
// area room's, or TITAN's. The boss area's rooms are one boss after another, so only their health is cut (the attacks and
// the speed stay); TITAN is the one boss after the eight rooms and keeps its health. Only the health changes: the bits a
// boss drops go by bossDifficulty as they are. A practice dive has no run.area: out of the boss area it keeps the
// sector's multiplier, and at the boss area's depth it keeps the whole health, as it did before.
export function bossHpMul(): number {
  const tune = modeTune();
  if (!stageInfo(run.stage).area) return tune.bossHp.sector;
  if (!bossAreaOn() || run.area?.at !== 'room') return 1;
  return run.area.boss === 'titan' ? tune.bossHp.titan : tune.bossHp.room;
}
// the body material of a boss: a near-black base colour that glows in the boss's own colour (at rest: BOSS_GLOW)
// (with the looks on: a machine's hull plate with a little of that colour in it, world/models/machine.ts)
export function bossMaterial(dark: number, emissive: number): THREE.MeshLambertMaterial {
  if (!plainLooks()) return bossHullMat(emissive);
  return new THREE.MeshLambertMaterial({ color: dark, emissive, emissiveIntensity: BOSS_GLOW });
}
// the edge lines drawn over a body mesh
export function wireOutline(geo: THREE.BufferGeometry, color: number): THREE.LineSegments {
  return new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color }));
}
// What a boss looks like: its body and the material that glows in its colour (and flashes when hit). Each boss makes
// it in its <name>Visual() from nothing of the game's state (no run, level or scene), so that it can also be shown on
// its own; spawning it is what puts it in the arena. A look's material may carry userData.glow (a lower glow at rest)
// and userData.pool (the colour of the pool of light it stands in: world/models/machine.ts bossHullMat)
export interface BossVisual {
  mesh: THREE.Group;
  mat: THREE.MeshLambertMaterial;
}
// how a boss is put in the arena (createBoss)
export interface BossSpawn<S extends object> {
  kind: BossKind;
  look: BossVisual;
  behave: (e: Boss & S, dt: number) => void; // its own behaviour, called by updateEnemy once it has appeared
  state: S; // the fields only this boss has (its type S is in src/actors/bosses/<name>.ts)
  hint: [key: string, ms: number]; // its hint on how to fight it (bossHint)
  centred?: boolean; // it starts in the arena's middle (bossPauseTick moves the body there as it comes in)
  timer?: number; // its first pattern comes after this (s; BOSS_FIRST_TIMER when not given)
  pool?: false; // no pool of light under it, even with a look (HOIST: the floor under the magnet carries its shadow)
  extra?: THREE.Object3D[]; // meshes of its own already in the scene, removed with it (as its pool is)
  onDown?: (e: Boss & S) => void; // when it goes down, after its meshes are removed
}
// hp / y (height of the body) / hitR (hit radius) come from BOSS_META; hp is scaled by bossDifficulty and by the place
// and mode (bossHpMul)
export function createBoss<S extends object>(o: BossSpawn<S>): Boss & S {
  const { kind, behave, state } = o,
    { mesh, mat } = o.look;
  if (o.pool === false) delete mat.userData.pool;
  const meta = BOSS_META[kind],
    name = meta.title ?? kind,
    hp = meta.hp * bossDifficulty() * bossHpMul(),
    y = meta.y,
    hitR = meta.hitR;
  dynGroup.add(mesh);
  const [cx, cz] = arenaCenter();
  // entrance: grows in over introTime, invulnerable and not attacking (spawnT counts down in bossPauseTick); the name goes up big
  const e: Boss & S = {
    boss: true,
    kind,
    name,
    mesh,
    mat,
    baseEI: mat.userData.glow ?? BOSS_GLOW, // (a look's body glows less: world/models/bosses/shared.ts)
    x: cx,
    z: cz - BOSS_START_OFFSET_Z,
    y,
    hp,
    maxHp: hp,
    hitR,
    r: BOSS_BODY_R,
    t: 0,
    timer: BOSS_FIRST_TIMER,
    pat: -1,
    patIdx: 0,
    pt: 0,
    shots: 0,
    acc: 0,
    dmg: BOSS_BASE_DMG * damageScaleAt(run.stage),
    cx,
    cz,
    behave,
    flash: 0,
    room: -1,
    active: true,
    def: { r: BOSS_DEF_R },
    spawnT: BOSS_TUNE.introTime,
    spawnMax: BOSS_TUNE.introTime,
    intro: true,
    phase: 0,
    ...state,
  };
  mesh.position.set(e.x, y, e.z);
  // a look's boss stands in a pool of its colour on the ground (kept under it by updateEnemy; it goes with the boss)
  if (mat.userData.pool !== undefined) {
    const pool = groundPool(mat.userData.pool, BOSS_POOL_SIDE);
    dynGroup.add(pool);
    e.pool = pool;
    e.extra = [pool];
    poseBossPool(e);
  }
  spawnEnemyObj(e);
  setBoss(e);
  el('#bossName').textContent = name;
  el('#bossBar').hidden = false;
  el('#bossFill').classList.remove('revived');
  const [en, jp] = name.split(' — ');
  banner(en, jp || 'BOSS');
  sfx('beam');
  if (o.centred) {
    e.x = cx;
    e.z = cz;
  }
  if (o.timer !== undefined) e.timer = o.timer;
  if (o.extra) e.extra = [...(e.extra ?? []), ...o.extra];
  const down = o.onDown;
  if (down) e.onDown = () => down(e);
  bossHint(...o.hint);
  return e;
}
// while a boss is appearing or switching phase it can't be hurt and doesn't act. It appears where it will start to
// move: its own spawn may put it somewhere else than createBoss did at first (the arena's middle, a warp spot, its flight path),
// and its body would jump there on the first frame it acts
export function bossPauseTick(e: Boss, dt: number) {
  e.spawnT -= dt;
  const k = clamp(1 - e.spawnT / e.spawnMax, 0, 1);
  if (e.intro) {
    e.mesh.scale.setScalar(0.25 + 0.75 * k);
    e.mesh.position.x = e.x;
    e.mesh.position.z = e.z;
  } else e.mesh.scale.setScalar(1 + Math.sin(k * Math.PI * 6) * 0.08);
  e.flash = Math.sin(e.t * 30 + k * 20) > 0 ? 0.05 : 0;
  if (e.spawnT <= 0) {
    e.mesh.scale.setScalar(1);
    e.intro = false;
  }
}
// keeps a boss's pool of light on the ground under its body (the body floats, bobs and jumps)
const BOSS_POOL_Y = 0.08; // above the ground, and above the enemies' pools and the bullets'
export function poseBossPool(e: Boss) {
  const at = e.mesh.position;
  e.pool?.position.set(at.x, floorY(at.x, at.z) + BOSS_POOL_Y, at.z);
}
// how many of BOSS_TUNE.phases the boss's health has passed: 0 = the first phase, 1 = the second, ...
export function phaseOf(e: Boss): number {
  return BOSS_TUNE.phases.filter(t => e.hp < e.maxHp * t).length;
}
// below the first boundary: the boss uses its enraged numbers (*Enr in BOSS_META tune)
export function isEnraged(e: Boss): boolean {
  return phaseOf(e) > 0;
}
// the next phase begins when its health passes a boundary, once the attack it is in the air in is over
export function checkPhase(e: Boss) {
  if (!e.aloft && e.hp > 0 && phaseOf(e) > e.phase) bossPhase(e);
}
// start the next attack pattern: e.pat cycles 0..BOSS_TUNE.patternCount-1; the caller sets e.timer (its length) after this
export function nextPattern(e: Boss) {
  e.pat = e.patIdx++ % BOSS_TUNE.patternCount;
  e.pt = 0;
  e.shots = 0;
  e.acc = 0;
}
// a drone / crawler / turret the boss calls in; it's awake from the start and belongs to no room
export function spawnMinion(type: string, x: number, z: number): RegularEnemy {
  const m = spawnEnemy(type, x, z, -1, difficultyAt(run.stage));
  m.active = true;
  return m;
}
// how many minions are alive (the boss itself doesn't count). In a building only the enemies in the boss room count:
// the ones left in the other rooms of the floor are not the boss's, and must not fill its cap
export function minionCount(): number {
  return enemies.filter(o => !o.boss && !o.dead && inArena(o)).length;
}
// the room the boss fights in: the boss room of a building floor, the one room of a boss arena
export const arenaRoom = () => level.rooms[level.hall ? level.hall.room : 0]!;
// drop below half health: short invulnerable burst, then the boss's enraged patterns take over
export function bossPhase(e: Boss) {
  e.phase++;
  e.spawnT = BOSS_TUNE.phaseTime;
  e.spawnMax = BOSS_TUNE.phaseTime;
  e.intro = false;
  const p = e.mesh.position;
  burst(p.x, p.y, p.z, COLOR.mag, 40, 12, 1.0);
  fireball(p.x, p.y, p.z, 4, COLOR.mag);
  screenFx.shake = Math.max(screenFx.shake, 0.4);
  sfx('bigboom');
  clearPool(eBullets);
  toast(t('boss.phase2'), 2000);
}
// the boss being spawned is met for the first time, or in boss practice (there to learn it): its hint is shown
let hintDue = false;
export function setHintDue(on: boolean) {
  hintDue = on;
}
// a boss's hint on how to fight it (a toast): only when the boss is met for the first time, and in boss practice
export function bossHint(key: string, ms: number) {
  if (hintDue) toast(t(key), ms);
}
// is the enemy in the boss's arena: anywhere in a boss arena, inside the boss room on a building floor (the enemies
// in the floor's other rooms have nothing to do with the fight)
export function inArena(o: Enemy): boolean {
  return !level.hall || level.roomOf[tileIndex(o.x, o.z)] === level.hall.room;
}
