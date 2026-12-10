// The arena: a fixed order of matches, each with its own line-up and the one part a win adds to the builder. Everything
// here is provisional (仮). The enemy kinds, traits, elements and reach come from the battle's own tables.
import type { ActionKind, ConditionKind } from './gambits.ts';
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

// The parts every build starts with: the plain attack, the two basic selectors, two rules a character, and three
// allies.
export const ARENA_BASE = {
  conditions: ['nearestEnemy', 'selfHpBelow'] as readonly ConditionKind[],
  actions: ['attack', 'guard'] as readonly ActionKind[],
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
      {
        kind: 'condition',
        condition: 'flyingEnemy',
        example: { classKind: 'archer', condition: 'flyingEnemy', action: 'attack' },
      },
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
      {
        kind: 'condition',
        condition: 'healerEnemy',
        example: { classKind: 'archer', condition: 'healerEnemy', action: 'interruptShot' },
      },
      {
        kind: 'condition',
        condition: 'castingEnemy',
        example: { classKind: 'archer', condition: 'castingEnemy', action: 'interruptShot' },
      },
      {
        kind: 'action',
        action: 'interruptShot',
        example: { classKind: 'archer', condition: 'castingEnemy', action: 'interruptShot' },
      },
      {
        kind: 'action',
        action: 'slowArrow',
        example: { classKind: 'archer', condition: 'flyingEnemy', action: 'slowArrow' },
      },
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
      {
        kind: 'action',
        action: 'aoe',
        example: { classKind: 'mage', condition: 'nearestEnemy', action: 'aoe' },
      },
      {
        kind: 'action',
        action: 'trip',
        example: { classKind: 'swordsman', condition: 'nearestEnemy', action: 'trip' },
      },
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
    reward: [
      {
        kind: 'condition',
        condition: 'enemyWeakTo',
        example: { classKind: 'mage', condition: 'enemyWeakTo', action: 'fireAttack' },
      },
      {
        kind: 'action',
        action: 'fireAttack',
        example: { classKind: 'mage', condition: 'enemyWeakTo', action: 'fireAttack' },
      },
      {
        kind: 'action',
        action: 'heavyBlow',
        example: { classKind: 'swordsman', condition: 'nearestEnemy', action: 'heavyBlow' },
      },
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
      {
        kind: 'condition',
        condition: 'toughEnemy',
        example: { classKind: 'mage', condition: 'toughEnemy', action: 'fireAttack' },
      },
      {
        kind: 'action',
        action: 'taunt',
        example: { classKind: 'swordsman', condition: 'alwaysSelf', action: 'taunt' },
      },
      {
        kind: 'condition',
        condition: 'alwaysSelf',
        example: { classKind: 'swordsman', condition: 'alwaysSelf', action: 'taunt' },
      },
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
    reward: [
      {
        kind: 'action',
        action: 'lightAttack',
        example: { classKind: 'mage', condition: 'enemyWeakTo', action: 'lightAttack' },
      },
    ],
  },
  {
    id: 'crypt',
    enemies: [
      { kind: 'revenant', row: 'front' },
      { kind: 'undead', row: 'front' },
      { kind: 'shaman', row: 'back' },
    ],
    // A companion joins through a league conquest now, not as a match reward.
    reward: [],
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
    reward: [
      {
        kind: 'condition',
        condition: 'allyHpBelow',
        example: { classKind: 'swordsman', condition: 'allyHpBelow', action: 'coverFront' },
      },
      {
        kind: 'action',
        action: 'coverFront',
        example: { classKind: 'swordsman', condition: 'allyHpBelow', action: 'coverFront' },
      },
      {
        kind: 'action',
        action: 'assault',
        example: { classKind: 'swordsman', condition: 'nearestEnemy', action: 'assault' },
      },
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
      {
        kind: 'condition',
        condition: 'lowestHpEnemy',
        example: { classKind: 'archer', condition: 'lowestHpEnemy', action: 'doubleShot' },
      },
      {
        kind: 'action',
        action: 'doubleShot',
        example: { classKind: 'archer', condition: 'lowestHpEnemy', action: 'doubleShot' },
      },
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
      {
        kind: 'condition',
        condition: 'frontAlly',
        example: { classKind: 'mage', condition: 'frontAlly', action: 'mend' },
      },
      {
        kind: 'action',
        action: 'mend',
        example: { classKind: 'mage', condition: 'frontAlly', action: 'mend' },
      },
      {
        kind: 'action',
        action: 'aimedShot',
        example: { classKind: 'archer', condition: 'flyingEnemy', action: 'aimedShot' },
      },
      {
        kind: 'action',
        action: 'windAttack',
        example: { classKind: 'mage', condition: 'enemyWeakTo', action: 'windAttack' },
      },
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
    reward: [
      {
        kind: 'action',
        action: 'waterAttack',
        example: { classKind: 'mage', condition: 'enemyWeakTo', action: 'waterAttack' },
      },
      {
        kind: 'action',
        action: 'earthAttack',
        example: { classKind: 'mage', condition: 'enemyWeakTo', action: 'earthAttack' },
      },
      {
        kind: 'condition',
        condition: 'enemyTargetingSelf',
        example: { classKind: 'swordsman', condition: 'enemyTargetingSelf', action: 'heavyBlow' },
      },
    ],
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
    reward: [
      {
        kind: 'condition',
        condition: 'enemyTargetingAlly',
        example: { classKind: 'archer', condition: 'enemyTargetingAlly', action: 'aimedShot' },
      },
    ],
  },
  // 15: a heavy charge behind a swarm, where a taunt or a guard takes the blow.
  {
    id: 'flood',
    // three wolves, not four: with four the strongest build won 1.7%, with three 96% (2026-12-10, 200 seeds)
    enemies: [
      { kind: 'brute', row: 'front' },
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
