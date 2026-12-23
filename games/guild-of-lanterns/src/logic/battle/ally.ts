// What a party member does on its turn: it reads its rules, and the chosen action either moves, guards, covers,
// taunts or hits. Every random draw goes to the same place in the same order as before the split.
import type { Rng } from '@engine/core/index.ts';
import { equipmentEffectMul } from '../../data/equipment.ts';
import { ACTION_COST, actionAllowed, type ActionKind } from '../../data/gambits.ts';
import {
  AOE_TUNE,
  ASSAULT_TUNE,
  CLERIC_TUNE,
  ELEMENT_TUNE,
  SLOW_TUNE,
  TAUNT_TUNE,
  TRIP_TUNE,
  type BattleTune,
  type CritTune,
} from '../../data/tune.ts';
import type { Element } from '../../data/types.ts';
import { elementOfAction } from '../elements.ts';
import { chooseRule, type GambitView, type RuleSkip } from '../gambit.ts';
import { reachHolds } from '../reach.ts';
import { cancelCast } from './cast.ts';
import { hit, hitEffect } from './hit.ts';
import {
  countAlive,
  hasOtherLivingFront,
  hasTrait,
  lowestHpEnemy,
  nearestTarget,
  selfEvent,
  targetEvent,
} from './rows.ts';
import type { BattleEvent, BattleEventTarget, Combatant } from './types.ts';

// What one ally's action works from: the character, both sides, the battle's tables, the step's events and the target
// and rule index the chosen gambit rule named.
interface Act {
  actor: Combatant;
  allies: Combatant[];
  enemies: Combatant[];
  tune: BattleTune;
  crit: CritTune;
  rng: Rng;
  events: BattleEvent[];
  target: Combatant | null;
  rule: number | null;
}

// The amount an action spends. The rule reader skips a row it cannot pay for, so the battle reads the same table.
function costAmount(action: ActionKind): number {
  return ACTION_COST[action]?.amount ?? 0;
}

export function allyAct(
  actor: Combatant,
  allies: Combatant[],
  enemies: Combatant[],
  tune: BattleTune,
  crit: CritTune,
  rng: Rng,
  events: BattleEvent[],
  slotLimit: number,
  skips?: RuleSkip[],
): void {
  if (actor.classKind === null) return;
  const view: GambitView = { self: actor, allies, enemies };
  const chosen = chooseRule(actor.gambitRules, view, slotLimit, actor.fallbackAction, skips);
  const act: Act = {
    actor,
    allies,
    enemies,
    tune,
    crit,
    rng,
    events,
    target: chosen.target as Combatant | null,
    rule: chosen.rule,
  };
  // A null rule is the fixed last row; the events it makes carry the mark so the log can say "otherwise".
  const first = events.length;
  performAction(act, chosen.action);
  if (chosen.rule === null) {
    for (let i = first; i < events.length; i++) events[i].fallback = true;
  }
}

function performAction(act: Act, action: ActionKind): void {
  const { actor } = act;
  const classKind = actor.classKind;
  if (classKind === null) return;
  // A class cannot run another class's skill; the builder never offers it, but a preset or an old save may.
  if (!actionAllowed(classKind, action)) {
    fallbackAttack(act);
    return;
  }
  switch (action) {
    case 'attack':
      strike(act, act.target, 'attack');
      return;
    case 'aoe':
      mageArea(act);
      return;
    case 'moveFront':
    case 'moveBack':
    case 'guard':
    case 'coverFront':
      positionAct(act, action);
      return;
    case 'taunt':
    case 'heavyBlow':
    case 'trip':
    case 'assault':
      swordsmanAct(act, action);
      return;
    case 'aimedShot':
    case 'doubleShot':
    case 'interruptShot':
    case 'slowArrow':
      archerAct(act, action);
      return;
    case 'fireAttack':
    case 'waterAttack':
    case 'windAttack':
    case 'earthAttack':
    case 'lightAttack':
    case 'mend':
      mageAct(act, action);
      return;
    case 'heal':
    case 'prayer':
    case 'purify':
      clericAct(act, action);
      return;
  }
}

// The fallback the rules share: a plain attack on the chosen target, or on the nearest enemy when the rule named none.
function fallbackAttack(act: Act): void {
  strike(act, act.target ?? nearestTarget(act.enemies), 'attack');
}

function positionAct(act: Act, action: 'moveFront' | 'moveBack' | 'guard' | 'coverFront'): void {
  const { actor, rule, events } = act;
  switch (action) {
    case 'moveFront':
      actor.row = 'front';
      events.push(selfEvent(actor.id, 'moveFront', rule));
      return;
    case 'moveBack':
      // The front row never empties: the last living character in it cannot step back.
      if (actor.row === 'front' && !hasOtherLivingFront(actor, act.allies)) {
        events.push(selfEvent(actor.id, 'moveBlocked', rule));
        return;
      }
      actor.row = 'back';
      events.push(selfEvent(actor.id, 'moveBack', rule));
      return;
    case 'guard':
      actor.guarding = true;
      events.push(selfEvent(actor.id, 'guard', rule));
      return;
    case 'coverFront':
      // Only the swordsman covers; another class falls back to the plain attack.
      if (actor.classKind !== 'swordsman' || !act.target) {
        fallbackAttack(act);
        return;
      }
      actor.covering = true;
      actor.coverTargetId = act.target.id;
      events.push(selfEvent(actor.id, 'coverFront', rule));
      return;
  }
}

function swordsmanAct(act: Act, action: 'taunt' | 'heavyBlow' | 'trip' | 'assault'): void {
  const { actor, target, tune, rule, events } = act;
  switch (action) {
    case 'taunt':
      if (actor.classKind !== 'swordsman' || actor.spirit < costAmount('taunt') || !target) {
        fallbackAttack(act);
        return;
      }
      actor.spirit -= costAmount('taunt');
      actor.taunting = true;
      actor.tauntTimer = TAUNT_TUNE.sec * equipmentEffectMul(actor.effects, 'longTaunt');
      actor.tauntTargetId = target.id;
      events.push(selfEvent(actor.id, 'taunt', rule));
      return;
    case 'heavyBlow':
      if (actor.classKind !== 'swordsman' || actor.spirit < costAmount('heavyBlow')) {
        fallbackAttack(act);
        return;
      }
      actor.spirit -= costAmount('heavyBlow');
      actor.gauge -= tune.heavyBlowGaugePenalty;
      strike(act, target, 'heavyBlow', tune.heavyBlowMul);
      return;
    case 'trip': {
      if (actor.classKind !== 'swordsman' || actor.spirit < costAmount('trip') || !target) {
        fallbackAttack(act);
        return;
      }
      actor.spirit -= costAmount('trip');
      target.gauge -= TRIP_TUNE.gaugeLoss;
      // A tripped caster keeps casting, but its action lands a little later.
      if (target.casting) target.castRemain += TRIP_TUNE.castDelaySec;
      const event = targetEvent(actor.id, target.id, 'trip', rule);
      event.delayed = true;
      events.push(event);
      return;
    }
    case 'assault': {
      if (actor.classKind !== 'swordsman' || actor.spirit < costAmount('assault')) {
        fallbackAttack(act);
        return;
      }
      actor.spirit -= costAmount('assault');
      actor.gauge -= ASSAULT_TUNE.gaugePenalty;
      // The assault reaches past the front row once, but a flying enemy is still up in the air.
      strike(act, target, 'assault', 1, null, false, true);
      return;
    }
  }
}

function archerAct(act: Act, action: 'aimedShot' | 'doubleShot' | 'interruptShot' | 'slowArrow'): void {
  const { actor, target, tune, rule, events } = act;
  switch (action) {
    case 'aimedShot':
      if (actor.classKind !== 'archer' || actor.spirit < costAmount('aimedShot')) {
        fallbackAttack(act);
        return;
      }
      actor.spirit -= costAmount('aimedShot');
      actor.gauge -= tune.aimedShotGaugePenalty;
      // The shot reaches past the front row; a tough body takes the extra share that offsets its guard.
      strike(
        act,
        target,
        'aimedShot',
        tune.aimedShotMul * (target && hasTrait(target, 'tough') ? tune.aimedShotToughMul : 1),
        null,
        true,
        true,
      );
      return;
    case 'doubleShot':
      if (actor.classKind !== 'archer' || actor.spirit < costAmount('doubleShot')) {
        fallbackAttack(act);
        return;
      }
      actor.spirit -= costAmount('doubleShot');
      events.push(doubleShotEvent(act, target));
      return;
    case 'interruptShot': {
      if (actor.classKind !== 'archer' || actor.spirit < costAmount('interruptShot')) {
        fallbackAttack(act);
        return;
      }
      if (!target) {
        events.push({ actorId: actor.id, action: 'interruptShot', rule, targets: [] });
        return;
      }
      actor.spirit -= costAmount('interruptShot');
      const stopped = target.casting ? target.castAction : null;
      if (target.casting) {
        actor.interrupts++;
        cancelCast(target);
        target.gauge = 0;
      }
      const hitResult = hit(actor, target, tune, act.crit, 1, act.rng);
      events.push({
        actorId: actor.id,
        action: 'interruptShot',
        rule,
        targets: [
          {
            id: target.id,
            damage: hitResult.damage,
            heal: 0,
            effect: hitEffect(actor, target, tune),
            crit: hitResult.crit,
          },
        ],
        ...(stopped ? { interrupted: true, interruptedCast: stopped } : {}),
      });
      return;
    }
    case 'slowArrow': {
      if (actor.classKind !== 'archer' || actor.spirit < costAmount('slowArrow') || !target) {
        fallbackAttack(act);
        return;
      }
      actor.spirit -= costAmount('slowArrow');
      target.slowTimer = SLOW_TUNE.sec;
      strike(act, target, 'slowArrow', SLOW_TUNE.shotMul);
      return;
    }
  }
}

function mageAct(act: Act, action: ActionKind): void {
  if (action === 'mend') {
    mageMend(act);
    return;
  }
  elementSpell(act, action);
}

// The mage's area hit: every living enemy takes a share, and the gauge keeps the cost.
function mageArea(act: Act): void {
  const { actor, enemies, tune, rule, events } = act;
  if (actor.classKind === 'mage' && actor.mp >= costAmount('aoe')) {
    actor.mp -= costAmount('aoe');
    const living = countAlive(enemies);
    const share = aoeShare(living);
    const targets: BattleEventTarget[] = [];
    for (const enemy of enemies) {
      if (enemy.alive) {
        const hitResult = hit(actor, enemy, tune, act.crit, share, act.rng, true);
        targets.push({
          id: enemy.id,
          damage: hitResult.damage,
          heal: 0,
          effect: hitEffect(actor, enemy, tune, true),
          crit: hitResult.crit,
        });
      }
    }
    actor.gauge -= tune.gaugeMax * (AOE_TUNE.gaugeCost - 1);
    events.push({ actorId: actor.id, action: 'aoe', rule, targets });
    return;
  }
  // Without the MP the mage falls back to the plain attack, like the last rule, and the event says why.
  const noMp = actor.classKind === 'mage' && actor.mp < costAmount('aoe');
  strike(act, act.target ?? nearestTarget(enemies), 'attack');
  if (noMp) events[events.length - 1].noMp = true;
}

// One of the mage's element spells, at the element the action names.
function elementSpell(act: Act, action: ActionKind): void {
  const { actor, target } = act;
  if (actor.classKind !== 'mage' || actor.mp < costAmount(action)) {
    fallbackAttack(act);
    return;
  }
  actor.mp -= costAmount(action);
  const element: Element | null = elementOfAction(action);
  strike(act, target, action, ELEMENT_TUNE.attackMul, element);
}

function mageMend(act: Act): void {
  const { actor, target, tune, rule, events } = act;
  if (!target) {
    fallbackAttack(act);
    return;
  }
  if (actor.classKind !== 'mage' || actor.mp < costAmount('mend')) {
    strike(act, nearestTarget(act.enemies), 'attack');
    return;
  }
  if (target.hp >= target.maxHp) {
    const overHeal = Math.round(target.maxHp * tune.mendHealRatio);
    events.push({
      actorId: actor.id,
      action: 'mend',
      rule,
      targets: [],
      ...(overHeal > 0 ? { overHeal, healTargetId: target.id } : {}),
    });
    return;
  }
  actor.mp -= costAmount('mend');
  const before = target.hp;
  const potential = Math.round(target.maxHp * tune.mendHealRatio);
  target.hp = Math.min(target.maxHp, target.hp + potential);
  const healed = target.hp - before;
  const overHeal = potential - healed;
  events.push({
    actorId: actor.id,
    action: 'mend',
    rule,
    targets: [{ id: target.id, damage: 0, heal: healed, effect: 'normal', crit: false }],
    ...(overHeal > 0 ? { overHeal, healTargetId: target.id } : {}),
  });
}

function clericAct(act: Act, action: 'heal' | 'prayer' | 'purify'): void {
  switch (action) {
    case 'heal':
      clericHeal(act);
      return;
    case 'prayer':
      clericPrayer(act);
      return;
    case 'purify': {
      const { actor, target } = act;
      if (actor.classKind !== 'cleric' || actor.mp < costAmount('purify')) {
        fallbackAttack(act);
        return;
      }
      actor.mp -= costAmount('purify');
      strike(act, target, 'purify', CLERIC_TUNE.purifyMul, 'light');
      return;
    }
  }
}

function clericHeal(act: Act): void {
  const { actor, target, rule, events } = act;
  // The cleric's heal is the class's own; another class cannot run it. A short MP falls back to an enemy attack,
  // never to the ally the heal was aimed at.
  if (!target || actor.classKind !== 'cleric' || actor.mp < costAmount('heal')) {
    strike(act, nearestTarget(act.enemies), 'attack');
    return;
  }
  if (target.hp >= target.maxHp) {
    const overHeal = Math.round(target.maxHp * CLERIC_TUNE.healRatio);
    events.push({
      actorId: actor.id,
      action: 'heal',
      rule,
      targets: [],
      ...(overHeal > 0 ? { overHeal, healTargetId: target.id } : {}),
    });
    return;
  }
  actor.mp -= costAmount('heal');
  const before = target.hp;
  const potential = Math.round(target.maxHp * CLERIC_TUNE.healRatio);
  target.hp = Math.min(target.maxHp, target.hp + potential);
  const healed = target.hp - before;
  const overHeal = potential - healed;
  events.push({
    actorId: actor.id,
    action: 'heal',
    rule,
    targets: [{ id: target.id, damage: 0, heal: healed, effect: 'normal', crit: false }],
    ...(overHeal > 0 ? { overHeal, healTargetId: target.id } : {}),
  });
}

function clericPrayer(act: Act): void {
  const { actor, target, rule, events } = act;
  if (!target || actor.classKind !== 'cleric' || actor.mp < costAmount('prayer')) {
    strike(act, nearestTarget(act.enemies), 'attack');
    return;
  }
  actor.mp -= costAmount('prayer');
  target.wardTimer = CLERIC_TUNE.wardSec;
  events.push({
    actorId: actor.id,
    action: 'prayer',
    rule,
    targets: [{ id: target.id, damage: 0, heal: 0, effect: 'normal', crit: false }],
  });
}

// The archer's two weak hits: the first on the one the condition picked, the second on another living enemy with the
// lowest HP (the first one again when it is the only one left), so the skill finishes a wounded enemy in a crowd.
function doubleShotEvent(act: Act, target: Combatant | null): BattleEvent {
  const { actor, enemies, tune } = act;
  const targets: BattleEventTarget[] = [];
  let aim = target;
  for (let shot = 0; shot < 2; shot++) {
    if (shot > 0) aim = lowestHpEnemy(enemies, target) ?? target;
    if (!aim || !aim.alive) break;
    if (!reachHolds(actor, aim)) {
      targets.push({ id: aim.id, damage: 0, heal: 0, effect: 'blocked', crit: false });
      break;
    }
    const hitResult = hit(actor, aim, tune, act.crit, tune.doubleShotMul, act.rng);
    targets.push({
      id: aim.id,
      damage: hitResult.damage,
      heal: 0,
      effect: hitEffect(actor, aim, tune),
      crit: hitResult.crit,
    });
  }
  return { actorId: actor.id, action: 'doubleShot', rule: act.rule, targets };
}

// One attack from a rule: the event says whether it landed and on whom.
function strike(
  act: Act,
  target: Combatant | null,
  action: ActionKind,
  mul = 1,
  element: Element | null = null,
  ignoreFrontPenalty = false,
  forceReach = false,
): void {
  const { actor, tune, events, rule } = act;
  // The cleric's plain attack carries light: it is the class's own attribute, not a chosen skill.
  const attackElement = element ?? (actor.classKind === 'cleric' ? 'light' : null);
  if (target && (forceReach ? !(actor.attack === 'melee' && target.airborne) : reachHolds(actor, target))) {
    const hitResult = hit(actor, target, tune, act.crit, mul, act.rng, false, attackElement, ignoreFrontPenalty);
    events.push({
      actorId: actor.id,
      action,
      rule,
      targets: [
        {
          id: target.id,
          damage: hitResult.damage,
          heal: 0,
          effect: hitEffect(actor, target, tune, false, attackElement, ignoreFrontPenalty),
          crit: hitResult.crit,
        },
      ],
    });
  } else if (target) {
    // The attack was aimed at someone the character cannot reach, such as a melee on a flying enemy.
    events.push({
      actorId: actor.id,
      action,
      rule,
      targets: [{ id: target.id, damage: 0, heal: 0, effect: 'blocked', crit: false }],
    });
  } else {
    events.push({ actorId: actor.id, action, rule, targets: [] });
  }
}

// The area hit's share for one enemy: the whole hit's total split across the enemies it reaches, with a floor so a
// large group still takes a hit worth the MP and a cap so one enemy takes less than a plain hit.
export function aoeShare(count: number): number {
  if (count <= 0) return AOE_TUNE.maxShare;
  return Math.min(AOE_TUNE.maxShare, Math.max(AOE_TUNE.minShare, AOE_TUNE.total / count));
}
