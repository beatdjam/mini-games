import { expect, test } from 'vitest';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import type { GambitRule } from '../../src/data/gambits.ts';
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
import { loadArenaProgress, writeArenaProgress } from '../../src/ui/arenaSave.ts';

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
  expect(parts.conditions).toContain('flyingExists');
  expect(parts.actions).toContain('attackFlying');
});

test('the first parts let the swordsman guard below its HP threshold', () => {
  const parts = arenaParts(0);
  expect(parts.actions).toContain('guard');
  expect(parts.conditions).toContain('selfHpBelow');
  const guard: GambitRule = { when: { kind: 'selfHpBelow', pct: 30 }, then: 'guard' };
  expect(arenaRuleAllowed(parts, 'swordsman', guard)).toBe(true);
});

test('a rule with a part that is not unlocked is not allowed and is dropped', () => {
  const parts = arenaParts(0);
  const locked: GambitRule = { when: { kind: 'flyingExists' }, then: 'attackFlying' };
  expect(arenaRuleAllowed(parts, 'archer', locked)).toBe(false);

  const rules = normalizeArenaRules([[locked], [locked], [locked]], parts);
  expect(rules[1][0]).toEqual({ when: { kind: 'enemyExists' }, then: 'attackNearest' });

  const unlocked = arenaParts(1);
  expect(arenaRuleAllowed(unlocked, 'archer', locked)).toBe(true);
});

test('the cleared count and the rules are saved and read back', () => {
  const progress = createArenaProgress();
  progress.cleared = 4;
  progress.rules = normalizeArenaRules(progress.rules, arenaParts(progress.cleared));
  progress.rules[0][0] = { when: { kind: 'healerExists' }, then: 'attackHealer' };
  progress.rules[1][0] = { when: { kind: 'flyingExists' }, then: 'attackFlying' };
  writeArenaProgress(progress);

  const loaded = loadArenaProgress();
  expect(loaded.cleared).toBe(4);
  expect(loaded.rules).toEqual(progress.rules);
  expect(arenaParts(loaded.cleared).slots).toBe(3);
});
