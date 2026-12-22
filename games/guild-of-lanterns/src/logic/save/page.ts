// The page's save shape: the encounter, the level and one rule list per party slot. The shape and the reading of an
// older save stay here, without a page, so a test can read one without localStorage. ui/app/storage.ts writes it.
import { PARTY } from '../../data/classes.ts';
import { DIVE_TUNE } from '../../data/dive.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { ENCOUNTER_IDS } from '../../data/encounters.ts';
import { OMEN_KINDS } from '../../data/omen.ts';
import {
  COMMON_ACTIONS,
  GAMBITS,
  RETREAT_KINDS,
  actionAllowed,
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
  type LogicId,
  type RetreatCondition,
  type RetreatConditionKind,
  type RetreatRule,
} from '../../data/gambits.ts';
import { ALLY_ELEMENTS } from '../../data/elements.ts';
import { SOUND_DEFAULT, type SoundSettings } from '../../data/sfx.ts';
import { GAMBIT_TUNE } from '../../data/tune.ts';
import type { ClassKind, DungeonId, Element, EncounterId, OmenKind } from '../../data/types.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import { migrateSave, type SaveMigration } from './migrate.ts';

export { actionAllowed };

export const SAVE_KEY = 'guild-of-lanterns/gambit-page';
export const SAVE_VERSION = 2;
// The earliest version whose saved shape a step can carry forward. A save from before it starts from the beginning.
export const SAVE_BASE_VERSION = 2;

export const LEVELS = [1, 2, 3, 4, 5] as const;

// 'arena' plays the arena; 'single' keeps the one-encounter trial; a dungeon id starts a dive.
export type PageLocation = DungeonId | 'single' | 'arena';

export interface PageSave {
  v: number;
  dungeon: PageLocation;
  encounter: EncounterId;
  level: number;
  rules: GambitRule[][]; // one list per PARTY slot, each GAMBIT_TUNE.slots long
  fallbacks: ActionKind[]; // each party slot's fixed last row action
  retreat: RetreatRule; // the party's one retreat row
  settings: SoundSettings; // the effects and music volumes, and whether both are muted
  speed: number; // the playback speed the player last picked, one of VIEW_TUNE.speeds
}

export const CONDITION_KINDS: readonly ConditionKind[] = [
  'nearestEnemy',
  'enemyCountAtLeast',
  'lowestHpEnemy',
  'healerEnemy',
  'flyingEnemy',
  'backRowEnemy',
  'toughEnemy',
  'castingEnemy',
  'enemyWeakTo',
  'enemyTargetingSelf',
  'enemyTargetingAlly',
  'allyHpBelow',
  'frontAlly',
  'selfHpBelow',
  'alwaysSelf',
];

export const ACTION_KINDS: readonly ActionKind[] = [
  'attack',
  'aoe',
  'heavyBlow',
  'trip',
  'assault',
  'taunt',
  'aimedShot',
  'doubleShot',
  'interruptShot',
  'slowArrow',
  'fireAttack',
  'waterAttack',
  'windAttack',
  'earthAttack',
  'lightAttack',
  'mend',
  'heal',
  'prayer',
  'purify',
  'guard',
  'coverFront',
  'moveFront',
  'moveBack',
];

// The rule the battle's fallback already uses: an explicit last rule keeps the builder at GAMBIT_TUNE.slots rows
// without changing what a shorter preset does.
const FALLBACK_RULE: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };

function cloneRule(rule: GambitRule): GambitRule {
  switch (rule.when.kind) {
    case 'allyHpBelow':
    case 'selfHpBelow':
      return { when: { kind: rule.when.kind, pct: rule.when.pct }, then: rule.then };
    case 'enemyWeakTo':
      return { when: { kind: rule.when.kind, element: rule.when.element }, then: rule.then };
    case 'enemyCountAtLeast':
      return { when: { kind: rule.when.kind, count: rule.when.count }, then: rule.then };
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

// Every party slot starts on the plain attack in its fixed last row.
export function defaultFallbacks(): ActionKind[] {
  return PARTY.map(() => 'attack');
}

export function parseGambitRule(raw: unknown, classKind: ClassKind): GambitRule | null {
  return parseRule(raw, classKind);
}

type PlainConditionKind = Exclude<ConditionKind, 'allyHpBelow' | 'selfHpBelow' | 'enemyWeakTo' | 'enemyCountAtLeast'>;

function isPlainConditionKind(value: string): value is PlainConditionKind {
  return (
    (CONDITION_KINDS as readonly string[]).includes(value) &&
    value !== 'allyHpBelow' &&
    value !== 'selfHpBelow' &&
    value !== 'enemyWeakTo' &&
    value !== 'enemyCountAtLeast'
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
  if (kind === 'allyHpBelow' || kind === 'selfHpBelow') {
    const pct = rule.when?.pct;
    if (typeof pct !== 'number' || !Number.isFinite(pct)) return null;
    if (!pairAllowed(kind, rule.then)) return null;
    return { when: { kind, pct }, then: rule.then };
  }
  if (kind === 'enemyWeakTo') {
    const element = rule.when?.element;
    if (!isElement(element) || !pairAllowed(kind, rule.then)) return null;
    return { when: { kind, element }, then: rule.then };
  }
  if (kind === 'enemyCountAtLeast') {
    const count = rule.when?.count;
    if (typeof count !== 'number' || !Number.isFinite(count) || count < 1) return null;
    if (!pairAllowed(kind, rule.then)) return null;
    return { when: { kind, count }, then: rule.then };
  }
  if (!isPlainConditionKind(kind)) return null;
  if (!pairAllowed(kind, rule.then)) return null;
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
  return value === 'single' || value === 'arena' || (Object.keys(DUNGEONS) as string[]).includes(value);
}

function dungeonFloors(location: PageLocation): number {
  const id: DungeonId = location === 'single' || location === 'arena' ? 'forest' : location;
  return DUNGEONS[id].floors.length;
}

interface RawRetreat {
  when?: { kind?: unknown; floor?: unknown; pct?: unknown; omen?: unknown };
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
  if (kind === 'allyHpBelow' || kind === 'anyAllyHpBelow' || kind === 'mageMpBelow' || kind === 'carryAtLeast') {
    const pct = condition?.pct;
    if (typeof pct !== 'number' || !Number.isFinite(pct)) return { when: { kind: 'never' } };
    return { when: { kind, pct: Math.max(1, Math.min(100, Math.round(pct))) } };
  }
  if (kind === 'nextFloorOmen') {
    const omen = condition?.omen;
    if (typeof omen !== 'string' || !(OMEN_KINDS as readonly string[]).includes(omen)) {
      return { when: { kind: 'never' } };
    }
    return { when: { kind, omen: omen as OmenKind } };
  }
  return { when: { kind } };
}

export function defaultPageSave(): PageSave {
  return {
    v: SAVE_VERSION,
    dungeon: 'arena',
    encounter: 'field',
    level: 1,
    rules: defaultRules(),
    fallbacks: defaultFallbacks(),
    retreat: { when: { kind: 'never' } },
    settings: { ...SOUND_DEFAULT },
    speed: 1,
  };
}

function volume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function sanitizeSettings(raw: unknown): SoundSettings {
  if (!raw || typeof raw !== 'object') return { ...SOUND_DEFAULT };
  const value = raw as { sfx?: unknown; bgm?: unknown; muted?: unknown };
  return {
    sfx: volume(value.sfx, SOUND_DEFAULT.sfx),
    bgm: volume(value.bgm, SOUND_DEFAULT.bgm),
    muted: value.muted === true,
  };
}

function sanitizeSpeed(raw: unknown): number {
  return typeof raw === 'number' && (VIEW_TUNE.speeds as readonly number[]).includes(raw) ? raw : 1;
}

// One step for each version: the function under key n turns the stored shape at version n into the shape at n+1. A
// ticket that changes the saved shape raises SAVE_VERSION and adds its step here at the same time.
export type PageSaveMigration = SaveMigration<PageSave>;
export const SAVE_MIGRATIONS: Record<number, PageSaveMigration> = {};

// The save as the page reads it: older saves are carried forward to the current shape, and fields the save does not
// have fall back to the starting values. A save before the base version or with a missing step starts from the
// beginning, as the guild's does.
export function readPageSave(data: PageSave, raw: unknown = null): PageSave {
  return readPageSaveVersion(data, raw, SAVE_VERSION, SAVE_MIGRATIONS);
}

// The save as the page reads it at a given version. A save with no stored value is the defaults the store built. A
// stored save runs every step from its version to `version` first, then the current readers fill every missing field.
export function readPageSaveVersion(
  data: PageSave,
  raw: unknown,
  version: number,
  migrations: Readonly<Record<number, PageSaveMigration>> = SAVE_MIGRATIONS,
): PageSave {
  let saved = data;
  if (raw !== null) {
    const migrated = migrateSave<PageSave>(raw, version, SAVE_BASE_VERSION, migrations);
    if (migrated === null) return defaultPageSave();
    saved = migrated;
  }
  return readCurrentPageSave(saved);
}

function readCurrentPageSave(data: PageSave): PageSave {
  if (!data || typeof data !== 'object') return defaultPageSave();
  const dungeon = isLocation(String(data.dungeon)) ? (data.dungeon as PageLocation) : 'arena';
  const encounter = isEncounter(String(data.encounter)) ? (data.encounter as EncounterId) : 'field';
  const level = LEVELS.includes(data.level as (typeof LEVELS)[number]) ? data.level : 1;
  return {
    v: SAVE_VERSION,
    dungeon,
    encounter,
    level,
    rules: sanitizeRules(data.rules),
    fallbacks: sanitizeFallbacks(data.fallbacks),
    retreat: sanitizeRetreat(data.retreat, dungeon),
    settings: sanitizeSettings(data.settings),
    speed: sanitizeSpeed(data.speed),
  };
}

// The fixed last row's action for each slot: only a common action may stand there, and a missing one attacks.
function sanitizeFallbacks(raw: unknown): ActionKind[] {
  const list = Array.isArray(raw) ? raw : [];
  return PARTY.map((_, at) => {
    const value = list[at];
    return isActionKind(value) && COMMON_ACTIONS.includes(value) ? value : 'attack';
  });
}

// The shape written to the store: always the current version.
export function pageSaveShape(data: PageSave): PageSave {
  return { ...data, v: SAVE_VERSION };
}

// The builder's condition factory: a valued condition keeps the value it had, or starts at its default.
export function makeCondition(kind: ConditionKind, previous: GambitCondition): GambitCondition {
  if (kind === 'allyHpBelow') {
    const pct = previous.kind === 'allyHpBelow' ? previous.pct : GAMBIT_TUNE.lowAllyHpPct;
    return { kind, pct };
  }
  if (kind === 'selfHpBelow') {
    const pct = previous.kind === 'selfHpBelow' ? previous.pct : GAMBIT_TUNE.lowSelfHpPct;
    return { kind, pct };
  }
  if (kind === 'enemyWeakTo') {
    const element = previous.kind === 'enemyWeakTo' ? previous.element : 'fire';
    return { kind, element };
  }
  if (kind === 'enemyCountAtLeast') {
    const count = previous.kind === 'enemyCountAtLeast' ? previous.count : GAMBIT_TUNE.enemyCountDefault;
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
    case 'anyAllyHpBelow':
      return {
        kind,
        pct: previous.kind === 'anyAllyHpBelow' ? previous.pct : DIVE_TUNE.defaultRetreatAnyHpPct,
      };
    case 'mageMpBelow':
      return {
        kind,
        pct: previous.kind === 'mageMpBelow' ? previous.pct : DIVE_TUNE.defaultRetreatMpPct,
      };
    case 'carryAtLeast':
      return {
        kind,
        pct: previous.kind === 'carryAtLeast' ? previous.pct : DIVE_TUNE.defaultRetreatCarryPct,
      };
    case 'nextFloorOmen':
      return {
        kind,
        omen: previous.kind === 'nextFloorOmen' ? previous.omen : DIVE_TUNE.defaultRetreatOmen,
      };
    case 'never':
    case 'allyFell':
      return { kind };
  }
}
