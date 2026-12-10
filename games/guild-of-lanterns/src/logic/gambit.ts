// Reading a gambit without a battle: the condition table picks the character, the action says what to do to it, and
// the battle loop only calls chooseRule.
import { GAMBIT_TUNE } from '../data/tune.ts';
import {
  ACTION_TARGET,
  actionAlwaysExecutable,
  conditionAlwaysHolds,
  pairAllowed,
  type ActionKind,
  type GambitCondition,
  type GambitRule,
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
  casting: boolean; // an enemy is casting or charging an action
  aimTarget: GambitActor | null; // an enemy's current aim; null for allies
}

export interface GambitView {
  self: GambitActor;
  allies: readonly GambitActor[];
  enemies: readonly GambitActor[];
}

const hasTrait = (actor: GambitActor, trait: EnemyTrait): boolean => actor.traits.includes(trait);

// The one character a condition picks, or null when it finds none. The conditions that look at the field only (the
// old "a horde is there") are gone: every condition here names a character.
export function conditionTarget(condition: GambitCondition, view: GambitView): GambitActor | null {
  switch (condition.kind) {
    case 'nearestEnemy':
      return nearestEnemy(view.enemies);
    case 'enemyCountAtLeast':
      return livingEnemies(view.enemies) >= condition.count ? nearestEnemy(view.enemies) : null;
    case 'lowestHpEnemy':
      return lowestHpEnemy(view.enemies);
    case 'healerEnemy':
      return firstMatching(view.enemies, actor => hasTrait(actor, 'healer'));
    case 'flyingEnemy':
      return firstMatching(view.enemies, actor => hasTrait(actor, 'flying'));
    case 'toughEnemy':
      return firstMatching(view.enemies, actor => hasTrait(actor, 'tough'));
    case 'castingEnemy':
      return firstMatching(view.enemies, actor => actor.casting);
    case 'enemyWeakTo':
      return lowestHpWeakTo(view.enemies, condition.element);
    case 'enemyTargetingSelf':
      return firstMatching(view.enemies, actor => actor.aimTarget === view.self);
    case 'enemyTargetingAlly':
      return firstMatching(
        view.enemies,
        actor =>
          actor.aimTarget !== null &&
          actor.aimTarget !== view.self &&
          actor.aimTarget.alive &&
          view.allies.includes(actor.aimTarget),
      );
    case 'allyHpBelow':
      return lowestAllyBelow(view.allies, condition.pct);
    case 'frontAlly':
      return weakestFrontAlly(view.allies);
    case 'selfHpBelow':
      return below(view.self, condition.pct) ? view.self : null;
    case 'alwaysSelf':
      return view.self.alive ? view.self : null;
  }
}

// The chosen action, the one it is aimed at, and the index of the rule that held (0-based). A null index means no
// rule held and the fallback (the plain attack on the nearest enemy) is used.
export interface ChosenAction {
  action: ActionKind;
  target: GambitActor | null;
  rule: number | null;
}

// The first rule whose condition picks a character the action can reach is the character's action this turn. A rule
// whose condition picks no one, or whose chosen one is out of reach, is passed over. A list longer than the slot count
// is cut there: the extra rules are never read. The index is kept so a view can show which numbered rule matched.
export function chooseRule(
  rules: readonly GambitRule[],
  view: GambitView,
  slotLimit = GAMBIT_TUNE.slots,
): ChosenAction {
  const limit = Math.min(rules.length, slotLimit);
  for (let i = 0; i < limit; i++) {
    const rule = rules[i];
    if (!pairAllowed(rule.when.kind, rule.then)) continue;
    const target = conditionTarget(rule.when, view);
    if (!target) continue;
    if (!actionReaches(rule.then, view.self, target)) continue;
    return { action: rule.then, target, rule: i };
  }
  return { action: 'attack', target: nearestEnemy(view.enemies), rule: null };
}

// The action alone, for callers that do not need the target or the rule number.
export function chooseAction(
  rules: readonly GambitRule[],
  view: GambitView,
  slotLimit = GAMBIT_TUNE.slots,
): ActionKind {
  return chooseRule(rules, view, slotLimit).action;
}

// Whether an action can reach the character its condition picked. An ally or the character itself is always in
// touch; the area hit only needs a chosen enemy to fire at, and the two skills that reach past the front row keep
// their own rule.
export function actionReaches(action: ActionKind, self: GambitActor, target: GambitActor): boolean {
  if (ACTION_TARGET[action] !== 'enemy') return true;
  if (!target.alive) return false;
  if (action === 'aoe') return true;
  const forceReach = action === 'assault' || action === 'aimedShot';
  if (forceReach) return !(self.attack === 'melee' && target.airborne);
  return reachHolds(self, target);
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
    case 'enemyCountAtLeast':
      return b.kind === 'enemyCountAtLeast' && a.count === b.count;
    case 'allyHpBelow':
    case 'selfHpBelow':
      return b.kind === a.kind && a.pct === b.pct;
    default:
      return true;
  }
}

// The nearest living enemy: the front row first, in the order the line-up lists them, then the back row.
function nearestEnemy(enemies: readonly GambitActor[]): GambitActor | null {
  let back: GambitActor | null = null;
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    if (enemy.row === 'front') return enemy;
    if (!back) back = enemy;
  }
  return back;
}

// How many enemies are still standing.
function livingEnemies(enemies: readonly GambitActor[]): number {
  let count = 0;
  for (const enemy of enemies) if (enemy.alive) count++;
  return count;
}

// The living enemy with the lowest HP; an equal HP goes to the front row, then to the earlier one in the line-up.
function lowestHpEnemy(enemies: readonly GambitActor[]): GambitActor | null {
  let lowest: GambitActor | null = null;
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    if (!lowest || preferLowerHp(enemy, lowest)) lowest = enemy;
  }
  return lowest;
}

function preferLowerHp(candidate: GambitActor, held: GambitActor): boolean {
  if (candidate.hp !== held.hp) return candidate.hp < held.hp;
  return candidate.row === 'front' && held.row !== 'front';
}

// The first living enemy that matches: the front row first, then the back row, each in line-up order.
function firstMatching(enemies: readonly GambitActor[], matches: (actor: GambitActor) => boolean): GambitActor | null {
  for (const enemy of enemies) if (enemy.alive && enemy.row === 'front' && matches(enemy)) return enemy;
  for (const enemy of enemies) if (enemy.alive && enemy.row !== 'front' && matches(enemy)) return enemy;
  return null;
}

function lowestHpWeakTo(enemies: readonly GambitActor[], element: Element): GambitActor | null {
  let lowest: GambitActor | null = null;
  for (const enemy of enemies) {
    if (!enemy.alive || !elementBeats(element, enemy.element)) continue;
    if (!lowest || preferLowerHp(enemy, lowest)) lowest = enemy;
  }
  return lowest;
}

// The living ally (the character included) whose HP share is lowest and at or below the named share.
function lowestAllyBelow(allies: readonly GambitActor[], pct: number): GambitActor | null {
  let lowest: GambitActor | null = null;
  for (const ally of allies) {
    if (!below(ally, pct)) continue;
    if (!lowest || ally.hp / ally.maxHp < lowest.hp / lowest.maxHp) lowest = ally;
  }
  return lowest;
}

// The living front ally with the lowest HP; an equal HP goes to the earlier one in the line-up.
function weakestFrontAlly(allies: readonly GambitActor[]): GambitActor | null {
  let weakest: GambitActor | null = null;
  for (const ally of allies) {
    if (!ally.alive || ally.row !== 'front') continue;
    if (!weakest || ally.hp < weakest.hp) weakest = ally;
  }
  return weakest;
}

function below(actor: GambitActor, pct: number): boolean {
  return actor.alive && actor.hp <= (actor.maxHp * pct) / 100;
}
