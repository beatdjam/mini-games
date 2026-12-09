// The arena: a fixed order of matches, each with its own line-up and the one part a win adds to the builder. Everything
// here is provisional (仮). The enemy kinds, traits, elements and reach come from the battle's own tables.
import type { ActionKind, ConditionKind } from './gambits.ts';
import type { EnemySpawn, PartySlot } from './types.ts';

export type ArenaPart =
  | { kind: 'condition'; condition: ConditionKind }
  | { kind: 'action'; action: ActionKind }
  | { kind: 'slots'; slots: number }
  | { kind: 'ally'; ally: PartySlot };

export interface ArenaMatch {
  id: string;
  enemies: readonly EnemySpawn[];
  reward: readonly ArenaPart[];
}

// The parts every build starts with: the plain attack, the two basic conditions, two rules a character, and three
// allies.
export const ARENA_BASE = {
  conditions: ['enemyExists', 'selfHpBelow'] as readonly ConditionKind[],
  actions: ['attackNearest', 'guard'] as readonly ActionKind[],
  slots: 2,
  allies: [
    { classKind: 'swordsman', row: 'front' },
    { classKind: 'archer', row: 'back' },
    { classKind: 'mage', row: 'back' },
  ] as readonly PartySlot[],
};

// The arena fixes every level, so a match is decided by the build alone.
export const ARENA_TUNE = {
  level: 3,
} as const;

// The matches open in this order. A reward lands before the next match where its part answers the enemy.
export const ARENA_MATCHES: readonly ArenaMatch[] = [
  {
    id: 'yard',
    enemies: [
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
    ],
    reward: [
      { kind: 'condition', condition: 'flyingExists' },
      { kind: 'action', action: 'attackFlying' },
    ],
  },
  {
    id: 'sky',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
    reward: [
      { kind: 'condition', condition: 'healerExists' },
      { kind: 'action', action: 'attackHealer' },
      { kind: 'condition', condition: 'castingExists' },
      { kind: 'action', action: 'interruptShot' },
      { kind: 'action', action: 'slowArrow' },
    ],
  },
  {
    id: 'healers',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [
      { kind: 'condition', condition: 'hordeExists' },
      { kind: 'condition', condition: 'selfResourceAtLeast' },
      { kind: 'action', action: 'aoe' },
      { kind: 'action', action: 'trip' },
    ],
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
    reward: [{ kind: 'slots', slots: 3 }],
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
    reward: [
      { kind: 'condition', condition: 'enemyWeakTo' },
      { kind: 'action', action: 'fireAttack' },
    ],
  },
  {
    id: 'gale',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'storm', row: 'front' },
      { kind: 'harpy', row: 'back' },
    ],
    reward: [
      { kind: 'condition', condition: 'toughExists' },
      { kind: 'action', action: 'attackTough' },
      { kind: 'action', action: 'taunt' },
    ],
  },
  {
    id: 'wall',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
    ],
    reward: [{ kind: 'action', action: 'lightAttack' }],
  },
  {
    id: 'crypt',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'undead', row: 'front' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [{ kind: 'ally', ally: { classKind: 'swordsman', row: 'front' } }],
  },
  {
    id: 'cryptDeep',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'undead', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
    reward: [{ kind: 'slots', slots: 4 }],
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
    reward: [
      { kind: 'condition', condition: 'allyHpBelow' },
      { kind: 'action', action: 'coverFront' },
      { kind: 'action', action: 'assault' },
    ],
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
    reward: [
      { kind: 'action', action: 'attackLowestHp' },
      { kind: 'action', action: 'heavyBlow' },
    ],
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
    reward: [
      { kind: 'action', action: 'mend' },
      { kind: 'action', action: 'aimedShot' },
      { kind: 'action', action: 'doubleShot' },
    ],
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
    reward: [{ kind: 'action', action: 'waterAttack' }],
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
    reward: [{ kind: 'condition', condition: 'allyTargeted' }],
  },
  // 15: a heavy charge behind a swarm, where a taunt or a guard takes the blow.
  {
    id: 'flood',
    enemies: [
      { kind: 'brute', row: 'front' },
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
];
