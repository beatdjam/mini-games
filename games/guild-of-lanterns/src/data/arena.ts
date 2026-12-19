// The arena: a fixed order of matches, each with its own line-up and rewards. Everything here is provisional (仮). The
// enemy kinds, traits, elements and reach come from the battle's own tables.
import type { ActionKind, ConditionKind } from './gambits.ts';
import { COMMON_CONDITIONS } from './roster.ts';
import type { ClassKind, EnemySpawn, PartySlot } from './types.ts';

// One way to use a part: a rule of a class that can run it. Both the condition and the action come from the parts the
// player holds when the part is won.
export interface ArenaExample {
  classKind: ClassKind;
  condition: ConditionKind;
  action: ActionKind;
}

export type ArenaPart =
  | { kind: 'condition'; condition: ConditionKind; example: ArenaExample }
  | { kind: 'action'; action: ActionKind; example: ArenaExample }
  | { kind: 'slots'; slots: number; example: ArenaExample }
  | { kind: 'seats'; seats: number; example: ArenaExample } // seats this part adds to the party
  | { kind: 'ally'; ally: PartySlot; example: ArenaExample };

export interface ArenaMatch {
  id: string;
  enemies: readonly EnemySpawn[];
  reward: readonly ArenaPart[];
}

// What an arena match's first win pays: money for each level of the match's enemies. Everything here is provisional
// (仮).
export const ARENA_WIN_TUNE = {
  firstWinMoneyPerEnemyLevel: 2, // money for each level of the match's enemy level on its first win
} as const;

// The parts every build starts with: the plain attack, the guard and the two moves, the common conditions, two rules a
// character, and three allies. A member adds its class's and its own conditions from the roster.
export const ARENA_BASE = {
  conditions: COMMON_CONDITIONS,
  actions: ['attack', 'guard', 'moveFront', 'moveBack'] as readonly ActionKind[],
  slots: 2,
  allies: [
    { classKind: 'swordsman', row: 'front' },
    { classKind: 'archer', row: 'back' },
    { classKind: 'mage', row: 'back' },
  ] as readonly PartySlot[],
};

// The matches open in this order. A reward lands before the next match where its part answers the enemy.
export const ARENA_MATCHES: readonly ArenaMatch[] = [
  {
    id: 'yard',
    enemies: [
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
    ],
    reward: [],
  },
  {
    id: 'sky',
    enemies: [
      { kind: 'grunt', row: 'front' },
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
    reward: [],
  },
  {
    id: 'healers',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [],
  },
  {
    id: 'swarm',
    enemies: [
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
    reward: [
      {
        kind: 'slots',
        slots: 3,
        example: { classKind: 'archer', condition: 'flyingEnemy', action: 'attack' },
      },
      {
        kind: 'seats',
        seats: 1,
        example: { classKind: 'archer', condition: 'flyingEnemy', action: 'attack' },
      },
    ],
  },
  {
    id: 'horde',
    enemies: [
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [],
  },
  {
    id: 'gale',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'storm', row: 'front' },
      { kind: 'sniper', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
    reward: [],
  },
  {
    id: 'wall',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
    ],
    reward: [],
  },
  {
    id: 'crypt',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'shaman', row: 'back' },
    ],
    // A companion joins through a league conquest now, not as a match reward.
    reward: [],
  },
  {
    id: 'cryptDeep',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [
      {
        kind: 'slots',
        slots: 4,
        example: { classKind: 'archer', condition: 'healerEnemy', action: 'interruptShot' },
      },
    ],
  },
  {
    id: 'stormDeep',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'storm', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [],
  },
  {
    id: 'mixedDeep',
    enemies: [
      { kind: 'brute', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [],
  },
  {
    id: 'last',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [],
  },
  // 13: a long grind that wears the party down, where the small heal keeps it standing.
  {
    id: 'wornDown',
    enemies: [
      { kind: 'storm', row: 'front' },
      { kind: 'golem', row: 'front' },
      { kind: 'revenant', row: 'front' },
      { kind: 'shaman', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
    reward: [],
  },
  // 14: flyers in front of a tough body and a healer, where the aimed shot reaches the back.
  {
    id: 'wingWall',
    enemies: [
      { kind: 'harpy', row: 'front' },
      { kind: 'harpy', row: 'front' },
      { kind: 'golem', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [],
  },
  // 15: a heavy charge behind a swarm, where a taunt or a guard takes the blow.
  {
    id: 'flood',
    // three wolves, not four: with four the strongest build won 1.7%, with three 96% (2026-12-10, 200 seeds)
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [],
  },
];
