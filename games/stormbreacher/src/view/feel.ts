// The feel of moving and firing that belongs to STORMBREACHER: which events shake the camera and by how much, the
// melee blow's shake and hit stop, and the dust. The field of view, the shake and the hit stop themselves are
// engine/render/feel.ts.
import { addShake, addShakeCapped, burst, extendHitStop, setHitStop, type FeelState } from '@engine/render/index.ts';
import { MELEE_TUNE } from '../data/melee.ts';
import type { FeelTune } from '../data/tune.ts';
import type { MechEvent } from '../logic/mech.ts';

const DUST_COLOR = 0xa89878; // the sand the dust is made of
const DUST_SIZE = 0.6; // how high above the feet the dust starts (m)
const DUST_SPEED = 2.4; // how fast a dust particle flies out (m/s)
const DUST_LIFE = 0.45; // how long a dust particle lives (s)
const DUST_GRAVITY = -1.5; // a slight upward pull, so the dust rises like smoke (m/s^2)

// What a shot did: missed, hit, or brought its target down.
export type ShotResult = 'miss' | 'hit' | 'kill';

// Adds the shake and the hit stop the frame's events ask for (a landing's shake grows with its falling speed). The hit
// stop comes only with a kill: a gun firing 8 shots a second that stopped the mech on every hit made it stutter, and
// the strafing camera shook with it (2026-11-09)
export function feelEvents(f: FeelState, events: readonly MechEvent[], kill: boolean, tune: FeelTune) {
  for (const event of events) {
    if (event.kind === 'land') addShake(f, (tune.landShake * event.speed) / 10);
    else if (event.kind === 'fire') addShake(f, tune.fireShake);
  }
  if (kill) setHitStop(f, tune.hitStop);
}

// Adds the shake a hit on the mech asks for.
export function feelDamage(f: FeelState, tune: FeelTune) {
  addShake(f, tune.damageShake);
}

// Adds a melee hit's shake and hit stop. The stop takes the longer of the two, so a blow that also brings an enemy down
// keeps the fist's 0.08 s instead of the smaller stop a kill asks for.
export function feelMelee(f: FeelState): void {
  addShake(f, MELEE_TUNE.hitShake);
  extendHitStop(f, MELEE_TUNE.hitStop);
}

// Adds the shake an explosion asks for (data/boom.ts's boomShakeAt has already made it smaller with distance). The cap
// keeps a frame of several blasts from driving the camera past the biggest single one plus a hit on the mech.
export function feelBoom(f: FeelState, amount: number, tune: FeelTune) {
  addShakeCapped(f, amount, tune.shakeMax);
}

// A puff of sand dust at the feet, `y` m above the ground under them. `amount` is the number of particles before
// tune.dust multiplies it; a dust of 0 (or an amount that rounds to 0) makes none.
export function spawnDust(x: number, z: number, amount: number, tune: FeelTune, y = 0) {
  const count = Math.round(amount * tune.dust);
  if (count <= 0) return;
  burst(x, y + DUST_SIZE, z, DUST_COLOR, count, DUST_SPEED, DUST_LIFE, DUST_GRAVITY);
}
