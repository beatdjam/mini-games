import { expect, test } from 'vitest';
import { CLASSES } from '../../src/data/classes.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { CLASS_TUNE } from '../../src/data/tune.ts';
import type { ClassKind, EnemyKind, Row } from '../../src/data/types.ts';
import { actionReaches, reachHolds, reachMark, type ReachActor } from '../../src/logic/reach.ts';

const ROWS: readonly Row[] = ['front', 'back'];
const CLASS_KINDS: readonly ClassKind[] = ['swordsman', 'archer', 'mage'];
const ENEMY_KINDS: readonly EnemyKind[] = [
  'grunt',
  'wolf',
  'harpy',
  'shaman',
  'golem',
  'brute',
  'undead',
  'storm',
  'revenant',
  'sniper',
  'forestLord',
];

function ally(kind: ClassKind, row: Row): ReachActor {
  return { row, reach: CLASS_TUNE[kind].reach, attack: CLASSES[kind].attack, airborne: false };
}

function enemy(kind: EnemyKind, row: Row): ReachActor {
  const def = ENEMIES[kind];
  return { row, reach: def.reach, attack: def.attack, airborne: def.traits.includes('flying') };
}

test('the build’s normal reach matches the battle’s check for every class and row', () => {
  for (const classKind of CLASS_KINDS) {
    for (const from of ROWS) {
      for (const to of ROWS) {
        for (const targetKind of ENEMY_KINDS) {
          const attacker = ally(classKind, from);
          const target = enemy(targetKind, to);
          expect(actionReaches(attacker, target, 'attack')).toBe(reachHolds(attacker, target));
        }
      }
    }
  }
});

test('a swordsman in the back row reaches no enemy', () => {
  const swordsman = ally('swordsman', 'back');
  for (const targetRow of ROWS) {
    const target = enemy('grunt', targetRow);
    expect(actionReaches(swordsman, target, 'attack')).toBe(false);
    expect(reachMark(swordsman, target, 'attack')).toBe('out');
  }
});

test('an archer reaches every row from either row', () => {
  for (const from of ROWS) {
    for (const to of ROWS) {
      const archer = ally('archer', from);
      expect(actionReaches(archer, enemy('grunt', to), 'attack')).toBe(true);
    }
  }
});

test('a melee’s normal attack misses a flying enemy and the mark says air', () => {
  const swordsman = ally('swordsman', 'front');
  const harpy = enemy('harpy', 'front');
  expect(actionReaches(swordsman, harpy, 'attack')).toBe(false);
  expect(reachMark(swordsman, harpy, 'attack')).toBe('air');
  // A ranged or magic attack still reaches it.
  expect(actionReaches(ally('archer', 'back'), harpy, 'attack')).toBe(true);
  expect(actionReaches(ally('mage', 'back'), harpy, 'attack')).toBe(true);
});

test('assault and aimed shot reach past the rows, but a melee assault still misses a flyer', () => {
  const swordsman = ally('swordsman', 'front');
  const back = enemy('grunt', 'back');
  expect(actionReaches(swordsman, back, 'assault')).toBe(true);
  expect(actionReaches(swordsman, enemy('harpy', 'front'), 'assault')).toBe(false);
  expect(actionReaches(ally('archer', 'back'), enemy('grunt', 'back'), 'aimedShot')).toBe(true);
});

test('trip, interrupting shot and the area hit reach any enemy', () => {
  const swordsman = ally('swordsman', 'front');
  const harpy = enemy('harpy', 'back');
  expect(actionReaches(swordsman, harpy, 'trip')).toBe(true);
  expect(actionReaches(ally('archer', 'front'), harpy, 'interruptShot')).toBe(true);
  expect(actionReaches(ally('mage', 'back'), harpy, 'aoe')).toBe(true);
});

test('an action aimed at an ally or the character itself marks no enemy', () => {
  const mage = ally('mage', 'back');
  const target = enemy('grunt', 'front');
  for (const action of ['mend', 'guard', 'coverFront', 'moveFront', 'moveBack'] as const) {
    expect(actionReaches(mage, target, action)).toBe(false);
  }
});
