// Reading a gambit without a battle: the condition table lives here, so the battle loop only calls chooseAction.
import { GAMBIT_TUNE } from '../data/tune.ts';
import type { GambitCondition, GambitRule, ActionKind } from '../data/gambits.ts';
import type { EnemyTrait, Row } from '../data/types.ts';

// What a condition may look at. The battle's own character object has these fields.
export interface GambitActor {
  hp: number;
  maxHp: number;
  alive: boolean;
  row: Row;
  traits: readonly EnemyTrait[];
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
    case 'allyHpBelow':
      return anyBelow(view.allies, condition.pct);
    case 'selfHpBelow':
      return below(view.self, condition.pct);
  }
}

// The first rule that holds is the character's action this turn; the fallback is the nearest enemy. A list longer
// than GAMBIT_TUNE.slots is cut at the slot count: the extra rules are never read.
export function chooseAction(rules: readonly GambitRule[], view: GambitView, hordeCount: number): ActionKind {
  const limit = Math.min(rules.length, GAMBIT_TUNE.slots);
  for (let i = 0; i < limit; i++) {
    const rule = rules[i];
    if (conditionHolds(rule.when, view, hordeCount)) return rule.then;
  }
  return 'attackNearest';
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

function below(actor: GambitActor, pct: number): boolean {
  return actor.alive && actor.hp <= (actor.maxHp * pct) / 100;
}

function anyBelow(actors: readonly GambitActor[], pct: number): boolean {
  for (const actor of actors) if (below(actor, pct)) return true;
  return false;
}
