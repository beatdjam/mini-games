// The page's save: the encounter, the level and one rule list per party slot. It uses the engine's store, so a save
// from an older version still opens with the fields that are there.
import { loadStore, saveStore } from '@engine/core/index.ts';
import { PARTY } from '../data/classes.ts';
import { ENCOUNTER_IDS } from '../data/encounters.ts';
import {
  GAMBITS,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
  type LogicId,
} from '../data/gambits.ts';
import { GAMBIT_TUNE } from '../data/tune.ts';
import type { ClassKind, EncounterId } from '../data/types.ts';

export const SAVE_KEY = 'guild-of-lanterns/gambit-page';
const SAVE_VERSION = 1;

export const LEVELS = [1, 2, 3, 4, 5] as const;

export interface PageSave {
  v: number;
  encounter: EncounterId;
  level: number;
  rules: GambitRule[][]; // one list per PARTY slot, each GAMBIT_TUNE.slots long
}

export const CONDITION_KINDS: readonly ConditionKind[] = [
  'enemyExists',
  'flyingExists',
  'healerExists',
  'toughExists',
  'hordeExists',
  'allyHpBelow',
  'selfHpBelow',
];

export const ACTION_KINDS: readonly ActionKind[] = [
  'attackNearest',
  'attackFlying',
  'attackHealer',
  'attackTough',
  'attackLowestHp',
  'aoe',
  'moveFront',
  'moveBack',
  'guard',
];

// The rule the battle's fallback already uses: an explicit last rule keeps the builder at GAMBIT_TUNE.slots rows
// without changing what a shorter preset does.
const FALLBACK_RULE: GambitRule = { when: { kind: 'enemyExists' }, then: 'attackNearest' };

function cloneRule(rule: GambitRule): GambitRule {
  return rule.when.kind === 'allyHpBelow' || rule.when.kind === 'selfHpBelow'
    ? { when: { kind: rule.when.kind, pct: rule.when.pct }, then: rule.then }
    : { when: { kind: rule.when.kind }, then: rule.then };
}

function padRules(rules: readonly GambitRule[]): GambitRule[] {
  const out = rules.slice(0, GAMBIT_TUNE.slots).map(cloneRule);
  while (out.length < GAMBIT_TUNE.slots) out.push(cloneRule(FALLBACK_RULE));
  return out;
}

export function defaultRules(): GambitRule[][] {
  return PARTY.map(slot => padRules(GAMBITS.naive[slot.classKind]));
}

export function presetRules(preset: LogicId): GambitRule[][] {
  return PARTY.map(slot => padRules(GAMBITS[preset][slot.classKind]));
}

export function actionAllowed(classKind: ClassKind, action: ActionKind): boolean {
  // The area hit is the mage's; the other classes never use it (the battle loop falls back to a normal attack).
  return action !== 'aoe' || classKind === 'mage';
}

type PlainConditionKind = Exclude<ConditionKind, 'allyHpBelow' | 'selfHpBelow'>;

function isPlainConditionKind(value: string): value is PlainConditionKind {
  return (CONDITION_KINDS as readonly string[]).includes(value) && value !== 'allyHpBelow' && value !== 'selfHpBelow';
}

function isActionKind(value: unknown): value is ActionKind {
  return typeof value === 'string' && (ACTION_KINDS as readonly string[]).includes(value);
}

interface RawRule {
  when?: { kind?: unknown; pct?: unknown };
  then?: unknown;
}

function parseRule(raw: unknown, classKind: ClassKind): GambitRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const rule = raw as RawRule;
  const kind = rule.when?.kind;
  if (typeof kind !== 'string') return null;
  if (!isActionKind(rule.then) || !actionAllowed(classKind, rule.then)) return null;
  if (kind === 'allyHpBelow' || kind === 'selfHpBelow') {
    const pct = rule.when?.pct;
    if (typeof pct !== 'number' || !Number.isFinite(pct)) return null;
    return { when: { kind, pct }, then: rule.then };
  }
  if (!isPlainConditionKind(kind)) return null;
  return { when: { kind }, then: rule.then };
}

function sanitizeRules(raw: unknown): GambitRule[][] {
  const defaults = defaultRules();
  if (!Array.isArray(raw) || raw.length !== PARTY.length) return defaults;
  return PARTY.map((slot, i) => {
    const list = raw[i];
    if (!Array.isArray(list) || list.length !== GAMBIT_TUNE.slots) return defaults[i]!;
    const rules: GambitRule[] = [];
    for (const item of list) {
      const rule = parseRule(item, slot.classKind);
      if (!rule) return defaults[i]!;
      rules.push(rule);
    }
    return rules;
  });
}

function isEncounter(value: string): value is EncounterId {
  return (ENCOUNTER_IDS as readonly string[]).includes(value);
}

function defaultSave(): PageSave {
  return { v: SAVE_VERSION, encounter: 'field', level: 1, rules: defaultRules() };
}

export function loadPageSave(): PageSave {
  const { data } = loadStore<PageSave>(SAVE_KEY, defaultSave);
  const encounter = isEncounter(String(data.encounter)) ? (data.encounter as EncounterId) : 'field';
  const level = LEVELS.includes(data.level as (typeof LEVELS)[number]) ? data.level : 1;
  return { v: SAVE_VERSION, encounter, level, rules: sanitizeRules(data.rules) };
}

export function writePageSave(data: PageSave): void {
  saveStore(SAVE_KEY, { ...data, v: SAVE_VERSION });
}

// The builder's condition factory: an HP condition keeps the threshold it had, or starts at the middle step.
export function makeCondition(kind: ConditionKind, previous: GambitCondition): GambitCondition {
  if (kind === 'allyHpBelow' || kind === 'selfHpBelow') {
    const pct =
      previous.kind === 'allyHpBelow' || previous.kind === 'selfHpBelow' ? previous.pct : GAMBIT_TUNE.lowSelfHpPct;
    return { kind, pct };
  }
  return { kind };
}
