import { expect, test } from 'vitest';
import {
  defaultFallbacks,
  defaultRules,
  loadPageSave,
  parseGambitRule,
  SAVE_KEY,
  SAVE_VERSION,
  writePageSave,
} from '../../src/ui/save.ts';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

test('the page save is written under its key with the current version', () => {
  store.clear();
  writePageSave({
    v: SAVE_VERSION,
    dungeon: 'arena',
    encounter: 'field',
    level: 2,
    rules: defaultRules(),
    fallbacks: defaultFallbacks(),
    retreat: { when: { kind: 'never' } },
    settings: { sfx: 0.5, bgm: 0.3, muted: false },
  });
  expect(SAVE_KEY).toBe('guild-of-lanterns/gambit-page');
  const saved = JSON.parse(store.get(SAVE_KEY) ?? '{}') as { v?: number; level?: number; dungeon?: string };
  expect(saved.v).toBe(SAVE_VERSION);
  expect(saved.level).toBe(2);
  expect(saved.dungeon).toBe('arena');
});

test('a rule with an action that does not fit its condition is not read', () => {
  expect(parseGambitRule({ when: { kind: 'allyHpBelow', pct: 30 }, then: 'heavyBlow' }, 'swordsman')).toBe(null);
  expect(parseGambitRule({ when: { kind: 'allyHpBelow', pct: 30 }, then: 'coverFront' }, 'swordsman')).toEqual({
    when: { kind: 'allyHpBelow', pct: 30 },
    then: 'coverFront',
  });
});

test('a rule from the older shape is not read', () => {
  expect(parseGambitRule({ when: { kind: 'enemyExists' }, then: 'attackNearest' }, 'swordsman')).toBe(null);
  expect(parseGambitRule({ when: { kind: 'flyingExists' }, then: 'attackFlying' }, 'archer')).toBe(null);
});

test('a save with the older rules opens with the starting rules', () => {
  store.clear();
  store.set(
    SAVE_KEY,
    JSON.stringify({
      v: 1,
      dungeon: 'single',
      encounter: 'field',
      level: 1,
      rules: [
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
      ],
    }),
  );
  const loaded = loadPageSave();
  expect(loaded.rules).toEqual(defaultRules());
});
