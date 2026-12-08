// The aim assist (FCS) of the three kinds (SB-060): the aim line of the camera, the mech's chest and the targets go
// in; the direction a shot flies, the lock and the targets in the soft-lock cone come out. No three and no DOM, so a node
// test can run it. Angles in the tables are degrees; everything here turns them into radians as it needs.
// A candidate to move into the engine (D-23): it reads no game table, so every value comes in as an argument.
import type { Rng } from '@engine/core/index.ts';
import type { FcsKind, FcsTune } from '../data/tuneTypes.ts';
import { fireRayHit, type Aabb } from '@engine/world/index.ts';

export interface Ray3 {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface Dir3 {
  dx: number;
  dy: number;
  dz: number;
}

export interface FcsTarget {
  id: number;
  box: Aabb;
  cx: number; // the box's centre (m)
  cy: number;
  cz: number;
  alive: boolean;
  lockable?: boolean; // false for one the aim line stops at but the circle never picks (a pillbox only a charge breaks); left out means true
}

export interface FcsState {
  lockId: number | null; // the target hard has caught, or null
  lockProgress: number; // the seconds the current candidate has stayed in the circle (s)
  lockCandidate: number | null; // the target the lock is counting on, or null
  muzzle: { dx: number; dy: number; dz: number }; // the muzzle's current direction (hard follows it, soft pulls it)
}

export interface FcsStep {
  shotDir: Dir3; // the direction a shot from the muzzle flies
  shotDist: number; // how far the shot is aimed from the muzzle (m)
  lockId: number | null;
  candidateId: number | null;
  inCone: number[]; // the indices of the targets in the soft-lock cone
  lockProgress: number; // the seconds toward lockTime (for the reticle's arc)
}

const DEG = Math.PI / 180;
const EPS = 1e-9;

export function newFcs(): FcsState {
  return {
    lockId: null,
    lockProgress: 0,
    lockCandidate: null,
    muzzle: { dx: 0, dy: 0, dz: -1 },
  };
}

function normalize(dx: number, dy: number, dz: number): Dir3 {
  const length = Math.hypot(dx, dy, dz);
  if (length < EPS) return { dx: 0, dy: 0, dz: -1 };
  return { dx: dx / length, dy: dy / length, dz: dz / length };
}

function angleDeg(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const la = Math.hypot(ax, ay, az);
  const lb = Math.hypot(bx, by, bz);
  if (la < EPS || lb < EPS) return 0;
  const c = Math.max(-1, Math.min(1, (ax * bx + ay * by + az * bz) / (la * lb)));
  return Math.acos(c) / DEG;
}

const distance = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): number =>
  Math.hypot(ax - bx, ay - by, az - bz);

// Turns `from` toward `to` by at most `maxDeg` degrees. A proper rotation about the axis both directions share, so
// the angle actually turned is the limit itself, not more.
function turnToward(from: Dir3, to: Dir3, maxDeg: number): Dir3 {
  const a = normalize(from.dx, from.dy, from.dz);
  const b = normalize(to.dx, to.dy, to.dz);
  const angle = angleDeg(a.dx, a.dy, a.dz, b.dx, b.dy, b.dz);
  if (angle <= maxDeg || angle < 1e-6) return b;
  const kx = a.dy * b.dz - a.dz * b.dy;
  const ky = a.dz * b.dx - a.dx * b.dz;
  const kz = a.dx * b.dy - a.dy * b.dx;
  const k = normalize(kx, ky, kz);
  const phi = maxDeg * DEG;
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  // Rodrigues about k, with k perpendicular to a: a' = a cos + (k x a) sin
  return normalize(
    a.dx * c + (k.dy * a.dz - k.dz * a.dy) * s,
    a.dy * c + (k.dz * a.dx - k.dx * a.dz) * s,
    a.dz * c + (k.dx * a.dy - k.dy * a.dx) * s,
  );
}

// The distance along the ray at which it enters the box, or null (m). The ray's direction is normalized here.
// What stops the aim line besides the targets: boxes (props, enemies) and the flat ground at height `groundY` (m).
// The game fills it in, since this file reads no game table.
export interface FcsWorld {
  boxes: readonly Aabb[];
  groundY: number;
}

// The shot direction manual aiming gives: from the muzzle toward the point where the aim line first meets a target,
// a box of `world` or the ground within `range` m, or else the point where it passes `range` m out. Aiming at that point
// (not at a point 200 m out) makes a shot from the muzzle, which sits off the camera's line, land on the reticle at any
// distance. `world` is optional: the dev view has none, and aims at the targets alone. The distance to that point comes
// back too, so a near shot can be given a smaller spread.
function manualDir(
  aim: Ray3,
  muzzle: { x: number; y: number; z: number },
  range: number,
  targets: readonly FcsTarget[],
  world: FcsWorld | null,
): { dir: Dir3; dist: number } {
  const boxes = [...targets.filter(t => t.alive).map(t => t.box), ...(world ? world.boxes : [])];
  const dir = normalize(aim.dx, aim.dy, aim.dz);
  // A hit between the camera and the muzzle would put the aim point behind the mech, sending the shot backwards or
  // sideways. Only what lies beyond the muzzle counts, so the line starts where the muzzle falls on it.
  const start = Math.max(0, (muzzle.x - aim.ox) * dir.dx + (muzzle.y - aim.oy) * dir.dy + (muzzle.z - aim.oz) * dir.dz);
  const rest = range - start;
  let reach = range;
  const hit =
    rest > 0
      ? fireRayHit(
          aim.ox + dir.dx * start,
          aim.oy + dir.dy * start,
          aim.oz + dir.dz * start,
          dir.dx,
          dir.dy,
          dir.dz,
          rest,
          boxes,
        )
      : null;
  if (hit) reach = start + hit.dist;
  if (world && dir.dy < -EPS && aim.oy > world.groundY) {
    const ground = (world.groundY - aim.oy) / dir.dy;
    if (ground >= start) reach = Math.min(reach, ground);
  }
  const point = {
    x: aim.ox + dir.dx * reach,
    y: aim.oy + dir.dy * reach,
    z: aim.oz + dir.dz * reach,
  };
  return {
    dir: normalize(point.x - muzzle.x, point.y - muzzle.y, point.z - muzzle.z),
    dist: distance(point.x, point.y, point.z, muzzle.x, muzzle.y, muzzle.z),
  };
}

// The direction and distance from the muzzle to a point inside the target's box: the box's nearest point to the muzzle,
// moved a quarter of the way to the centre. Aiming there enters the box squarely from the muzzle rather than at its
// centre, which a wall or the box's own skin could put out of reach.
function insideAim(chest: { x: number; y: number; z: number }, target: FcsTarget): { dir: Dir3; dist: number } {
  const near = {
    x: Math.min(Math.max(chest.x, target.box.minX), target.box.maxX),
    y: Math.min(Math.max(chest.y, target.box.minY), target.box.maxY),
    z: Math.min(Math.max(chest.z, target.box.minZ), target.box.maxZ),
  };
  const point = {
    x: near.x + (target.cx - near.x) * 0.25,
    y: near.y + (target.cy - near.y) * 0.25,
    z: near.z + (target.cz - near.z) * 0.25,
  };
  return {
    dir: normalize(point.x - chest.x, point.y - chest.y, point.z - chest.z),
    dist: distance(point.x, point.y, point.z, chest.x, chest.y, chest.z),
  };
}

// The spread a shot at `dist` m gets: `nearSpread` of it close in, growing to the full `spread` at `nearRange`.
export function spreadFor(dist: number, tune: FcsTune): number {
  if (!(tune.nearRange > 0)) return tune.spread;
  const t = Math.min(1, Math.max(0, dist / tune.nearRange));
  return tune.spread * (tune.nearSpread + (1 - tune.nearSpread) * t);
}

// The indices (and the nearest by angle) of the alive targets inside the soft-lock cone and within range.
function circleTargets(
  aim: Ray3,
  chest: { x: number; y: number; z: number },
  tune: FcsTune,
  targets: readonly FcsTarget[],
): { inCone: number[]; nearest: FcsTarget | null } {
  const inCone: number[] = [];
  let nearest: FcsTarget | null = null;
  let nearestAngle = Infinity;
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    if (!target.alive || target.lockable === false) continue;
    // A flat tune measures the circle on the level (x and z only), so a target up steps is judged by its ground bearing;
    // every other tune, and the near aim below, stays in 3D.
    const reach = tune.flat
      ? Math.hypot(target.cx - chest.x, target.cz - chest.z)
      : distance(target.cx, target.cy, target.cz, chest.x, chest.y, chest.z);
    if (reach > tune.range) continue;
    const angle = tune.flat
      ? angleDeg(aim.dx, 0, aim.dz, target.cx - aim.ox, 0, target.cz - aim.oz)
      : angleDeg(aim.dx, aim.dy, aim.dz, target.cx - aim.ox, target.cy - aim.oy, target.cz - aim.oz);
    if (angle > tune.cone) continue;
    inCone.push(i);
    if (angle < nearestAngle) {
      nearestAngle = angle;
      nearest = target;
    }
  }
  return { inCone, nearest };
}

// Advances the aim assist by `dt` (s) and gives back the shot's direction, the lock and the circle's targets.
// `chest` is where the shot starts (the game passes the muzzle). The point to aim at is worked out here, not by the
// game, so the soft pull and the hard lock start from the same manual direction.
export function stepFcs(
  state: FcsState,
  kind: FcsKind,
  tune: FcsTune,
  aim: Ray3,
  chest: { x: number; y: number; z: number },
  targets: readonly FcsTarget[],
  dt: number,
  world: FcsWorld | null = null,
): FcsStep {
  const { inCone, nearest } = circleTargets(aim, chest, tune, targets);
  const manual = manualDir(aim, chest, tune.range, targets, world);
  const targetDir = (target: FcsTarget): Dir3 =>
    normalize(target.cx - chest.x, target.cy - chest.y, target.cz - chest.z);

  if (kind === 'manual') {
    state.muzzle = manual.dir;
    return { shotDir: manual.dir, shotDist: manual.dist, lockId: null, candidateId: null, inCone, lockProgress: 0 };
  }

  if (kind === 'soft') {
    if (nearest === null) {
      state.lockCandidate = null;
      state.muzzle = manual.dir;
      return {
        shotDir: manual.dir,
        shotDist: manual.dist,
        lockId: null,
        candidateId: null,
        inCone,
        lockProgress: 0,
      };
    }
    // A new target starts from the manual aim, so the pull always begins at what the player sees.
    if (state.lockCandidate !== nearest.id) {
      state.lockCandidate = nearest.id;
      state.muzzle = manual.dir;
    }
    // Close in, the slow pull would trail a target the player is turning past. Aim straight at a point inside the box
    // instead, so the shot lands where the reticle is even while the mech moves.
    const near = distance(nearest.cx, nearest.cy, nearest.cz, chest.x, chest.y, chest.z) <= tune.nearRange;
    if (near) {
      const aimed = insideAim(chest, nearest);
      state.muzzle = aimed.dir;
      return {
        shotDir: state.muzzle,
        shotDist: aimed.dist,
        lockId: null,
        candidateId: nearest.id,
        inCone,
        lockProgress: 0,
      };
    }
    state.muzzle = turnToward(state.muzzle, targetDir(nearest), tune.pull * dt);
    return {
      shotDir: state.muzzle,
      shotDist: distance(nearest.cx, nearest.cy, nearest.cz, chest.x, chest.y, chest.z),
      lockId: null,
      candidateId: nearest.id,
      inCone,
      lockProgress: 0,
    };
  }

  // hard
  if (state.lockId !== null) {
    const locked = targets.find(t => t.id === state.lockId) ?? null;
    const breakAngle = locked
      ? angleDeg(aim.dx, aim.dy, aim.dz, locked.cx - aim.ox, locked.cy - aim.oy, locked.cz - aim.oz)
      : Infinity;
    const inRange = locked ? distance(locked.cx, locked.cy, locked.cz, chest.x, chest.y, chest.z) <= tune.range : false;
    if (locked !== null && locked.alive && inRange && breakAngle <= tune.breakCone) {
      state.muzzle = turnToward(state.muzzle, targetDir(locked), tune.trackRate * dt);
      state.lockProgress = Math.min(tune.lockTime, state.lockProgress + dt);
      return {
        shotDir: state.muzzle,
        shotDist: distance(locked.cx, locked.cy, locked.cz, chest.x, chest.y, chest.z),
        lockId: state.lockId,
        candidateId: nearest ? nearest.id : null,
        inCone,
        lockProgress: state.lockProgress,
      };
    }
    // caught, but it got away
    state.lockId = null;
    state.lockProgress = 0;
    state.lockCandidate = null;
  }

  if (nearest === null) {
    state.lockCandidate = null;
    state.lockProgress = 0;
    state.muzzle = manual.dir;
    return {
      shotDir: manual.dir,
      shotDist: manual.dist,
      lockId: null,
      candidateId: null,
      inCone,
      lockProgress: 0,
    };
  }

  if (state.lockCandidate !== nearest.id) {
    state.lockCandidate = nearest.id;
    state.lockProgress = 0;
  }
  state.lockProgress += dt;
  state.muzzle = manual.dir;
  // lockTime 0 catches on the first frame in the circle (to compare a hard lock with no wait)
  if (state.lockProgress >= tune.lockTime) {
    state.lockId = nearest.id;
    state.lockProgress = tune.lockTime;
  }
  return {
    shotDir: manual.dir,
    shotDist: manual.dist,
    lockId: state.lockId,
    candidateId: nearest.id,
    inCone,
    lockProgress: state.lockProgress,
  };
}

// `dir` moved by a random angle within `spreadDeg` degrees of itself; the same rng gives the same drift.
export function spreadDir(dir: Dir3, spreadDeg: number, rng: Rng): Dir3 {
  const d = normalize(dir.dx, dir.dy, dir.dz);
  if (!(spreadDeg > 0)) return d;
  const up = Math.abs(d.dy) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  // u and v are two perpendicular unit directions around d
  const u = normalize(d.dy * up.z - d.dz * up.y, d.dz * up.x - d.dx * up.z, d.dx * up.y - d.dy * up.x);
  const v = normalize(d.dy * u.dz - d.dz * u.dy, d.dz * u.dx - d.dx * u.dz, d.dx * u.dy - d.dy * u.dx);
  const theta = spreadDeg * DEG * Math.sqrt(rng.next());
  const phi = Math.PI * 2 * rng.next();
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  const around = Math.cos(phi);
  const around2 = Math.sin(phi);
  return normalize(
    d.dx * cos + (u.dx * around + v.dx * around2) * sin,
    d.dy * cos + (u.dy * around + v.dy * around2) * sin,
    d.dz * cos + (u.dz * around + v.dz * around2) * sin,
  );
}
