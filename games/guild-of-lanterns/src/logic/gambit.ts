// Reading a gambit without a battle: the condition table lives here, so the battle loop only calls chooseAction.
import { GAMBIT_TUNE } from '../data/tune.ts';
import {
  actionAlwaysExecutable,
  conditionAlwaysHolds,
  type GambitCondition,
  type GambitRule,
  type ActionKind,
} from '../data/gambits.ts';
import type { AttackKind, ClassKind, Element, EnemyTrait, Row } from '../data/types.ts';
import { elementBeats } from './elements.ts';
import { reachHolds } from './reach.ts';

// What a condition may look at. The battle's own character object has these fields.
export interface GambitActor {
  classKind: ClassKind | null; // allies only
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  spirit: number;
  maxSpirit: number;
  alive: boolean;
  row: Row;
  traits: readonly EnemyTrait[];
  element: Element | null;
  attack: AttackKind;
  reach: number; // how far its normal attack reaches, counted by ROW_REACH
  airborne: boolean; // a flying enemy is out of a melee's reach while it is up
  targeted: boolean; // an enemy aimed at this character since its last action
  casting: boolean; // an enemy is casting or charging an action
}

export interface GambitView {
  self: GambitActor;
  allies: readonly GambitActor[];
  enemies: readonly GambitActor[];
}

const hasTrait = (actor: GambitActor, trait: EnemyTrait): boolean => actor.traits.includes(trait);

export function conditionHolds(condition: GambitCondition, view: GambitView, hordeCount: number): boolean {
  switch (condition.kind) {
    case 'enemyExists':
      return anyAlive(view.enemies);
    case 'flyingExists':
      return anyTrait(view.enemies, 'flying');
    case 'healerExists':
      return anyTrait(view.enemies, 'healer');
    case 'toughExists':
      return anyTrait(view.enemies, 'tough');
    case 'hordeExists':
      return countAlive(view.enemies) >= hordeCount;
    case 'enemyWeakTo':
      return anyWeakTo(view.enemies, condition.element);
    case 'allyHpBelow':
      return anyBelow(view.allies, condition.pct);
    case 'selfHpBelow':
      return below(view.self, condition.pct);
    case 'frontAlliesAtMost':
      return countLivingFront(view.allies) <= condition.count;
    case 'selfInFront':
      return view.self.alive && view.self.row === 'front';
    case 'noReachableEnemy':
      return !anyReachable(view.self, view.enemies);
    case 'allyTargeted':
      return anyTargeted(view.allies);
    case 'castingExists':
      return anyCasting(view.enemies);
    case 'selfResourceAtLeast':
      return resourceAtLeast(view.self, condition.pct);
  }
}

// The chosen action and the index of the rule that held (0-based). A null index means no rule held and the
// fallback (the nearest enemy) is used.
export interface ChosenAction {
  action: ActionKind;
  rule: number | null;
}

// The first rule that holds is the character's action this turn; the fallback is the nearest enemy. A list longer
// than the slot count is cut there: the extra rules are never read. The index is kept so a view can show which
// numbered rule matched.
export function chooseRule(
  rules: readonly GambitRule[],
  view: GambitView,
  hordeCount: number,
  slotLimit = GAMBIT_TUNE.slots,
): ChosenAction {
  const limit = Math.min(rules.length, slotLimit);
  for (let i = 0; i < limit; i++) {
    const rule = rules[i];
    if (conditionHolds(rule.when, view, hordeCount)) return { action: rule.then, rule: i };
  }
  return { action: 'attackNearest', rule: null };
}

// The action alone, for callers that do not need the rule number.
export function chooseAction(rules: readonly GambitRule[], view: GambitView, hordeCount: number): ActionKind {
  return chooseRule(rules, view, hordeCount).action;
}

// Why a rule can never be read. The line is 1-based, as the builder numbers the rows.
export type DeadRuleReason =
  | { kind: 'blockedByAlways'; line: number } // a line above always holds and always runs
  | { kind: 'sameAsAbove'; line: number }; // the same condition and action are already above

// The rows that can never be read, aligned with the rule list. A rule under a condition that always holds and an
// action that always runs is never reached; so is a rule whose condition and action repeat one above it.
export function deadRules(rules: readonly GambitRule[], classKind: ClassKind): ReadonlyArray<DeadRuleReason | null> {
  const out: (DeadRuleReason | null)[] = [];
  let stoppedAt = 0; // 1-based line of the first rule that always holds and always runs
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    let reason: DeadRuleReason | null = null;
    if (stoppedAt > 0) {
      reason = { kind: 'blockedByAlways', line: stoppedAt };
    } else {
      for (let above = 0; above < i; above++) {
        if (sameRule(rules[above], rule)) {
          reason = { kind: 'sameAsAbove', line: above + 1 };
          break;
        }
      }
    }
    out.push(reason);
    if (stoppedAt === 0 && conditionAlwaysHolds(rule.when) && actionAlwaysExecutable(classKind, rule.then)) {
      stoppedAt = i + 1;
    }
  }
  return out;
}

function sameRule(a: GambitRule, b: GambitRule): boolean {
  return a.then === b.then && sameCondition(a.when, b.when);
}

function sameCondition(a: GambitCondition, b: GambitCondition): boolean {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'enemyWeakTo':
      return b.kind === 'enemyWeakTo' && a.element === b.element;
    case 'allyHpBelow':
    case 'selfHpBelow':
    case 'selfResourceAtLeast':
      return b.kind === a.kind && a.pct === b.pct;
    case 'frontAlliesAtMost':
      return b.kind === 'frontAlliesAtMost' && a.count === b.count;
    default:
      return true;
  }
}

function anyAlive(actors: readonly GambitActor[]): boolean {
  for (const actor of actors) if (actor.alive) return true;
  return false;
}

function countAlive(actors: readonly GambitActor[]): number {
  let count = 0;
  for (const actor of actors) if (actor.alive) count++;
  return count;
}

function anyTrait(actors: readonly GambitActor[], trait: EnemyTrait): boolean {
  for (const actor of actors) if (actor.alive && hasTrait(actor, trait)) return true;
  return false;
}

function anyWeakTo(actors: readonly GambitActor[], element: Element): boolean {
  for (const actor of actors) if (actor.alive && elementBeats(element, actor.element)) return true;
  return false;
}

function anyTargeted(actors: readonly GambitActor[]): boolean {
  for (const actor of actors) if (actor.alive && actor.targeted) return true;
  return false;
}

function anyCasting(actors: readonly GambitActor[]): boolean {
  for (const actor of actors) if (actor.alive && actor.casting) return true;
  return false;
}

// The mage's pool is MP; the swordsman's and the archer's is spirit. A character with no pool never holds.
function resourceAtLeast(actor: GambitActor, pct: number): boolean {
  if (!actor.alive) return false;
  const value = actor.classKind === 'mage' ? actor.mp : actor.spirit;
  const max = actor.classKind === 'mage' ? actor.maxMp : actor.maxSpirit;
  return max > 0 && value * 100 >= max * pct;
}

function below(actor: GambitActor, pct: number): boolean {
  return actor.alive && actor.hp <= (actor.maxHp * pct) / 100;
}

function anyBelow(actors: readonly GambitActor[], pct: number): boolean {
  for (const actor of actors) if (below(actor, pct)) return true;
  return false;
}

function countLivingFront(actors: readonly GambitActor[]): number {
  let count = 0;
  for (const actor of actors) if (actor.alive && actor.row === 'front') count++;
  return count;
}

function anyReachable(self: GambitActor, targets: readonly GambitActor[]): boolean {
  for (const target of targets) if (target.alive && reachHolds(self, target)) return true;
  return false;
}
