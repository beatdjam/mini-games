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
import { parseGambitRule } from './save.ts';

export const ARENA_SAVE_KEY = 'guild-of-lanterns/arena';
const ARENA_SAVE_VERSION = 1;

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
  const fresh = Array.isArray(data.fresh) ? data.fresh.filter((key): key is string => typeof key === 'string') : [];
  const progress: ArenaProgress = { cleared, rules: normalizeArenaRules(parsed, parts), fresh };
  dropUsedFresh(progress);
  return progress;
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
