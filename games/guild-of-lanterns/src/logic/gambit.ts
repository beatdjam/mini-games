// Reading a gambit without a battle: the condition table picks the character, the action says what to do to it, and
// the battle loop only calls chooseRule.
import { CLASSES } from '../data/classes.ts';
import { CLASS_TUNE, GAMBIT_TUNE } from '../data/tune.ts';
import {
  ACTION_COST,
  ACTION_TARGET,
  actionAffordable,
  actionAllowed,
  actionAlwaysExecutable,
  conditionAlwaysHolds,
  pairAllowed,
  type ActionKind,
  type GambitCondition,
  type GambitRule,
} from '../data/gambits.ts';
import type { AttackKind, ClassKind, Element, EnemyTrait, Row } from '../data/types.ts';
import { elementBeats } from './elements.ts';
import { actionReaches as reachActionReaches, type ReachActor } from './reach.ts';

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
  aimStep: number; // the battle step an enemy last took its aim on; 0 before its first action
  actedStep: number; // the battle step an ally last acted on; 0 before its first action
}

export interface GambitView {
  self: GambitActor;
  allies: readonly GambitActor[];
  enemies: readonly GambitActor[];
}

const hasTrait = (actor: GambitActor, trait: EnemyTrait): boolean => actor.traits.includes(trait);

// The enemies an action can reach. An action aimed at an ally or the character itself leaves the list alone; the
// enemy selectors only pair with enemy actions.
function enemyPool(action: ActionKind | null, view: GambitView): readonly GambitActor[] {
  if (action === null || ACTION_TARGET[action] !== 'enemy') return view.enemies;
  return view.enemies.filter(enemy => actionReaches(action, view.self, enemy));
}

// The one character a condition picks, or null when it finds none. The conditions that look at the field only (the
// old "a horde is there") are gone: every condition here names a character. A condition that names an enemy picks
// only among the enemies the row's action reaches, so an unreachable pick passes the row over instead of wasting it.
export function conditionTarget(
  condition: GambitCondition,
  view: GambitView,
  action: ActionKind | null = null,
): GambitActor | null {
  const enemies = enemyPool(action, view);
  switch (condition.kind) {
    case 'nearestEnemy':
      return nearestEnemy(enemies);
    case 'enemyCountAtLeast':
      return livingEnemies(view.enemies) >= condition.count ? nearestEnemy(enemies) : null;
    case 'lowestHpEnemy':
      return lowestHpEnemy(enemies);
    case 'healerEnemy':
      return firstMatching(enemies, actor => hasTrait(actor, 'healer'));
    case 'flyingEnemy':
      return firstMatching(enemies, actor => hasTrait(actor, 'flying'));
    case 'backRowEnemy':
      return firstMatching(enemies, actor => actor.row === 'back');
    case 'toughEnemy':
      return firstMatching(enemies, actor => hasTrait(actor, 'tough'));
    case 'castingEnemy':
      return firstMatching(enemies, actor => actor.casting);
    case 'enemyWeakTo':
      return lowestHpWeakTo(enemies, condition.element);
    // The allies act before the enemies in a step, so an aim taken on the step of the last action came after it.
    case 'enemyTargetingSelf':
      return firstMatching(enemies, actor => actor.aimTarget === view.self && actor.aimStep >= view.self.actedStep);
    case 'enemyTargetingAlly':
      return firstMatching(
        enemies,
        actor =>
          actor.aimTarget !== null &&
          actor.aimTarget !== view.self &&
          actor.aimStep >= view.self.actedStep &&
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
// rule held and the fixed last row ("otherwise -> the member's fallback action") is used.
export interface ChosenAction {
  action: ActionKind;
  target: GambitActor | null;
  rule: number | null;
}

// Why the rule reader passed over one row on a turn. The battle keeps these for the loss reasons; other callers leave
// the trace out.
export interface RuleSkip {
  rule: number;
  action: ActionKind;
  reason: 'cost' | 'noTarget' | 'unreachable';
  pool?: 'mp' | 'spirit';
  need?: number;
  have?: number;
}

// The first rule whose condition picks a character the action can reach is the character's action this turn. A rule
// whose condition picks no one, whose chosen one is out of reach, or whose cost the character cannot pay is passed
// over. A list longer than the slot count is cut there: the extra rules are never read. The index is kept so a view
// can show which numbered rule matched.
export function chooseRule(
  rules: readonly GambitRule[],
  view: GambitView,
  slotLimit = GAMBIT_TUNE.slots,
  fallback: ActionKind = 'attack',
  skips?: RuleSkip[],
): ChosenAction {
  const limit = Math.min(rules.length, slotLimit);
  for (let i = 0; i < limit; i++) {
    const rule = rules[i];
    if (!pairAllowed(rule.when.kind, rule.then)) continue;
    // A class skill the character cannot run stays as it was (the battle falls back); a skill of its own class that
    // it cannot pay for is passed over, so the rows below can act instead.
    const ownSkill = view.self.classKind !== null && actionAllowed(view.self.classKind, rule.then);
    if (ownSkill && !actionAffordable(rule.then, view.self)) {
      if (skips) {
        const cost = ACTION_COST[rule.then];
        const pool = cost?.pool;
        skips.push({
          rule: i,
          action: rule.then,
          reason: 'cost',
          ...(pool ? { pool } : {}),
          ...(cost ? { need: cost.amount } : {}),
          ...(pool ? { have: view.self[pool] } : {}),
        });
      }
      continue;
    }
    const target = conditionTarget(rule.when, view, rule.then);
    if (!target) {
      if (skips) skips.push({ rule: i, action: rule.then, reason: 'noTarget' });
      continue;
    }
    if (!actionReaches(rule.then, view.self, target)) {
      if (skips) skips.push({ rule: i, action: rule.then, reason: 'unreachable' });
      continue;
    }
    return { action: rule.then, target, rule: i };
  }
  return fallbackChoice(fallback, view);
}

// The fixed last row: its condition is the nearest enemy the action reaches, or the character itself. It is not one of
// the numbered rules, so a null index says the last row moved.
export function fallbackChoice(action: ActionKind, view: GambitView): ChosenAction {
  const target = ACTION_TARGET[action] === 'enemy' ? nearestEnemy(enemyPool(action, view)) : view.self;
  return { action, target, rule: null };
}

// The condition the fixed last row carries, for the builder to point the reach arrow the same way.
export function fallbackCondition(action: ActionKind): GambitCondition {
  return ACTION_TARGET[action] === 'enemy' ? { kind: 'nearestEnemy' } : { kind: 'alwaysSelf' };
}

// The action alone, for callers that do not need the target or the rule number.
export function chooseAction(
  rules: readonly GambitRule[],
  view: GambitView,
  slotLimit = GAMBIT_TUNE.slots,
  fallback: ActionKind = 'attack',
): ActionKind {
  return chooseRule(rules, view, slotLimit, fallback).action;
}

// Whether an action can reach the character its condition picked. An ally or the character itself is always in
// touch; the check for an enemy is the battle's own, so the builder, the rule reading and the hit agree.
export function actionReaches(action: ActionKind, self: GambitActor, target: GambitActor): boolean {
  if (ACTION_TARGET[action] !== 'enemy') return true;
  if (!target.alive) return false;
  return reachActionReaches(self, target, action);
}

// Why a rule can never be read. The line is 1-based, as the builder numbers the rows.
export type DeadRuleReason =
  | { kind: 'blockedByAlways'; line: number } // a line above always holds and always runs
  | { kind: 'sameAsAbove'; line: number }; // the same condition and action are already above

// The rows that can never be read, aligned with the rule list. A rule under a condition that always picks a character
// the action can reach is never reached; so is a rule whose condition and action repeat one above it. A nearest-enemy
// condition stops the rows below only when the class's attack reaches every enemy, so a melee does not stop at a row
// that a flying enemy can make it pass over.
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
    if (stoppedAt === 0 && stopsReading(classKind, rule)) stoppedAt = i + 1;
  }
  return out;
}

// Whether the row always holds and always runs, so the rows below it are never read.
function stopsReading(classKind: ClassKind, rule: GambitRule): boolean {
  if (!actionAlwaysExecutable(classKind, rule.then)) return false;
  if (conditionAlwaysHolds(rule.when)) return true;
  if (rule.when.kind !== 'nearestEnemy') return false;
  return actionReachesEveryEnemy(classKind, rule.then);
}

// Whether an action reaches an enemy in either row, down or up. A ranged attack does; a melee misses an airborne one,
// except for the actions that pick any enemy (the area hit, the trip and the interrupting shot).
function actionReachesEveryEnemy(classKind: ClassKind, action: ActionKind): boolean {
  const attack = CLASSES[classKind].attack;
  const reach = CLASS_TUNE[classKind].reach;
  for (const selfRow of ['front', 'back'] as const) {
    const self: ReachActor = { row: selfRow, reach, attack, airborne: false };
    for (const enemyRow of ['front', 'back'] as const) {
      for (const airborne of [false, true]) {
        if (!reachActionReaches(self, { row: enemyRow, reach: 0, attack: 'melee', airborne }, action)) return false;
      }
    }
  }
  return true;
}

export function sameRule(a: GambitRule, b: GambitRule): boolean {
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
