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
    reward: [{ kind: 'condition', condition: 'flyingEnemy' }],
  },
  {
    id: 'sky',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
    reward: [
      { kind: 'condition', condition: 'healerEnemy' },
      { kind: 'condition', condition: 'castingEnemy' },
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
      { kind: 'action', action: 'heavyBlow' },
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
      { kind: 'condition', condition: 'toughEnemy' },
      { kind: 'action', action: 'taunt' },
      { kind: 'condition', condition: 'alwaysSelf' },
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
      { kind: 'condition', condition: 'lowestHpEnemy' },
      { kind: 'action', action: 'doubleShot' },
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
      { kind: 'condition', condition: 'frontAlly' },
      { kind: 'action', action: 'mend' },
      { kind: 'action', action: 'aimedShot' },
      { kind: 'action', action: 'windAttack' },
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
      { kind: 'action', action: 'waterAttack' },
      { kind: 'action', action: 'earthAttack' },
      { kind: 'condition', condition: 'enemyTargetingSelf' },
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
    reward: [{ kind: 'condition', condition: 'enemyTargetingAlly' }],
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
