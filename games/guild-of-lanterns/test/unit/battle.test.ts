import { expect, test } from 'vitest';
import { GAMBITS, type ActionKind, type GambitRule } from '../../src/data/gambits.ts';
import type { EncounterId } from '../../src/data/types.ts';
import { createBattle, runBattle, stepBattle, type HitEffect } from '../../src/logic/battle.ts';

test('the same seed and settings give the same battle', () => {
  const options = { encounter: 'mixed', seed: 123, level: 1, gambits: GAMBITS.jack } as const;
  const first = runBattle(options);
  const second = runBattle(options);
  expect(second).toEqual(first);
});

test('another seed gives the battle its own draws', () => {
  const first = runBattle({ encounter: 'sky', seed: 1, level: 1, gambits: GAMBITS.jack });
  const second = runBattle({ encounter: 'sky', seed: 2, level: 1, gambits: GAMBITS.jack });
  expect(second).not.toEqual(first);
});

// The first target of the given actor's first action, with the same rule in every party slot.
function firstEffect(encounter: EncounterId, action: ActionKind, actorPrefix: string): HitEffect | null {
  const rule: GambitRule = { when: { kind: 'enemyExists' }, then: action };
  const run = createBattle({ encounter, seed: 1, level: 1, partyGambits: [[rule], [rule], [rule], [rule]] });
  while (!run.done) {
    stepBattle(run);
    for (const event of run.events) {
      if (!event.actorId.startsWith(actorPrefix)) continue;
      return event.targets[0]?.effect ?? null;
    }
  }
  return null;
}

test('an archer hit on a flying enemy is strong', () => {
  expect(firstEffect('sky', 'attackFlying', 'archer')).toBe('strong');
});

test('a physical hit on a tough enemy is weak', () => {
  expect(firstEffect('sky', 'attackTough', 'swordsman')).toBe('weak');
});

test('a melee hit on an airborne flying enemy is blocked', () => {
  expect(firstEffect('sky', 'attackFlying', 'swordsman')).toBe('blocked');
});
