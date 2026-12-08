// The feel of moving and firing: the field of view, the camera's shake and the hit stop. The caller adds the shake
// and the stop its events ask for, steps the state each frame, and gets the camera's offset back. The shake's
// direction comes from a fixed sequence, so a seed gives the same run; Math.random is not used.
import * as THREE from 'three';

export interface FeelState {
  fov: number; // the field of view to draw with (deg)
  shake: number; // the shake left to draw (m)
  stopT: number; // the hit stop left (s); the movement is frozen while it is above 0
  seed: number; // the next number of the fixed sequence that picks the shake's direction
}

// The starting number of the shake's direction sequence (any 32-bit constant does; the sequence must not use Math.random).
const SHAKE_SEED = 0x9e3779b9;

// The values a frame needs: how much wider the field of view gets while boosting, how fast it reaches its target, and
// how fast the shake dies away.
export interface FeelStepTune {
  boostFov: number; // how much wider the field of view gets while boosting (deg)
  fovRate: number; // how fast the field of view reaches its target (1/s)
  shakeDecay: number; // how fast the shake dies away (1/s)
}

export function newFeel(baseFov: number): FeelState {
  return { fov: baseFov, shake: 0, stopT: 0, seed: SHAKE_SEED };
}

// Adds a shake amount.
export function addShake(f: FeelState, amount: number): void {
  f.shake += amount;
}

// Adds a shake amount while keeping the total at or below `max`, so a frame of several blasts does not drive the camera
// past the biggest single one plus a hit. A negative amount adds nothing.
export function addShakeCapped(f: FeelState, amount: number, max: number): void {
  f.shake = Math.min(max, f.shake + Math.max(0, amount));
}

// Sets the hit stop to `seconds`.
export function setHitStop(f: FeelState, seconds: number): void {
  f.stopT = seconds;
}

// Keeps the hit stop at the longer of the two, so a blow that also brings its target down keeps its own time.
export function extendHitStop(f: FeelState, seconds: number): void {
  f.stopT = Math.max(f.stopT, seconds);
}

// The next number of the shake's fixed sequence (a linear congruential generator: the same seed gives the same run).
function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

// Advances the field of view, the shake and the hit stop by one frame. `offset` is how far the camera moves this frame;
// `stopped` says whether the movement should be frozen.
export function feelStep(
  f: FeelState,
  dt: number,
  boosting: boolean,
  baseFov: number,
  tune: FeelStepTune,
): { fov: number; offset: THREE.Vector3; stopped: boolean } {
  const span = Math.max(0, dt);
  const target = boosting ? baseFov + tune.boostFov : baseFov;
  f.fov += (target - f.fov) * (1 - Math.exp(-tune.fovRate * span));

  f.shake *= Math.exp(-tune.shakeDecay * span);
  if (f.shake < 1e-4) f.shake = 0;

  f.seed = nextSeed(f.seed);
  const angle = (f.seed / 0x100000000) * Math.PI * 2;
  f.seed = nextSeed(f.seed);
  const lift = (f.seed / 0x100000000) * 2 - 1;
  const offset = new THREE.Vector3(Math.cos(angle) * f.shake, lift * f.shake * 0.5, Math.sin(angle) * f.shake);

  const stopped = f.stopT > 0;
  if (stopped) f.stopT = Math.max(0, f.stopT - span);
  return { fov: f.fov, offset, stopped };
}

// The events the feel reads: a bullet touching an enemy (`enemy` and `weapon`), a blow (`hit` and `enemy`) and an
// enemy reaching 0 (`id`). Other events are ignored.
export interface HitEvent {
  kind: string;
  enemy?: string | null;
  weapon?: string | null;
  hit?: boolean;
  id?: string;
}

export interface PlayerHits {
  hits: Set<string>; // the enemies the caller's shot or fist touched
  kills: Set<string>; // the enemies of those the caller brought down this frame
}

export function playerHits(events: readonly HitEvent[]): PlayerHits {
  const hits = new Set<string>();
  for (const event of events) {
    if (event.kind === 'hit' && event.enemy != null && event.weapon != null) hits.add(event.enemy);
    else if (event.kind === 'melee' && event.hit && event.enemy != null) hits.add(event.enemy);
  }
  const kills = new Set<string>();
  for (const event of events) {
    if (event.kind === 'enemyDown' && event.id !== undefined && hits.has(event.id)) kills.add(event.id);
  }
  return { hits, kills };
}
