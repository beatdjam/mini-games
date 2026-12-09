// The arena's save: how many matches are cleared and the rules built for the party. It uses the engine's store, so an
// older save opens with the fields that are there.
import { loadStore, saveStore } from '@engine/core/index.ts';
import type { GambitRule } from '../data/gambits.ts';
import { ARENA_MATCHES } from '../data/arena.ts';
import {
  arenaParts,
  createArenaProgress,
  dropUsedFresh,
  normalizeArenaRules,
  type ArenaProgress,
} from '../logic/arena.ts';
import { ACTION_KINDS, CONDITION_KINDS, parseGambitRule } from './save.ts';

export const ARENA_SAVE_KEY = 'guild-of-lanterns/arena';
const ARENA_SAVE_VERSION = 1;

// The parts the older builder earned, read as the part that fills the same role now. A part with no new name is
// dropped. The arena's cleared count stays as it was.
const LEGACY_SKILL_KEYS: Record<string, string | null> = {
  'condition:enemyExists': 'condition:nearestEnemy',
  'condition:flyingExists': 'condition:flyingEnemy',
  'action:attackFlying': 'condition:flyingEnemy',
  'condition:healerExists': 'condition:healerEnemy',
  'action:attackHealer': 'condition:healerEnemy',
  'condition:toughExists': 'condition:toughEnemy',
  'action:attackTough': 'condition:toughEnemy',
  'action:attackLowestHp': 'condition:lowestHpEnemy',
  'condition:castingExists': 'condition:castingEnemy',
  'condition:allyTargeted': 'condition:enemyTargetingAlly',
  'condition:hordeExists': null,
  'condition:selfResourceAtLeast': null,
  'condition:frontAlliesAtMost': null,
  'condition:selfInFront': null,
  'condition:noReachableEnemy': null,
  'action:attackNearest': null,
};

export interface ArenaSave {
  v: number;
  cleared: number;
  rules: GambitRule[][];
  fresh: string[];
}

function defaultArenaSave(): ArenaSave {
  const progress = createArenaProgress();
  return { v: ARENA_SAVE_VERSION, cleared: progress.cleared, rules: progress.rules, fresh: progress.fresh };
}

export function loadArenaProgress(): ArenaProgress {
  const { data } = loadStore<ArenaSave>(ARENA_SAVE_KEY, defaultArenaSave);
  const cleared = clampCleared(data.cleared);
  const parts = arenaParts(cleared);
  const raw = Array.isArray(data.rules) ? data.rules : [];
  const parsed: GambitRule[][] = [];
  for (let i = 0; i < parts.allies.length; i++) {
    const list = Array.isArray(raw[i]) ? raw[i] : [];
    const rules: GambitRule[] = [];
    for (const item of list) {
      const rule = parseGambitRule(item, parts.allies[i].classKind);
      if (rule) rules.push(rule);
    }
    parsed.push(rules);
  }
  const fresh = migrateFresh(
    Array.isArray(data.fresh) ? data.fresh.filter((key): key is string => typeof key === 'string') : [],
  );
  const progress: ArenaProgress = { cleared, rules: normalizeArenaRules(parsed, parts), fresh };
  dropUsedFresh(progress);
  return progress;
}

// The older names are read as the new part; the ones with no new name are dropped. A key that still names a part is
// kept, so a save from this version opens as it was.
function migrateFresh(keys: readonly string[]): string[] {
  const out: string[] = [];
  for (const key of keys) {
    const mapped = key in LEGACY_SKILL_KEYS ? LEGACY_SKILL_KEYS[key] : key;
    if (!mapped || !isSkillKey(mapped)) continue;
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
}

function isSkillKey(key: string): boolean {
  const [kind, value] = key.split(':');
  if (!value) return false;
  if (kind === 'condition') return (CONDITION_KINDS as readonly string[]).includes(value);
  if (kind === 'action') return (ACTION_KINDS as readonly string[]).includes(value);
  return false;
}

export function writeArenaProgress(progress: ArenaProgress): void {
  saveStore(ARENA_SAVE_KEY, {
    v: ARENA_SAVE_VERSION,
    cleared: progress.cleared,
    rules: progress.rules,
    fresh: progress.fresh,
  });
}

export function resetArenaProgress(): ArenaProgress {
  const progress = createArenaProgress();
  writeArenaProgress(progress);
  return progress;
}

function clampCleared(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(ARENA_MATCHES.length, Math.round(value)));
}
