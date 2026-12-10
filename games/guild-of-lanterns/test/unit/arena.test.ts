import { expect, test } from 'vitest';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { actionAllowed, pairAllowed, type GambitRule } from '../../src/data/gambits.ts';
import {
  arenaMatchOpen,
  arenaMatchWon,
  arenaParts,
  arenaRuleAllowed,
  createArenaProgress,
  finishArenaMatch,
  normalizeArenaRules,
  startArenaBattle,
} from '../../src/logic/arena.ts';
import { ARENA_SAVE_KEY, loadArenaProgress, writeArenaProgress } from '../../src/ui/arenaSave.ts';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

test('a win opens the next match and adds the reward parts', () => {
  const progress = createArenaProgress();
  expect(arenaMatchOpen(progress.cleared, 0)).toBe(true);
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(false);

  const run = startArenaBattle(progress, 0, 1);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  const settle = finishArenaMatch(progress, 0, run);

  expect(settle.won).toBe(true);
  expect(settle.advanced).toBe(true);
  expect(progress.cleared).toBe(1);
  expect(arenaMatchWon(progress.cleared, 0)).toBe(true);
  expect(arenaMatchOpen(progress.cleared, 1)).toBe(true);
  expect(ARENA_MATCHES[0].reward.map(part => part.kind)).toContain('condition');
  const parts = arenaParts(progress.cleared);
  expect(parts.conditions).toContain('flyingEnemy');
});

test('the first parts let the swordsman guard below its HP threshold', () => {
  const parts = arenaParts(0);
  expect(parts.actions).toContain('guard');
  expect(parts.actions).toContain('attack');
  expect(parts.conditions).toContain('selfHpBelow');
  const guard: GambitRule = { when: { kind: 'selfHpBelow', pct: 30 }, then: 'guard' };
  expect(arenaRuleAllowed(parts, 'swordsman', guard)).toBe(true);
});

test('a rule with a part that is not unlocked is not allowed and is dropped', () => {
  const parts = arenaParts(0);
  const locked: GambitRule = { when: { kind: 'flyingEnemy' }, then: 'attack' };
  expect(arenaRuleAllowed(parts, 'archer', locked)).toBe(false);

  const rules = normalizeArenaRules([[locked], [locked], [locked]], parts);
  expect(rules[1][0]).toEqual({ when: { kind: 'nearestEnemy' }, then: 'attack' });

  const unlocked = arenaParts(1);
  expect(arenaRuleAllowed(unlocked, 'archer', locked)).toBe(true);
});

test('a condition and an action that do not fit are not allowed', () => {
  const parts = arenaParts(11);
  const wrong: GambitRule = { when: { kind: 'allyHpBelow', pct: 30 }, then: 'heavyBlow' };
  expect(arenaRuleAllowed(parts, 'swordsman', wrong)).toBe(false);
  const right: GambitRule = { when: { kind: 'allyHpBelow', pct: 30 }, then: 'coverFront' };
  expect(arenaRuleAllowed(parts, 'swordsman', right)).toBe(true);
});

test('the cleared count and the rules are saved and read back', () => {
  const progress = createArenaProgress();
  progress.cleared = 4;
  progress.rules = normalizeArenaRules(progress.rules, arenaParts(progress.cleared));
  progress.rules[0][0] = { when: { kind: 'healerEnemy' }, then: 'attack' };
  progress.rules[1][0] = { when: { kind: 'flyingEnemy' }, then: 'attack' };
  writeArenaProgress(progress);

  const loaded = loadArenaProgress();
  expect(loaded.cleared).toBe(4);
  expect(loaded.rules).toEqual(progress.rules);
  expect(arenaParts(loaded.cleared).slots).toBe(3);
});

test('an old save keeps the cleared count and reads the old part names across', () => {
  store.clear();
  store.set(
    ARENA_SAVE_KEY,
    JSON.stringify({
      v: 1,
      cleared: 2,
      rules: [[{ when: { kind: 'flyingExists' }, then: 'attackFlying' }]],
      fresh: [
        'condition:flyingExists',
        'action:attackFlying',
        'condition:healerExists',
        'action:attackHealer',
        'condition:hordeExists',
        'action:attackLowestHp',
      ],
    }),
  );
  const loaded = loadArenaProgress();
  expect(loaded.cleared).toBe(2);
  // The old rules no longer read, so the first rule is the plain attack.
  expect(loaded.rules[0][0]).toEqual({ when: { kind: 'nearestEnemy' }, then: 'attack' });
  expect(loaded.fresh).toEqual(['condition:flyingEnemy', 'condition:healerEnemy', 'condition:lowestHpEnemy']);
});

// Each reward part comes with one way to use it, made only of the parts the player holds after that win.
test('every reward part has a usage example from the parts held at that point', () => {
  ARENA_MATCHES.forEach((match, index) => {
    const parts = arenaParts(index + 1);
    for (const part of match.reward) {
      const example = part.example;
      expect(parts.conditions).toContain(example.condition);
      expect(parts.actions).toContain(example.action);
      expect(parts.allies.some(ally => ally.classKind === example.classKind)).toBe(true);
      expect(actionAllowed(example.classKind, example.action)).toBe(true);
      expect(pairAllowed(example.condition, example.action)).toBe(true);
    }
  });
});
