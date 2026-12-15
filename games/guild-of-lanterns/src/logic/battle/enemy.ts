// What an enemy does on its turn: a plain hit, the brute's charge, the storm's area hit or the healer's heal, with
// the cover and the taunt read when the hit lands.
import type { Rng } from '@engine/core/index.ts';
import type { BattleTune, CritTune } from '../../data/tune.ts';
import { reachHolds } from '../reach.ts';
import { cancelCast, startCast } from './cast.ts';
import { hit, hitEffect } from './hit.ts';
import { hasLivingRow, hasTrait, lowestHpRatioOther, nearestTarget } from './rows.ts';
import type { BattleEvent, BattleEventTarget, Combatant } from './types.ts';

export function enemyAct(
  actor: Combatant,
  enemies: Combatant[],
  allies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
): void {
  actor.aimTarget = null;
  if (hasTrait(actor, 'healer')) {
    const hurt = lowestHpRatioOther(actor, enemies);
    if (hurt && hurt.hp < hurt.maxHp * tune.healerHpRatio) {
      startCast(actor, 'cast', 'heal', hurt.id, tune.castSec, events);
      return;
    }
  }
  if (actor.enemyKind === 'brute') {
    // The charge picks its aim at the start; a taunt can still pull it when the hit lands.
    const target = tauntTarget(actor, allies) ?? coverTarget(actor, nearestTarget(allies), allies);
    if (target) {
      actor.aimTarget = target;
      startCast(actor, 'charge', 'heavyAttack', target.id, tune.chargeSec, events);
    } else {
      events.push({ actorId: actor.id, action: 'enemyAttack', rule: null, targets: [] });
    }
    return;
  }
  if (actor.enemyKind === 'storm') {
    startCast(actor, 'cast', 'area', null, tune.castSec, events);
    return;
  }
  if (actor.enemyKind === 'sniper') {
    const intended = tauntTarget(actor, allies) ?? sniperTarget(allies);
    enemyStrike(actor, intended, allies, tune, crit, rng, events, 1, 'enemyAttack');
    return;
  }
  // A taunt pulls the taunted enemy's aim; a covering swordsman can still step in front of the weakest.
  const intended = tauntTarget(actor, allies) ?? nearestTarget(allies);
  enemyStrike(actor, intended, allies, tune, crit, rng, events, 1, 'enemyAttack');
}

// The enemy's hit, with the cover check. The aim stays until the enemy's next action, which is what the
// "aiming at me" and "aiming at an ally" conditions read.
function enemyStrike(
  actor: Combatant,
  intended: Combatant | null,
  allies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
  mul: number,
  action: 'enemyAttack',
  aimMoved = false,
): void {
  const target = coverTarget(actor, intended, allies);
  actor.aimTarget = target;
  let event: BattleEvent;
  if (target && reachHolds(actor, target)) {
    const hitResult = hit(actor, target, tune, crit, mul, rng);
    event = {
      actorId: actor.id,
      action,
      rule: null,
      targets: [
        {
          id: target.id,
          damage: hitResult.damage,
          heal: 0,
          effect: hitEffect(actor, target, tune),
          crit: hitResult.crit,
        },
      ],
    };
  } else if (target) {
    event = {
      actorId: actor.id,
      action,
      rule: null,
      targets: [{ id: target.id, damage: 0, heal: 0, effect: 'blocked', crit: false }],
    };
  } else {
    event = { actorId: actor.id, action, rule: null, targets: [] };
  }
  if (aimMoved) event.aimMoved = true;
  events.push(event);
}

// The cast or charge lands. A heal finds its target again if that one fell; a charge re-reads the taunt, so a
// taunter can take the hit even after the charge began.
export function resolveCast(
  actor: Combatant,
  enemies: Combatant[],
  allies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
): void {
  const action = actor.castAction;
  const targetId = actor.castTargetId;
  cancelCast(actor);
  if (action === 'heal') {
    let hurt = enemies.find(enemy => enemy.id === targetId && enemy.alive) ?? null;
    if (!hurt) hurt = lowestHpRatioOther(actor, enemies);
    if (!hurt || hurt.hp >= hurt.maxHp) {
      events.push({ actorId: actor.id, action: 'heal', rule: null, targets: [] });
      return;
    }
    const before = hurt.hp;
    hurt.hp = Math.min(hurt.maxHp, hurt.hp + Math.round(hurt.maxHp * tune.healRatio));
    events.push({
      actorId: actor.id,
      action: 'heal',
      rule: null,
      targets: [{ id: hurt.id, damage: 0, heal: hurt.hp - before, effect: 'normal', crit: false }],
    });
    return;
  }
  if (action === 'heavyAttack') {
    const taunter = tauntTarget(actor, allies);
    const stored = allies.find(ally => ally.id === targetId && ally.alive) ?? null;
    const intended = taunter ?? stored ?? nearestTarget(allies);
    const aimMoved = taunter !== null && taunter.id !== targetId;
    enemyStrike(actor, intended, allies, tune, crit, rng, events, tune.bruteHeavyMul, 'enemyAttack', aimMoved);
    return;
  }
  // The storm's area hit reaches every living ally.
  actor.aimTarget = null;
  const targets: BattleEventTarget[] = [];
  for (const ally of allies) {
    if (!ally.alive) continue;
    const hitResult = hit(actor, ally, tune, crit, tune.stormAreaMul, rng);
    targets.push({
      id: ally.id,
      damage: hitResult.damage,
      heal: 0,
      effect: hitEffect(actor, ally, tune),
      crit: hitResult.crit,
    });
  }
  events.push({ actorId: actor.id, action: 'enemyArea', rule: null, targets });
}

// The enemy's hit on the ally a swordsman is covering goes to that swordsman, if the enemy can reach it.
function coverTarget(enemy: Combatant, target: Combatant | null, allies: Combatant[]): Combatant | null {
  if (!target || target.row !== 'front') return target;
  for (const ally of allies) {
    if (!ally.alive || !ally.covering || ally === target) continue;
    if (ally.classKind !== 'swordsman' || ally.coverTargetId !== target.id) continue;
    if (!reachHolds(enemy, ally)) continue;
    return ally;
  }
  return target;
}

// The sniper picks the living ally in the back row with the lowest HP share, or the front row when the back is empty.
function sniperTarget(allies: Combatant[]): Combatant | null {
  const row = hasLivingRow(allies, 'back') ? 'back' : 'front';
  let lowest: Combatant | null = null;
  for (const ally of allies) {
    if (!ally.alive || ally.row !== row) continue;
    if (!lowest || ally.hp / ally.maxHp < lowest.hp / lowest.maxHp) lowest = ally;
  }
  return lowest;
}

// A taunting swordsman takes the aim of the one enemy it taunted, while that enemy can reach it.
function tauntTarget(enemy: Combatant, allies: Combatant[]): Combatant | null {
  for (const ally of allies) {
    if (!ally.alive || !ally.taunting) continue;
    if (ally.tauntTargetId !== enemy.id) continue;
    if (!reachHolds(enemy, ally)) continue;
    return ally;
  }
  return null;
}
