// The enemies' fire at the allies (SB-2302): who is picked, what a shot does to an ally and how health brings one down.
// The small allies are built by hand; the values come from ALLY_HP_TUNE and ALLY_HIT_TUNE.
import { expect, test } from 'vitest';
import type { Rng } from '@engine/core/index.ts';
import { ALLY_HIT_TUNE, ALLY_HP_TUNE, ALLY_TUNE, type AllyHitTune } from '../../src/data/allies.ts';
import { ENEMIES, ENEMY_CHEST } from '../../src/data/enemies.ts';
import { newAlly, type AllyState } from '../../src/logic/allies.ts';
import { fireAtAlly, pickAlly, targetsAlly, type AllyShooter } from '../../src/logic/allyHit.ts';
import type { Aabb } from '../../src/logic/fire.ts';

const WAY = [
  { x: 0, z: 0 },
  { x: 0, z: 1 },
];

function allyOf(id: string, x: number, z: number, changes: Partial<AllyState> = {}): AllyState {
  const ally = newAlly(id, WAY, null);
  ally.x = x;
  ally.z = z;
  Object.assign(ally, changes);
  return ally;
}

function grunt(x = 0, z = 0): AllyShooter {
  return { kind: 'grunt', x, z };
}

function tuneWith(changes: Partial<AllyHitTune>): AllyHitTune {
  return { ...ALLY_HIT_TUNE, ...changes };
}

// An rng that gives these values, one after the other, and the last again.
function rngOf(...values: number[]): Rng {
  let next = 0;
  const value = (): number => values[Math.min(next++, values.length - 1)] ?? 0;
  return {
    next: value,
    rand: (a, b) => a + value() * (b - a),
    randi: (a, b) => Math.floor(a + value() * (b - a + 1)),
    pick: a => a[0],
    shuffle: a => a,
  };
}

const WALL: Aabb = { minX: -5, maxX: 5, minY: 0, maxY: 4, minZ: -21, maxZ: -19 };

test('an ally starts with the full health of its kit', () => {
  expect(allyOf('cover-b1', 0, 0).hp).toBe(ALLY_HP_TUNE.sniper);
  expect(allyOf('buddy', 0, 0).hp).toBe(ALLY_HP_TUNE.scout);
});

test('the ally share is drawn from its own rng and no other', () => {
  expect(targetsAlly(rngOf(ALLY_HIT_TUNE.allyShare - 0.01))).toBe(true);
  expect(targetsAlly(rngOf(ALLY_HIT_TUNE.allyShare))).toBe(false);
});

test('the nearest standing ally within the enemy’s reach and in the open is picked', () => {
  const near = allyOf('cover-b1', 0, -30);
  const far = allyOf('cover-b2', 0, -60);
  expect(pickAlly([far, near], grunt(), [])).toBe(near);
  // a fallen ally is not picked, nor one past the enemy's fireRange
  expect(pickAlly([{ ...near, down: true }, far], grunt(), [])).toBe(far);
  expect(pickAlly([allyOf('cover-b1', 0, -ENEMIES.grunt.fireRange - 1)], grunt(), [])).toBeNull();
});

test('a wall between the enemy and an ally leaves that ally out, and the next nearest is picked', () => {
  const behind = allyOf('cover-b1', 0, -40);
  const aside = allyOf('cover-b2', 20, -40);
  expect(pickAlly([behind, aside], grunt(), [WALL])).toBe(aside);
});

test('a mid boss does not aim at the allies', () => {
  const warden: AllyShooter = { kind: 'warden', x: 0, z: 0 };
  const ally = allyOf('cover-b1', 0, -40);
  expect(pickAlly([ally], warden, [])).toBeNull();
  expect(fireAtAlly([ally], warden, [], rngOf(0))).toEqual([]);
});

test('a hit takes the kind’s damage off the ally, the tracer runs from the chest to the body, and 0 brings it down', () => {
  const ally = allyOf('cover-b1', 0, -40, { hp: ALLY_HIT_TUNE.allyShotDamage.grunt });
  const shots = fireAtAlly([ally], grunt(), [], rngOf(0));
  expect(shots).toHaveLength(1);
  expect(shots[0].ally).toBe(ally);
  expect(shots[0].hit).toBe(true);
  expect(shots[0].downed).toBe(true);
  expect(shots[0].hp).toBe(0);
  expect(ally.hp).toBe(0);
  expect(ally.down).toBe(true);
  expect(shots[0].from).toEqual({ x: 0, y: ENEMIES.grunt.height * ENEMY_CHEST, z: 0 });
  expect(shots[0].to).toEqual({ x: 0, y: ally.y + ALLY_TUNE.fireHeight, z: -40 });
});

test('a missed shot leaves the ally standing and its health alone', () => {
  const ally = allyOf('cover-b1', 0, -40);
  const shots = fireAtAlly([ally], grunt(), [], rngOf(ALLY_HIT_TUNE.allyHitChance));
  expect(shots).toHaveLength(1);
  expect(shots[0].hit).toBe(false);
  expect(shots[0].downed).toBe(false);
  expect(ally.hp).toBe(ALLY_HP_TUNE.sniper);
  expect(ally.down).toBe(false);
});

test('a shot with no ally in reach does nothing', () => {
  const far = allyOf('cover-b1', 0, -ENEMIES.grunt.fireRange - 1);
  expect(fireAtAlly([far], grunt(), [], rngOf(0))).toEqual([]);
});

test('the damage of every kind but the mid boss is taken from the shot', () => {
  for (const kind of ['grunt', 'assault', 'heavy', 'emplacement'] as const) {
    const ally = allyOf('cover-b1', 0, -20);
    const shooter: AllyShooter = { kind, x: 0, z: 0 };
    const tune = tuneWith({ allyHitChance: 1 });
    const shots = fireAtAlly([ally], shooter, [], rngOf(0), tune);
    expect(shots[0].hp).toBe(ALLY_HP_TUNE.sniper - ALLY_HIT_TUNE.allyShotDamage[kind]);
  }
});
