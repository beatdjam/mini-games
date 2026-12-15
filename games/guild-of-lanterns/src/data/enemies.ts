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
    element: 'earth',
    traits: [],
  },
  // The wolf: weak and fast, so an area hit thins it quickly.
  wolf: {
    hp: 50,
    atk: 14,
    def: 3,
    speed: 13,
    attack: 'melee',
    reach: 1,
    element: 'wind',
    traits: [],
  },
  // It stays out of a swordsman's reach most of the time; an archer brings it down. It can reach the back row.
  harpy: {
    hp: 70,
    atk: 17,
    def: 4,
    speed: 12,
    attack: 'melee',
    reach: 2,
    element: 'wind',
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
    element: 'fire',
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
    element: 'earth',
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
    element: 'earth',
    traits: ['tough'],
  },
  // An undead body of the dark: light cuts it, and nothing else has the advantage.
  undead: {
    hp: 95,
    atk: 19,
    def: 5,
    speed: 9,
    attack: 'melee',
    reach: 1,
    element: 'dark',
    traits: [],
  },
  // The wind's large body: its high guard makes one strong hit better than a scatter of small ones.
  storm: {
    hp: 160,
    atk: 21,
    def: 16,
    speed: 10,
    attack: 'melee',
    reach: 2,
    element: 'wind',
    traits: ['flying'],
  },
  // The dark's large body: only the light cuts through its high guard.
  revenant: {
    hp: 230,
    atk: 28,
    def: 16,
    speed: 8,
    attack: 'melee',
    reach: 1,
    element: 'dark',
    traits: [],
  },
  // The archer in the back: it aims at the living ally in the back row with the lowest HP share, or the front row when
  // nobody stands there. Its HP is low and its shot hits hard.
  sniper: {
    hp: 58,
    atk: 25,
    def: 4,
    speed: 11,
    attack: 'ranged',
    reach: 3,
    element: 'wind',
    traits: [],
  },
  // The forest's lord: the leader of the brutes. Its charged blow is heavier than a brute's, and below half HP it
  // calls two wolves into the open enemy seats once.
  forestLord: {
    hp: 795,
    atk: 24,
    def: 9,
    speed: 7,
    attack: 'melee',
    reach: 1,
    element: 'earth',
    traits: [],
  },
};
