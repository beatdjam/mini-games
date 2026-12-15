// One fixed step of a battle, and the run of a whole one. The order is the order the loop always had: flying, the
// timers, the rows, the allies' gauges and actions, the enemies' gauges and actions, then the end checks.
import { SLOW_TUNE, type BattleTune } from '../../data/tune.ts';
import { allyAct } from './ally.ts';
import { createBattle } from './create.ts';
import { checkForestLordSummon, enemyAct, resolveCast } from './enemy.ts';
import { anyAlive, hasTrait, hpRatio, settleRows } from './rows.ts';
import type { BattleOptions, BattleOutcome, BattleResult, BattleRun, Combatant } from './types.ts';

export function stepBattle(run: BattleRun): void {
  if (run.done) return;
  const tune = run.tune;
  run.events.length = 0;
  run.steps++;
  updateFlying(run.enemies, tune);
  tickTimers(run.allies, tune.dt);
  tickTimers(run.enemies, tune.dt);
  settleRows(run);
  for (const ally of run.allies) {
    if (!ally.alive) continue;
    fillGauge(ally, tune);
    if (ally.gauge >= tune.gaugeMax) {
      ally.gauge = 0;
      ally.guarding = false;
      ally.covering = false;
      ally.coverTargetId = null;
      allyAct(ally, run.allies, run.enemies, tune, run.crit, run.rng, run.events, run.slotLimit);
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
        settleRows(run);
      }
      continue;
    }
    if (enemy.gauge >= tune.gaugeMax) {
      enemy.gauge = 0;
      enemy.guarding = false;
      enemy.covering = false;
      enemyAct(enemy, run.enemies, run.allies, tune, run.crit, run.rng, run.events);
      settleRows(run);
    }
  }
  if (!anyAlive(run.allies) || !anyAlive(run.enemies) || run.steps * tune.dt >= tune.maxSec) run.done = true;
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
  actor.gauge += actor.speed * tune.gaugePerSpeed * tune.dt * slow;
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
  };
}

// One battle to the end, for the comparison and the batch button.
export function runBattle(options: BattleOptions): BattleResult {
  const run = createBattle(options);
  while (!run.done) stepBattle(run);
  return battleResult(run);
}
