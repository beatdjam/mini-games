// The heavy command mech's own step (SB-1850). game.ts keeps the same EnemyState as for the other kinds, but a warden
// does not use stepEnemy: this file walks it out, turns it, fires its burst through a telegraph, charges when a special is
// due, drops its shoulder mortars in the second stage, and turns a charge stopped by a wall into the two seconds it is
// exposed. Its third stage takes the front plate off, makes it faster and chains its charges (SB-2340). A mech that
// stays behind it and near heats its radiator, and a telegraphed vent blast answers (SB-2360). Its health,
// height, hit radius and one burst shot's damage stay in ENEMIES.warden; everything else is WARDEN_TUNE. Nothing here
// reads three or the DOM, and the random draws come in as an argument.
import type { Rng } from '@engine/core/index.ts';
import { ENEMIES, ENEMY_CHEST } from '../data/enemies.ts';
import { MECH_TUNE } from '../data/tune.ts';
import { WARDEN_TUNE } from '../data/warden.ts';
import { pushOutCircle } from './collide.ts';
import type { EnemyShot, EnemyWorld } from './enemies.ts';
import { spreadDir } from './fcs.ts';
import { fireRayHit } from './fire.ts';
import type { ShellState } from './hazards.ts';
import { navTarget } from './nav.ts';

export type WardenPhase = 'walkout' | 'burst' | 'charge' | 'stagger' | 'mortar' | 'vent' | 'dying';

// The stage the warden has reached, from the share of its health left: 1 from the start, 2 under stage2At and 3 under
// stage3At. It only goes up (SB-2340).
export type WardenStage = 1 | 2 | 3;

// The warden's own state, kept on EnemyState.warden. `dying` is the seconds left before the blast and -1 once it has
// blown, so the one `down` is reported exactly once.
export interface WardenState {
  phase: WardenPhase;
  stage: WardenStage; // the stage it has reached; never goes down
  timer: number; // s left in the phase, or before the next shot of the burst
  burstLeft: number; // the burst's shots left, the mortar's shells left, or the vent's one blast left
  chargeLeft: number; // m of the charge still to run
  chainLeft: number; // the charges after this one in the third stage
  exposed: number; // s the back plate is open after a stopped charge
  mortarT: number; // s to the next special (a charge, or a mortar in the second stage)
  ventT: number; // s the mech has stayed behind it and within the vent's reach
  rammed: boolean; // whether this charge has already struck the mech (a charge strikes it once)
  called: boolean; // whether the two assaults have been called
  dying: number; // s left before the blast; -1 once it has blown
  // The ally that last hit it, for the way it turns (SB-2318): the seconds left that the shot holds its attention, and
  // where the shot came from on the ground. The attacks still aim at the mech.
  allyT: number;
  allyX: number;
  allyZ: number;
}

// The body a warden step needs, which EnemyState is.
export interface WardenBody {
  x: number;
  z: number;
  yaw: number;
  hp: number;
}

export interface WardenStepResult {
  shots: EnemyShot[];
  shells: ShellState[];
  addWave: boolean;
  down: boolean;
  stageUp: 2 | 3 | null; // the stage on the frame it went up, else null
  ram: { dx: number; dz: number } | null; // the charge's ground direction on the frame it strikes the mech, once per charge
  vent: { hit: boolean; dx: number; dz: number } | null; // the vent blast's frame: whether it strikes the mech, and the way from the warden to the mech
}

// The dot of a shot's ground direction with the warden's front, either side of which the plate is the front or the back.
const FRONT_DOT = -0.5;
const BACK_DOT = 0.5;

export function newWarden(): WardenState {
  return {
    phase: 'walkout',
    stage: 1,
    timer: WARDEN_TUNE.walkOutSec,
    burstLeft: 0,
    chargeLeft: 0,
    chainLeft: 0,
    exposed: 0,
    mortarT: 0,
    ventT: 0,
    rammed: false,
    called: false,
    dying: 0,
    allyT: 0,
    allyX: 0,
    allyZ: 0,
  };
}

// Puts a warden that comes back from a checkpoint or a resume at the head of its phase (SB-1850). The shots and shells in
// flight are dropped on the way back, so a burst, a charge, a stagger or a volley under way would be left half done: it
// waits out a rest instead and chooses again. The walk-out, the fall and the once-only call are left as they were.
export function restartWarden(state: WardenState): void {
  state.ventT = 0;
  if (state.phase === 'walkout' || state.phase === 'dying') return;
  state.phase = 'burst';
  state.burstLeft = 0;
  state.timer = WARDEN_TUNE.burstRest;
  state.chargeLeft = 0;
  state.chainLeft = 0;
  state.exposed = 0;
  state.mortarT = WARDEN_TUNE.mortarEvery;
  state.rammed = false;
  // the shot in flight that held its attention is gone too (SB-2318)
  state.allyT = 0;
}

// A shot from where the warden stands, at the mech's chest, with the kind's spread.
function shotAt(enemy: WardenBody, mech: { x: number; y: number; z: number }, rng: Rng): EnemyShot {
  const y = ENEMIES.warden.height * ENEMY_CHEST;
  const aimed = spreadDir(
    { dx: mech.x - enemy.x, dy: mech.y + MECH_TUNE.chestHeight - y, dz: mech.z - enemy.z },
    ENEMIES.warden.spread,
    rng,
  );
  return { x: enemy.x, y, z: enemy.z, dx: aimed.dx, dy: aimed.dy, dz: aimed.dz };
}

// Whether the warden's chest has a clear line to the mech's chest, as stepEnemy checks it for the other kinds.
function lineClear(enemy: WardenBody, mech: { x: number; y: number; z: number }, world: EnemyWorld): boolean {
  const def = ENEMIES.warden;
  const dist = Math.hypot(mech.x - enemy.x, mech.z - enemy.z);
  if (dist > def.fireRange) return false;
  const y = def.height * ENEMY_CHEST;
  const dy = mech.y + MECH_TUNE.chestHeight - y;
  return (
    fireRayHit(enemy.x, y, enemy.z, mech.x - enemy.x, dy, mech.z - enemy.z, Math.hypot(dist, dy), world.propBoxes) ===
    null
  );
}

// Pushes the warden out of the walls and keeps it inside the map.
function settle(enemy: WardenBody, world: EnemyWorld): void {
  const radius = ENEMIES.warden.radius;
  const moved = pushOutCircle(enemy.x, enemy.z, radius, world.rects);
  const { minX, maxX, minZ, maxZ } = world.bounds;
  enemy.x = Math.min(Math.max(moved.x, minX + radius), maxX - radius);
  enemy.z = Math.min(Math.max(moved.z, minZ + radius), maxZ - radius);
}

// Turns the warden toward the mech at its slow rate, faster in the third stage.
function turnToward(enemy: WardenBody, mech: { x: number; z: number }, dt: number, turnMul = 1): void {
  const want = Math.atan2(enemy.x - mech.x, enemy.z - mech.z);
  const diff = Math.atan2(Math.sin(want - enemy.yaw), Math.cos(want - enemy.yaw));
  const most = WARDEN_TUNE.turnRate * turnMul * dt;
  enemy.yaw += Math.max(-most, Math.min(most, diff));
}

// The point the warden turns to face (SB-2318): the ally that hit it within allyAggroSec when that ally stands nearer
// than the mech, else the mech. Only its facing changes; every attack still aims at the mech, so an ally can draw its
// front away and open its back to the player. The charge's crouch is left out: it runs the way it faces.
function facing(state: WardenState, enemy: WardenBody, mech: { x: number; z: number }): { x: number; z: number } {
  if (state.allyT <= 0) return mech;
  const ally = Math.hypot(state.allyX - enemy.x, state.allyZ - enemy.z);
  return ally < Math.hypot(mech.x - enemy.x, mech.z - enemy.z) ? { x: state.allyX, z: state.allyZ } : mech;
}

// Whether the mech is behind the warden and within the radiator vent's reach. Behind is the same side wardenDamageMul
// calls the back: the way to the mech against the warden's front is at most -BACK_DOT.
function behindNear(enemy: WardenBody, mech: { x: number; z: number }): boolean {
  const dx = mech.x - enemy.x;
  const dz = mech.z - enemy.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-9 || dist > WARDEN_TUNE.vent.range) return false;
  return (dx * -Math.sin(enemy.yaw) + dz * -Math.cos(enemy.yaw)) / dist <= -BACK_DOT;
}

// Whether the mech stands in the fan the vent blast covers: behind the warden and within range, inside halfAngle of
// the back direction (sin yaw, cos yaw).
function inVentFan(enemy: WardenBody, mech: { x: number; z: number }): boolean {
  const dx = mech.x - enemy.x;
  const dz = mech.z - enemy.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-9 || dist > WARDEN_TUNE.vent.range) return false;
  const backDot = (dx * Math.sin(enemy.yaw) + dz * Math.cos(enemy.yaw)) / dist;
  return backDot >= Math.cos((WARDEN_TUNE.vent.halfAngle * Math.PI) / 180);
}

// Starts the radiator vent's telegraph. Its one blast is left in burstLeft so the step can tell the telegraph from
// the rest that follows it.
function startVent(state: WardenState): void {
  state.phase = 'vent';
  state.burstLeft = 1;
  state.timer = WARDEN_TUNE.vent.telegraph;
  state.ventT = 0;
}

function approach(enemy: WardenBody, mech: { x: number; z: number }, step: number, world: EnemyWorld): void {
  const def = ENEMIES.warden;
  const dist = Math.hypot(mech.x - enemy.x, mech.z - enemy.z);
  if (dist <= def.stopDist) return;
  const via = world.nav ? navTarget(world.nav, enemy.x, enemy.z, mech.x, mech.z) : null;
  const to = via ?? mech;
  const len = Math.hypot(to.x - enemy.x, to.z - enemy.z);
  if (len < 1e-9) return;
  const go = Math.min(step, len, dist - def.stopDist);
  enemy.x += ((to.x - enemy.x) / len) * go;
  enemy.z += ((to.z - enemy.z) / len) * go;
  settle(enemy, world);
}

// Starts the next burst after the telegraph.
function startBurst(state: WardenState): void {
  state.phase = 'burst';
  state.burstLeft = WARDEN_TUNE.burst.shots;
  state.timer = WARDEN_TUNE.burstTelegraph;
}

// Starts the special that is due: a charge in the first and third stages, a shoulder mortar in the second.
function startSpecial(state: WardenState, stage: WardenStage): void {
  state.mortarT = WARDEN_TUNE.mortarEvery;
  if (stage === 2) {
    state.phase = 'mortar';
    state.timer = WARDEN_TUNE.burstTelegraph;
    state.burstLeft = WARDEN_TUNE.mortar.count;
    return;
  }
  state.phase = 'charge';
  state.timer = WARDEN_TUNE.charge.telegraph;
  state.chargeLeft = WARDEN_TUNE.charge.distance;
  state.chainLeft = stage === 3 ? Math.max(0, WARDEN_TUNE.stage3.chargeChain - 1) : 0;
  state.rammed = false;
}

// A shell of the mortar volley, around the mech but within the spread.
function mortarShell(mech: { x: number; z: number }, rng: Rng): ShellState {
  const angle = rng.rand(0, Math.PI * 2);
  const away = rng.rand(0, WARDEN_TUNE.mortar.spread);
  return {
    x: mech.x + Math.sin(angle) * away,
    z: mech.z + Math.cos(angle) * away,
    radius: WARDEN_TUNE.mortar.radius,
    warn: WARDEN_TUNE.mortar.warn,
    left: WARDEN_TUNE.mortar.warn,
    damage: WARDEN_TUNE.mortar.damage,
  };
}

// One frame of the warden. The shots it fires and the shells it calls in are returned for game.ts to put out; `addWave`
// asks for the two assaults once, `down` comes on the frame the three seconds of smoke end, once, `stageUp` comes on the
// frame its stage goes up, and `ram` is the charge's direction on the one frame it strikes the mech.
export function stepWarden(
  state: WardenState,
  enemy: WardenBody,
  mech: { x: number; y: number; z: number },
  world: EnemyWorld,
  dt: number,
  rng: Rng,
): WardenStepResult {
  const shots: EnemyShot[] = [];
  const shells: ShellState[] = [];
  const result: WardenStepResult = { shots, shells, addWave: false, down: false, stageUp: null, ram: null, vent: null };
  // already blown: nothing more happens
  if (state.dying < 0) return result;
  if (enemy.hp <= 0) {
    if (state.dying === 0) state.dying = WARDEN_TUNE.dieSec;
    state.phase = 'dying';
    state.dying -= dt;
    if (state.dying > 0) return result;
    state.dying = -1;
    result.down = true;
    return result;
  }

  const def = ENEMIES.warden;
  const share = enemy.hp / def.hp;
  const stage: WardenStage = share <= WARDEN_TUNE.stage3At ? 3 : share <= WARDEN_TUNE.stage2At ? 2 : 1;
  if (stage !== 1 && stage > state.stage) {
    state.stage = stage;
    result.stageUp = stage;
    // the two assaults come with the second stage, once (SB-2340)
    if (stage >= 2 && !state.called) {
      state.called = true;
      result.addWave = true;
    }
  }
  if (state.mortarT > 0) state.mortarT = Math.max(0, state.mortarT - dt);
  if (state.exposed > 0) state.exposed = Math.max(0, state.exposed - dt);
  if (state.allyT > 0) state.allyT = Math.max(0, state.allyT - dt);
  // It heats its radiator while the mech stays behind it and near, but not while the plate is already open (SB-2360).
  const heating = state.exposed <= 0 && state.phase !== 'vent' && behindNear(enemy, mech);
  state.ventT = heating ? state.ventT + dt : 0;
  const face = facing(state, enemy, mech);
  const speedMul = state.stage === 3 ? WARDEN_TUNE.stage3.speedMul : 1;
  const turnMul = state.stage === 3 ? WARDEN_TUNE.stage3.turnMul : 1;

  switch (state.phase) {
    case 'walkout': {
      turnToward(enemy, face, dt, turnMul);
      approach(enemy, mech, def.speed * speedMul * dt, world);
      state.timer -= dt;
      if (state.timer <= 0) startBurst(state);
      break;
    }
    case 'burst': {
      turnToward(enemy, face, dt, turnMul);
      if (state.burstLeft > 0) {
        state.timer -= dt;
        if (state.timer > 0) break;
        if (lineClear(enemy, mech, world)) shots.push(shotAt(enemy, mech, rng));
        state.burstLeft -= 1;
        state.timer = state.burstLeft > 0 ? WARDEN_TUNE.burst.interval : WARDEN_TUNE.burstRest;
        break;
      }
      approach(enemy, mech, def.speed * speedMul * dt, world);
      state.timer -= dt;
      if (state.timer > 0) break;
      if (state.ventT >= WARDEN_TUNE.vent.after) startVent(state);
      else if (state.mortarT > 0) startBurst(state);
      else startSpecial(state, state.stage);
      break;
    }
    case 'charge': {
      // the crouch: it turns to the mech (the charge still aims at it), then runs the way it faces
      if (state.timer > 0) {
        turnToward(enemy, mech, dt, turnMul);
        state.timer -= dt;
        break;
      }
      const go = Math.min(WARDEN_TUNE.charge.speed * dt, state.chargeLeft);
      const beforeX = enemy.x;
      const beforeZ = enemy.z;
      enemy.x += -Math.sin(enemy.yaw) * go;
      enemy.z += -Math.cos(enemy.yaw) * go;
      settle(enemy, world);
      state.chargeLeft = Math.max(0, state.chargeLeft - go);
      const moved = Math.hypot(enemy.x - beforeX, enemy.z - beforeZ);
      // the run strikes the mech once if their circles meet; game.ts takes the armour and pushes the mech aside
      if (!state.rammed && Math.hypot(mech.x - enemy.x, mech.z - enemy.z) <= def.radius + MECH_TUNE.radius) {
        state.rammed = true;
        result.ram = { dx: -Math.sin(enemy.yaw), dz: -Math.cos(enemy.yaw) };
      }
      if (go > 0 && moved < go * 0.5) {
        // a wall or a cover stopped the run: the radiator plate is open and the chain ends
        state.phase = 'stagger';
        state.timer = WARDEN_TUNE.charge.stagger;
        state.exposed = WARDEN_TUNE.charge.stagger;
        state.chargeLeft = 0;
        state.chainLeft = 0;
        break;
      }
      if (state.chargeLeft <= 0) {
        // the third stage runs its next charge straight after this one, crouch and all
        if (state.chainLeft > 0) {
          state.chainLeft -= 1;
          state.timer = WARDEN_TUNE.charge.telegraph;
          state.chargeLeft = WARDEN_TUNE.charge.distance;
          state.rammed = false;
        } else {
          state.phase = 'burst';
          state.burstLeft = 0;
          state.timer = WARDEN_TUNE.burstRest;
        }
      }
      break;
    }
    case 'stagger': {
      state.timer -= dt;
      if (state.timer > 0) break;
      state.exposed = 0;
      state.phase = 'burst';
      state.burstLeft = 0;
      state.timer = WARDEN_TUNE.burstRest;
      break;
    }
    case 'mortar': {
      turnToward(enemy, face, dt, turnMul);
      state.timer -= dt;
      if (state.timer > 0) break;
      while (state.burstLeft > 0) {
        shells.push(mortarShell(mech, rng));
        state.burstLeft -= 1;
      }
      state.phase = 'burst';
      state.burstLeft = 0;
      state.timer = WARDEN_TUNE.burstRest;
      break;
    }
    case 'vent': {
      state.timer -= dt;
      if (state.burstLeft > 0) {
        // the telegraph: the plate glows, then one blast covers the fan behind it
        if (state.timer > 0) break;
        state.burstLeft = 0;
        state.timer = WARDEN_TUNE.vent.rest;
        // the blast always goes off, so a mech that got out of the fan sees what it dodged; only one inside is struck
        const dx = mech.x - enemy.x;
        const dz = mech.z - enemy.z;
        const dist = Math.hypot(dx, dz) || 1;
        result.vent = { hit: inVentFan(enemy, mech), dx: dx / dist, dz: dz / dist };
        break;
      }
      // the rest: then back to the three-shot burst
      if (state.timer > 0) break;
      startBurst(state);
      break;
    }
    case 'dying':
      break;
  }
  return result;
}

// How much of a shot the warden's armour takes. While it is exposed the back plate is open and every shot takes double.
// Otherwise the shot's ground direction against the warden's front decides: from the front a quarter (less once the plate
// is off in the third stage), and the flank and the back both the whole. The back only pays double while it is exposed
// (SB-2360).
export function wardenDamageMul(yaw: number, dx: number, dz: number, exposed: boolean, stage: WardenStage): number {
  if (exposed) return WARDEN_TUNE.backMul;
  const length = Math.hypot(dx, dz);
  if (length < 1e-9) return WARDEN_TUNE.sideMul;
  const dot = (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / length;
  if (dot <= FRONT_DOT) return stage === 3 ? WARDEN_TUNE.stage3.frontMul : WARDEN_TUNE.frontMul;
  return WARDEN_TUNE.sideMul;
}
