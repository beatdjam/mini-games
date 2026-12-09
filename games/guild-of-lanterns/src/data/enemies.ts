// The enemy table. Every value is provisional (仮). The traits are what a gambit can look for; an enemy may have
// more than one.
import type { EnemyDef, EnemyKind } from './types.ts';

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  // A plain soldier: no trait, a middle-sized body.
  grunt: {
    hp: 82,
    atk: 18,
    def: 5,
    speed: 9,
    attack: 'melee',
    reach: 1,
    traits: [],
  },
  // The horde: weak and fast, so an area hit thins it quickly.
  wolf: {
    hp: 50,
    atk: 14,
    def: 3,
    speed: 13,
    attack: 'melee',
    reach: 1,
    traits: ['horde'],
  },
  // It stays out of a swordsman's reach most of the time; an archer brings it down. It can reach the back row.
  harpy: {
    hp: 70,
    atk: 17,
    def: 4,
    speed: 12,
    attack: 'melee',
    reach: 2,
    traits: ['flying'],
  },
  // It mends another enemy instead of attacking while that enemy is hurt. Its magic reaches every row.
  shaman: {
    hp: 75,
    atk: 12,
    def: 4,
    speed: 8,
    attack: 'magic',
    reach: 3,
    traits: ['healer'],
  },
  // Physical hits are dulled at its guard; magic passes it.
  golem: {
    hp: 215,
    atk: 27,
    def: 12,
    speed: 6,
    attack: 'melee',
    reach: 1,
    traits: ['tough'],
  },
  // A large tough body: it takes time to bring down even after the small enemies are gone.
  brute: {
    hp: 290,
    atk: 34,
    def: 9,
    speed: 7,
    attack: 'melee',
    reach: 1,
    traits: ['tough'],
  },
};
