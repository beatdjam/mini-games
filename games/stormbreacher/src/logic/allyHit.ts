// The enemies' fire at the allied mechs (SB-2302): after the infantry's share of the shots is taken out, a share of the
// rest goes at the nearest standing ally within the enemy's reach and with a clear line, rather than the player's mech.
// A shot at an ally hits by chance and takes health; an ally whose health reaches 0 falls. A pure side of the game:
// game.ts draws the stream and puts the events out, so this file imports no game and no three. +z is the sea.
import { distXZ, type Rng } from '@engine/core/index.ts';
import { ALLY_HIT_TUNE, ALLY_TUNE, type AllyHitTune } from '../data/allies.ts';
import { ENEMIES, ENEMY_CHEST, type EnemyKind } from '../data/enemies.ts';
import { fireRayHit, type Aabb } from '@engine/world/index.ts';

// What the fire needs to know of the enemy that fired: where it stands and what kind it is.
export interface AllyShooter {
  kind: EnemyKind;
  x: number;
  z: number;
}

// What the fire needs to know of an ally: where it stands and the health it has left. An ally of logic/allies.ts fits as
// it is, and a test can build a small one instead.
export interface AllyTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  down: boolean;
  hp: number;
}

// What one shot at an ally did: the ally, the health left, whether it hit, whether the ally fell from this shot, and the
// two ends of the tracer (the enemy's chest and the ally's body).
export interface AllyShot<A extends AllyTarget> {
  ally: A;
  hp: number;
  hit: boolean;
  downed: boolean;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
}

// Whether an enemy's shot goes at the allies rather than the player's mech. The caller draws it from stream('allyHit')
// after the infantry's draw, so the infantry's stream does not move.
export function targetsAlly(rng: Rng, tune: AllyHitTune = ALLY_HIT_TUNE): boolean {
  return rng.next() < tune.allyShare;
}

// Where the shot leaves the enemy and where it goes on the ally.
function ends(
  enemy: AllyShooter,
  ally: AllyTarget,
): { from: AllyShot<AllyTarget>['from']; to: AllyShot<AllyTarget>['to'] } {
  return {
    from: { x: enemy.x, y: ENEMIES[enemy.kind].height * ENEMY_CHEST, z: enemy.z },
    to: { x: ally.x, y: ally.y + ALLY_TUNE.fireHeight, z: ally.z },
  };
}

// The two ends of a shot at an ally: the enemy's chest and the ally's body. enemies.ts takes the same line for the shot it
// hands to game.ts, so an ally-targeted shot starts where its tracer is drawn (SB-2308).
export function allyShotEnds(
  enemy: AllyShooter,
  ally: AllyTarget,
): { from: AllyShot<AllyTarget>['from']; to: AllyShot<AllyTarget>['to'] } {
  return ends(enemy, ally);
}

// Whether a prop stands between the enemy's chest and the ally's body.
function blocked(enemy: AllyShooter, ally: AllyTarget, propBoxes: readonly Aabb[]): boolean {
  const { from, to } = ends(enemy, ally);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  return fireRayHit(from.x, from.y, from.z, dx, dy, dz, Math.hypot(dx, dy, dz), propBoxes) !== null;
}

// The ally an enemy may aim at: standing, within its fireRange, with no prop between the enemy's chest and the ally's
// body, and the nearest of those. With none in reach, null. A mid boss does not aim at the allies (SB-2302).
export function pickAlly<A extends AllyTarget>(
  allies: readonly A[],
  enemy: AllyShooter,
  propBoxes: readonly Aabb[],
): A | null {
  if (enemy.kind === 'warden') return null;
  const def = ENEMIES[enemy.kind];
  let pick: A | null = null;
  let best = Infinity;
  for (const ally of allies) {
    if (ally.down) continue;
    const dist = distXZ(enemy, ally);
    if (dist > def.fireRange || dist >= best) continue;
    if (blocked(enemy, ally, propBoxes)) continue;
    pick = ally;
    best = dist;
  }
  return pick;
}

// Fires one of the enemy's shots at the allies. With no ally in reach it does nothing. The picked ally is hit by
// ALLY_HIT_TUNE.allyHitChance; a hit takes allyShotDamage of the enemy's kind off its health and an ally whose health
// reaches 0 falls. Gives back what the shot did, for game.ts to put the events out.
export function fireAtAlly<A extends AllyTarget>(
  allies: readonly A[],
  enemy: AllyShooter,
  propBoxes: readonly Aabb[],
  rng: Rng,
  tune: AllyHitTune = ALLY_HIT_TUNE,
): AllyShot<A>[] {
  const kind = enemy.kind;
  if (kind === 'warden') return [];
  const ally = pickAlly(allies, enemy, propBoxes);
  if (ally === null) return [];
  const { from, to } = ends(enemy, ally);
  if (rng.next() >= tune.allyHitChance) {
    return [{ ally, hp: ally.hp, hit: false, downed: false, from, to }];
  }
  ally.hp -= tune.allyShotDamage[kind];
  const downed = ally.hp <= 0;
  if (downed) ally.down = true;
  return [{ ally, hp: ally.hp, hit: true, downed, from, to }];
}
