// One fixed step of a battle, and the run of a whole one. The order is the order the loop always had: flying, the
// timers, the rows, the allies' gauges and actions, the enemies' gauges and actions, then the end checks.
import { equipmentEffectMul } from '../../data/equipment.ts';
import { SLOW_TUNE, type BattleTune } from '../../data/tune.ts';
import { ACTION_TARGET, type ActionKind } from '../../data/gambits.ts';
import { allyAct } from './ally.ts';
import { createBattle } from './create.ts';
import { checkForestLordSummon, enemyAct, resolveCast } from './enemy.ts';
import { unusedRulesOf } from './report.ts';
import { anyAlive, hasTrait, hpRatio, settleRows } from './rows.ts';
import type {
  BattleEvent,
  BattleHistory,
  BattleHistoryEvent,
  BattleOptions,
  BattleOutcome,
  BattleResult,
  BattleRun,
  Combatant,
  RemainingEnemy,
} from './types.ts';
import type { RuleSkip } from '../gambit.ts';

export function stepBattle(run: BattleRun): void {
  if (run.done) return;
  const tune = run.tune;
  run.events.length = 0;
  run.steps++;
  const stepAt = run.steps * tune.dt;
  const wasAlive = run.allies.map(ally => ally.alive);
  updateFlying(run.enemies, tune);
  tickTimers(run.allies, tune.dt);
  tickTimers(run.enemies, tune.dt);
  settleRows(run);
  for (let at = 0; at < run.allies.length; at++) {
    const ally = run.allies[at]!;
    if (!ally.alive) continue;
    fillGauge(ally, tune);
    if (ally.gauge >= tune.gaugeMax) {
      ally.gauge = 0;
      ally.guarding = false;
      ally.covering = false;
      ally.coverTargetId = null;
      const firstEvent = run.events.length;
      const skips: RuleSkip[] = [];
      allyAct(ally, run.allies, run.enemies, tune, run.crit, run.rng, run.events, run.slotLimit, skips);
      ally.actedStep = run.steps;
      if (!(ally.id in run.history.firstActionAt)) run.history.firstActionAt[ally.id] = stepAt;
      for (const skip of skips) {
        run.history.skips.push({ at: stepAt, allyId: ally.id, allyIndex: at, ...skip });
      }
      for (let index = firstEvent; index < run.events.length; index++) {
        recordAllyEvent(run, at, run.events[index]!);
      }
      // A cover lasts until the character's next action; a taunt runs out on its own timer.
      settleRows(run);
      checkForestLordSummon(run);
    }
  }
  for (const enemy of run.enemies) {
    if (!enemy.alive) continue;
    // The gauge keeps filling under a cast, so a caster that is left alone keeps its old rhythm.
    fillGauge(enemy, tune);
    if (enemy.casting) {
      enemy.castRemain -= tune.dt;
      if (enemy.castRemain <= 0) {
        resolveCast(enemy, run.enemies, run.allies, tune, run.crit, run.rng, run.events);
        enemy.aimStep = run.steps;
        settleRows(run);
      }
      continue;
    }
    if (enemy.gauge >= tune.gaugeMax) {
      enemy.gauge = 0;
      enemy.guarding = false;
      enemy.covering = false;
      enemyAct(enemy, run.enemies, run.allies, tune, run.crit, run.rng, run.events);
      enemy.aimStep = run.steps;
      settleRows(run);
    }
  }
  recordHistory(run, stepAt);
  if (!run.firstFallen) {
    for (let at = 0; at < run.allies.length; at++) {
      const ally = run.allies[at]!;
      if (!wasAlive[at] || ally.alive) continue;
      run.firstFallen = { id: ally.id, row: ally.row, at: run.steps * tune.dt };
      break;
    }
  }
  if (!anyAlive(run.allies) || !anyAlive(run.enemies) || run.steps * tune.dt >= tune.maxSec) run.done = true;
}

// Keep this step's events with the time and the actor's kind, so a finished battle can name what caused its loss.
// It copies only what the report reads and never touches the battle's state or stream.
function recordHistory(run: BattleRun, at: number): void {
  for (const event of run.events) {
    const ally = run.allies.find(item => item.id === event.actorId);
    const enemy = ally ? undefined : run.enemies.find(item => item.id === event.actorId);
    const entry: BattleHistoryEvent = {
      at,
      actorId: event.actorId,
      actorSide: ally ? 'ally' : 'enemy',
      actorClass: ally?.classKind ?? null,
      actorEnemy: enemy?.enemyKind ?? null,
      action: event.action,
      rule: event.rule,
      targets: event.targets.map(target => ({ ...target })),
    };
    if (event.move) entry.move = event.move;
    if (event.overHeal !== undefined) entry.overHeal = event.overHeal;
    if (event.healTargetId !== undefined) entry.healTargetId = event.healTargetId;
    run.history.events.push(entry);
  }
}

function cloneHistory(history: BattleHistory): BattleHistory {
  return {
    events: history.events.map(event => ({
      ...event,
      targets: event.targets.map(target => ({ ...target })),
    })),
    skips: history.skips.map(skip => ({ ...skip })),
    firstActionAt: { ...history.firstActionAt },
  };
}

// One ally's events: count the rows that hit a target, and remember when a flyer kept an enemy action out of reach.
function recordAllyEvent(run: BattleRun, allyIndex: number, event: BattleEvent): void {
  if (event.rule !== null && event.targets.length > 0) {
    const hits = run.ruleHits[allyIndex];
    if (hits && event.rule < hits.length) hits[event.rule]++;
  }
  if (run.flyingBlocked) return;
  if (event.targets.length === 0) {
    if (
      targetsEnemy(event.action) &&
      run.enemies.some(enemy => enemy.alive && enemy.airborne && hasTrait(enemy, 'flying'))
    ) {
      run.flyingBlocked = true;
    }
    return;
  }
  for (const target of event.targets) {
    if (target.effect !== 'blocked') continue;
    const enemy = run.enemies.find(item => item.id === target.id);
    if (enemy && hasTrait(enemy, 'flying')) {
      run.flyingBlocked = true;
      return;
    }
  }
}

function targetsEnemy(action: BattleEvent['action']): boolean {
  return action in ACTION_TARGET && ACTION_TARGET[action as ActionKind] === 'enemy';
}

// The taunt and the slow tick down by hand; a taunt turns off when its time is up.
function tickTimers(actors: Combatant[], dt: number): void {
  for (const actor of actors) {
    if (actor.tauntTimer > 0) {
      actor.tauntTimer -= dt;
      if (actor.tauntTimer <= 0) {
        actor.tauntTimer = 0;
        actor.taunting = false;
        actor.tauntTargetId = null;
      }
    }
    if (actor.slowTimer > 0) {
      actor.slowTimer -= dt;
      if (actor.slowTimer < 0) actor.slowTimer = 0;
    }
    if (actor.wardTimer > 0) {
      actor.wardTimer -= dt;
      if (actor.wardTimer < 0) actor.wardTimer = 0;
    }
  }
}

function fillGauge(actor: Combatant, tune: BattleTune): void {
  const slow = actor.slowTimer > 0 ? SLOW_TUNE.gaugeMul : 1;
  const caster = actor.classKind === 'mage' || actor.classKind === 'cleric';
  const cast = caster ? equipmentEffectMul(actor.effects, 'fastCast') : 1;
  actor.gauge += actor.speed * tune.gaugePerSpeed * tune.dt * slow * cast;
}

// A flying enemy comes down for a while, then rises again. Melee can reach it only while it is down.
function updateFlying(enemies: Combatant[], tune: BattleTune): void {
  for (const enemy of enemies) {
    if (!enemy.alive || !hasTrait(enemy, 'flying')) continue;
    enemy.airTimer -= tune.dt;
    if (enemy.airTimer > 0) continue;
    if (enemy.airborne) {
      enemy.airborne = false;
      enemy.airTimer = tune.flyingLandSec;
    } else {
      enemy.airborne = true;
      enemy.airTimer = tune.flyingAirSec;
    }
  }
}

export function battleResult(run: BattleRun): BattleResult {
  const alliesAlive = anyAlive(run.allies);
  const enemiesAlive = anyAlive(run.enemies);
  let outcome: BattleOutcome = 'draw';
  if (!enemiesAlive && alliesAlive) outcome = 'win';
  else if (!alliesAlive && enemiesAlive) outcome = 'lose';

  return {
    outcome,
    sec: run.steps * run.tune.dt,
    steps: run.steps,
    allyHpRatio: hpRatio(run.allies),
    enemyHpRatio: hpRatio(run.enemies),
    firstFallen: run.firstFallen ? { ...run.firstFallen } : null,
    unusedRules: unusedRulesOf(run.allies, run.ruleHits),
    remainingEnemies: remainingEnemiesOf(run.enemies),
    flyingBlocked: run.flyingBlocked,
    history: cloneHistory(run.history),
  };
}

// The enemies still standing, one group per kind in the order they first appear in the line-up.
function remainingEnemiesOf(enemies: readonly Combatant[]): RemainingEnemy[] {
  const out: RemainingEnemy[] = [];
  for (const enemy of enemies) {
    if (!enemy.alive || enemy.enemyKind === null) continue;
    const group = out.find(item => item.kind === enemy.enemyKind);
    if (group) group.count++;
    else out.push({ kind: enemy.enemyKind, count: 1, traits: enemy.traits });
  }
  return out;
}

// One battle to the end, for the comparison and the batch button.
export function runBattle(options: BattleOptions): BattleResult {
  const run = createBattle(options);
  while (!run.done) stepBattle(run);
  return battleResult(run);
}
