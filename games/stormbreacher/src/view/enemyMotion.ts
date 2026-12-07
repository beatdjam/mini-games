// How the soldiers move (SB-2416): as they walk the body rises and falls and leans side to side, a shot tips them back and
// sinks them a little, and a kill drops them away from the mech into the low fallen shape. The state and the numbers it
// turns into are here, with no three, so a node test can check them; view/enemies.ts puts them on the instance matrices.
// It reads the enemy's place, its wait (to spot the frame it fired) and its fall's clock, and never changes the game.
import {
  DOWN_SCALE_Y,
  ENEMY_FALL,
  ENEMY_GAIT,
  ENEMY_RECOIL,
  type EnemyGait,
  type EnemyRecoil,
} from '../data/enemyLooks.ts';
import type { SoldierKind } from '../data/enemies.ts';

const GAIT_FADE = 8; // how fast the walk's sway fades in and out (1/s); 仮
const GAIT_SPEED = 0.05; // a soldier moving slower than this is standing (m/s); 仮
const WAIT_STEP = 1e-6; // how far the wait must jump to be a shot rather than a countdown

export interface EnemyMotion {
  kind: SoldierKind;
  x: number; // the feet last frame (m)
  z: number;
  at: number; // the frame's time (s)
  phase: number; // where the gait is in its cycle (0 to 1, wraps)
  walk: number; // how much it is walking (0 to 1)
  recoil: number; // how far the shot still kicks it (1 just after a shot, then falls to 0)
  wait: number; // its wait last frame, to spot the shot the logic fired
}

// `phase` starts each soldier at a different point of the cycle, so a squad does not bob as one.
export function newEnemyMotion(kind: SoldierKind, x: number, z: number, at: number, phase: number): EnemyMotion {
  return { kind, x, z, at, phase, walk: 0, recoil: 0, wait: Number.NaN };
}

// Where in the gait's cycle an enemy starts: a hash of its id, so the same enemy keeps its offset and two waves do not
// fall into step.
export function motionSeed(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

// Moves `value` toward `target` by at most `rate` a second.
function approach(value: number, target: number, rate: number, dt: number): number {
  const step = rate * dt;
  if (Math.abs(target - value) <= step) return target;
  return value + Math.sign(target - value) * step;
}

// Moves the motion on to the enemy's place at `at`. The speed comes from the ground it covered since the last frame; a
// jump in its wait is the frame it fired (stepEnemy resets the wait when it shoots).
export function stepEnemyMotion(m: EnemyMotion, x: number, z: number, at: number, wait: number): void {
  const dt = at > m.at ? at - m.at : 0;
  const speed = dt > 0 ? Math.hypot(x - m.x, z - m.z) / dt : 0;
  const walking = speed > GAIT_SPEED;
  m.walk = approach(m.walk, walking ? 1 : 0, GAIT_FADE, dt);
  if (walking) m.phase = (m.phase + (speed * dt) / ENEMY_GAIT[m.kind].stride) % 1;
  m.recoil = Math.max(0, m.recoil - dt / ENEMY_RECOIL[m.kind].sec);
  if (wait > m.wait + WAIT_STEP) m.recoil = 1;
  m.x = x;
  m.z = z;
  m.at = at;
  m.wait = wait;
}

const gaitOf = (m: EnemyMotion): EnemyGait => ENEMY_GAIT[m.kind];
const recoilOf = (m: EnemyMotion): EnemyRecoil => ENEMY_RECOIL[m.kind];

// How far the body is lifted off its feet this frame (m; it never goes below them).
export const gaitLift = (m: EnemyMotion): number =>
  0.5 * gaitOf(m).bob * m.walk * (1 + Math.sin(2 * Math.PI * m.phase));

// How far the body leans to its side (rad about the forward axis).
export const gaitSway = (m: EnemyMotion): number => gaitOf(m).sway * m.walk * Math.cos(2 * Math.PI * m.phase);

// How far the body leans forward while it walks (rad; a positive value tips the top toward the front).
export const gaitLean = (m: EnemyMotion): number => gaitOf(m).lean * m.walk;

// How far a shot tips the body back (rad).
export const recoilPitch = (m: EnemyMotion): number => recoilOf(m).pitch * m.recoil;

// How far a shot sinks the body, as a share of its height.
export const recoilDrop = (m: EnemyMotion): number => recoilOf(m).drop * m.recoil;

// How far through its fall a soldier is (0 to 1).
export const fallProgress = (fallenT: number): number => clamp01(fallenT / ENEMY_FALL.sec);

// How far a falling soldier tips away from the mech (rad): it eases into the tip and stays tipped, so the low fallen
// shape lies over rather than standing squashed.
export const fallPitch = (fallenT: number): number => {
  const p = fallProgress(fallenT);
  return ENEMY_FALL.pitch * p * p * (3 - 2 * p);
};

// How tall a falling soldier is (its height scale): ease-in, so it drops slowly at first and fast at the end, and settles
// at the fallen shape's height.
export const fallHeight = (fallenT: number): number => {
  const p = fallProgress(fallenT);
  return 1 + (DOWN_SCALE_Y - 1) * p * p;
};
