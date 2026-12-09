// The arena run: which matches are open, what a win adds to the builder, and the battle a match starts. It reads the
// battle module and never draws.
import { ARENA_BASE, ARENA_MATCHES, ARENA_TUNE, type ArenaMatch, type ArenaPart } from '../data/arena.ts';
import { actionAllowed, type ActionKind, type ConditionKind, type GambitRule } from '../data/gambits.ts';
import type { ClassKind, PartySlot } from '../data/types.ts';
import { battleResult, createBattle, type BattleOutcome, type BattleRun } from './battle.ts';

export interface ArenaParts {
  conditions: readonly ConditionKind[];
  actions: readonly ActionKind[];
  slots: number;
  allies: readonly PartySlot[];
}

// The parts a build may use after this many matches are cleared.
export function arenaParts(cleared: number): ArenaParts {
  const conditions = [...ARENA_BASE.conditions];
  const actions = [...ARENA_BASE.actions];
  const allies = ARENA_BASE.allies.map(ally => ({ ...ally }));
  let slots = ARENA_BASE.slots;
  const limit = Math.max(0, Math.min(ARENA_MATCHES.length, cleared));
  for (let i = 0; i < limit; i++) {
    for (const part of ARENA_MATCHES[i].reward) addPart(part, conditions, actions, allies, value => (slots = value));
  }
  return { conditions, actions, slots, allies };
}

function addPart(
  part: ArenaPart,
  conditions: ConditionKind[],
  actions: ActionKind[],
  allies: PartySlot[],
  setSlots: (slots: number) => void,
): void {
  switch (part.kind) {
    case 'condition':
      if (!conditions.includes(part.condition)) conditions.push(part.condition);
      return;
    case 'action':
      if (!actions.includes(part.action)) actions.push(part.action);
      return;
    case 'slots':
      setSlots(part.slots);
      return;
    case 'ally':
      allies.push({ ...part.ally });
      return;
  }
}

// One build: the cleared count, and one rule list per ally slot. A win opens the next match; the save holds the two.
export interface ArenaProgress {
  cleared: number;
  rules: GambitRule[][];
}

export interface ArenaSettle {
  outcome: BattleOutcome;
  won: boolean;
  advanced: boolean; // this win opened the next match
  match: ArenaMatch;
}

export function createArenaProgress(): ArenaProgress {
  const rules = normalizeArenaRules([], arenaParts(0));
  return { cleared: 0, rules };
}

export function arenaMatchOpen(cleared: number, index: number): boolean {
  return index >= 0 && index < ARENA_MATCHES.length && index <= cleared;
}

export function arenaMatchWon(cleared: number, index: number): boolean {
  return index >= 0 && index < ARENA_MATCHES.length && index < cleared;
}

// A rule is usable when its condition and its action are both unlocked and the class carries the action.
export function arenaRuleAllowed(parts: ArenaParts, classKind: ClassKind, rule: GambitRule): boolean {
  return (
    parts.conditions.includes(rule.when.kind) &&
    parts.actions.includes(rule.then) &&
    actionAllowed(classKind, rule.then)
  );
}

// The rule lists the builder shows: one per ally slot, each as long as the slot count. A locked rule is dropped and a
// short list is filled with the plain attack.
export function normalizeArenaRules(rules: readonly (readonly GambitRule[])[], parts: ArenaParts): GambitRule[][] {
  const out: GambitRule[][] = [];
  for (let i = 0; i < parts.allies.length; i++) {
    const kept: GambitRule[] = [];
    for (const rule of rules[i] ?? []) {
      if (!arenaRuleAllowed(parts, parts.allies[i].classKind, rule)) continue;
      kept.push(cloneRule(rule));
      if (kept.length >= parts.slots) break;
    }
    while (kept.length < parts.slots) kept.push(fallbackRule());
    out.push(kept);
  }
  return out;
}

function fallbackRule(): GambitRule {
  return { when: { kind: 'enemyExists' }, then: 'attackNearest' };
}

function cloneRule(rule: GambitRule): GambitRule {
  switch (rule.when.kind) {
    case 'allyHpBelow':
    case 'selfHpBelow':
    case 'selfResourceAtLeast':
      return { when: { kind: rule.when.kind, pct: rule.when.pct }, then: rule.then };
    case 'frontAlliesAtMost':
      return { when: { kind: rule.when.kind, count: rule.when.count }, then: rule.then };
    case 'enemyWeakTo':
      return { when: { kind: rule.when.kind, element: rule.when.element }, then: rule.then };
    default:
      return { when: { kind: rule.when.kind }, then: rule.then };
  }
}

// The battle a match starts. The party, the slot count and the level all come from the arena's own tables.
export function startArenaBattle(progress: ArenaProgress, index: number, seed: number): BattleRun {
  const parts = arenaParts(progress.cleared);
  return createBattle({
    enemies: ARENA_MATCHES[index].enemies,
    seed,
    level: ARENA_TUNE.level,
    party: parts.allies,
    partyGambits: normalizeArenaRules(progress.rules, parts),
    slotLimit: parts.slots,
  });
}

// After a match: only a win on the open match advances. A replay win adds nothing.
export function finishArenaMatch(progress: ArenaProgress, index: number, run: BattleRun): ArenaSettle {
  const result = battleResult(run);
  const match = ARENA_MATCHES[index];
  let won = false;
  let advanced = false;
  if (result.outcome === 'win' && index <= progress.cleared) {
    won = true;
    if (index === progress.cleared && progress.cleared < ARENA_MATCHES.length) {
      progress.cleared++;
      advanced = true;
    }
    progress.rules = normalizeArenaRules(progress.rules, arenaParts(progress.cleared));
  }
  return { outcome: result.outcome, won, advanced, match };
}
