// The page's save: the encounter, the level and one rule list per party slot. It uses the engine's store, so a save
// from an older version still opens with the fields that are there.
import { loadStore, saveStore } from '@engine/core/index.ts';
import { PARTY } from '../data/classes.ts';
import { DIVE_TUNE } from '../data/dive.ts';
import { DUNGEONS } from '../data/dungeons.ts';
import { ENCOUNTER_IDS } from '../data/encounters.ts';
import {
  GAMBITS,
  RETREAT_KINDS,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
  type LogicId,
  type RetreatCondition,
  type RetreatConditionKind,
  type RetreatRule,
} from '../data/gambits.ts';
import { ALLY_ELEMENTS } from '../data/elements.ts';
import { GAMBIT_TUNE } from '../data/tune.ts';
import { elementOfAction } from '../logic/elements.ts';
import type { ClassKind, DungeonId, Element, EncounterId } from '../data/types.ts';

export const SAVE_KEY = 'guild-of-lanterns/gambit-page';
const SAVE_VERSION = 1;

export const LEVELS = [1, 2, 3, 4, 5] as const;

// 'single' keeps the one-encounter trial; a dungeon id starts a dive.
export type PageLocation = DungeonId | 'single';

export interface PageSave {
  v: number;
  dungeon: PageLocation;
  encounter: EncounterId;
  level: number;
  rules: GambitRule[][]; // one list per PARTY slot, each GAMBIT_TUNE.slots long
  retreat: RetreatRule; // the party's one retreat row
}

export const CONDITION_KINDS: readonly ConditionKind[] = [
  'enemyExists',
  'flyingExists',
  'healerExists',
  'toughExists',
  'hordeExists',
  'enemyWeakTo',
  'allyHpBelow',
  'selfHpBelow',
  'frontAlliesAtMost',
  'selfInFront',
  'noReachableEnemy',
  'allyTargeted',
  'selfResourceAtLeast',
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
  'coverFront',
  'taunt',
  'heavyBlow',
  'aimedShot',
  'doubleShot',
  'fireAttack',
  'waterAttack',
  'windAttack',
  'earthAttack',
  'lightAttack',
  'mend',
];

// The rule the battle's fallback already uses: an explicit last rule keeps the builder at GAMBIT_TUNE.slots rows
// without changing what a shorter preset does.
const FALLBACK_RULE: GambitRule = { when: { kind: 'enemyExists' }, then: 'attackNearest' };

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
  // The mage carries the area hit, the elemental skills and the small heal; the swordsman taunts, hits hard and
  // covers; the archer aims and doubles. Another class never sees those actions.
  if (action === 'aoe' || action === 'mend' || elementOfAction(action) !== null) return classKind === 'mage';
  if (action === 'coverFront' || action === 'taunt' || action === 'heavyBlow') return classKind === 'swordsman';
  if (action === 'aimedShot' || action === 'doubleShot') return classKind === 'archer';
  return true;
}

type PlainConditionKind = Exclude<
  ConditionKind,
  'allyHpBelow' | 'selfHpBelow' | 'selfResourceAtLeast' | 'frontAlliesAtMost' | 'enemyWeakTo'
>;

function isPlainConditionKind(value: string): value is PlainConditionKind {
  return (
    (CONDITION_KINDS as readonly string[]).includes(value) &&
    value !== 'allyHpBelow' &&
    value !== 'selfHpBelow' &&
    value !== 'selfResourceAtLeast' &&
    value !== 'frontAlliesAtMost' &&
    value !== 'enemyWeakTo'
  );
}

function isElement(value: unknown): value is Element {
  return typeof value === 'string' && (ALLY_ELEMENTS as readonly string[]).includes(value);
}

function isActionKind(value: unknown): value is ActionKind {
  return typeof value === 'string' && (ACTION_KINDS as readonly string[]).includes(value);
}

interface RawRule {
  when?: { kind?: unknown; pct?: unknown; count?: unknown; element?: unknown };
  then?: unknown;
}

function parseRule(raw: unknown, classKind: ClassKind): GambitRule | null {
  if (!raw || typeof raw !== 'object') return null;
  const rule = raw as RawRule;
  const kind = rule.when?.kind;
  if (typeof kind !== 'string') return null;
  if (!isActionKind(rule.then) || !actionAllowed(classKind, rule.then)) return null;
  if (kind === 'allyHpBelow' || kind === 'selfHpBelow' || kind === 'selfResourceAtLeast') {
    const pct = rule.when?.pct;
    if (typeof pct !== 'number' || !Number.isFinite(pct)) return null;
    return { when: { kind, pct }, then: rule.then };
  }
  if (kind === 'enemyWeakTo') {
    const element = rule.when?.element;
    if (!isElement(element)) return null;
    return { when: { kind, element }, then: rule.then };
  }
  if (kind === 'frontAlliesAtMost') {
    const count = rule.when?.count;
    if (typeof count !== 'number' || !Number.isFinite(count)) return null;
    return { when: { kind, count: Math.max(0, Math.min(PARTY.length, Math.round(count))) }, then: rule.then };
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

function isLocation(value: string): value is PageLocation {
  return value === 'single' || (Object.keys(DUNGEONS) as string[]).includes(value);
}

function dungeonFloors(location: PageLocation): number {
  const id: DungeonId = location === 'single' ? 'forest' : location;
  return DUNGEONS[id].floors.length;
}

interface RawRetreat {
  when?: { kind?: unknown; floor?: unknown; pct?: unknown };
}

function isRetreatKind(value: string): value is RetreatConditionKind {
  return (RETREAT_KINDS as readonly string[]).includes(value);
}

function sanitizeRetreat(raw: unknown, location: PageLocation): RetreatRule {
  if (!raw || typeof raw !== 'object') return { when: { kind: 'never' } };
  const kind = (raw as RawRetreat).when?.kind;
  if (typeof kind !== 'string' || !isRetreatKind(kind)) return { when: { kind: 'never' } };
  const condition = (raw as RawRetreat).when;
  const maxFloor = dungeonFloors(location);
  if (kind === 'reachedFloor') {
    const floor = condition?.floor;
    if (typeof floor !== 'number' || !Number.isFinite(floor)) return { when: { kind: 'never' } };
    return { when: { kind, floor: Math.max(1, Math.min(maxFloor, Math.round(floor))) } };
  }
  if (kind === 'allyHpBelow' || kind === 'mageMpBelow') {
    const pct = condition?.pct;
    if (typeof pct !== 'number' || !Number.isFinite(pct)) return { when: { kind: 'never' } };
    return { when: { kind, pct: Math.max(1, Math.min(100, Math.round(pct))) } };
  }
  return { when: { kind } };
}

function defaultSave(): PageSave {
  return {
    v: SAVE_VERSION,
    dungeon: 'forest',
    encounter: 'field',
    level: 1,
    rules: defaultRules(),
    retreat: { when: { kind: 'never' } },
  };
}

export function loadPageSave(): PageSave {
  const { data } = loadStore<PageSave>(SAVE_KEY, defaultSave);
  const dungeon = isLocation(String(data.dungeon)) ? (data.dungeon as PageLocation) : 'forest';
  const encounter = isEncounter(String(data.encounter)) ? (data.encounter as EncounterId) : 'field';
  const level = LEVELS.includes(data.level as (typeof LEVELS)[number]) ? data.level : 1;
  return {
    v: SAVE_VERSION,
    dungeon,
    encounter,
    level,
    rules: sanitizeRules(data.rules),
    retreat: sanitizeRetreat(data.retreat, dungeon),
  };
}

export function writePageSave(data: PageSave): void {
  saveStore(SAVE_KEY, { ...data, v: SAVE_VERSION });
}

// The builder's condition factory: a valued condition keeps the value it had, or starts at its default.
export function makeCondition(kind: ConditionKind, previous: GambitCondition): GambitCondition {
  if (kind === 'allyHpBelow' || kind === 'selfHpBelow') {
    const pct =
      previous.kind === 'allyHpBelow' || previous.kind === 'selfHpBelow' ? previous.pct : GAMBIT_TUNE.lowSelfHpPct;
    return { kind, pct };
  }
  if (kind === 'selfResourceAtLeast') {
    const pct = previous.kind === 'selfResourceAtLeast' ? previous.pct : GAMBIT_TUNE.selfResourcePctDefault;
    return { kind, pct };
  }
  if (kind === 'enemyWeakTo') {
    const element = previous.kind === 'enemyWeakTo' ? previous.element : 'fire';
    return { kind, element };
  }
  if (kind === 'frontAlliesAtMost') {
    const count = previous.kind === 'frontAlliesAtMost' ? previous.count : GAMBIT_TUNE.frontAlliesDefaultCount;
    return { kind, count };
  }
  return { kind };
}

// The retreat row's condition factory: a floor or share keeps the value it had, or starts at its default.
export function makeRetreatCondition(
  kind: RetreatConditionKind,
  previous: RetreatCondition,
  maxFloor: number,
): RetreatCondition {
  switch (kind) {
    case 'reachedFloor':
      return {
        kind,
        floor: previous.kind === 'reachedFloor' ? previous.floor : Math.min(DIVE_TUNE.defaultRetreatFloor, maxFloor),
      };
    case 'allyHpBelow':
      return {
        kind,
        pct: previous.kind === 'allyHpBelow' ? previous.pct : DIVE_TUNE.defaultRetreatHpPct,
      };
    case 'mageMpBelow':
      return {
        kind,
        pct: previous.kind === 'mageMpBelow' ? previous.pct : DIVE_TUNE.defaultRetreatMpPct,
      };
    case 'never':
    case 'allyFell':
      return { kind };
  }
}
