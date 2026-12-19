// One hit and how well it worked. The damage passes its multipliers in a fixed order, and each random draw comes
// from the battle's stream at the same point as before.
import { equipmentEffectMul } from '../../data/equipment.ts';
import { CLERIC_TUNE } from '../../data/tune.ts';
import type { BattleTune, CritTune } from '../../data/tune.ts';
import type { Element } from '../../data/types.ts';
import type { Rng } from '@engine/core/index.ts';
import { elementMultiplier } from '../elements.ts';
import { hasTrait } from './rows.ts';
import type { Combatant, HitEffect } from './types.ts';

// A physical hit is the swordsman's and the archer's; a magic hit is the mage's. The area hit uses the same magic
// with a smaller share for each enemy. A rare critical multiplies the hit. Returns the damage actually taken and
// whether the hit crit.
export function hit(
  attacker: Combatant,
  target: Combatant,
  tune: BattleTune,
  crit: CritTune,
  share: number,
  rng: Rng,
  areaHit = false,
  element: Element | null = null,
  ignoreFrontPenalty = false,
): { damage: number; crit: boolean } {
  const magic = areaHit || attacker.attack === 'magic';
  let raw = attacker.atk * rng.rand(tune.damageVarianceMin, tune.damageVarianceMax);
  if (magic) {
    raw = raw * tune.magicAtkMul - target.def * tune.magicDefMul;
    if (hasTrait(target, 'tough')) raw *= tune.toughMagicMul;
  } else {
    raw = raw * tune.physicalAtkMul - target.def * tune.physicalDefMul;
    if (hasTrait(target, 'tough')) raw *= tune.toughPhysicalMul;
    if (attacker.classKind === 'archer' && hasTrait(target, 'flying')) {
      raw *= tune.archerFlyingMul * equipmentEffectMul(attacker.effects, 'flyingAim');
    }
    // The archer's aim wavers in the front row; an aimed shot does not.
    if (!ignoreFrontPenalty && attacker.row === 'front') raw *= attacker.frontPenalty;
  }
  raw *= share;
  raw *= elementMultiplier(element, target.element);
  if (target.wardTimer > 0) raw *= CLERIC_TUNE.wardTakenMul;
  if (target.guarding) raw *= tune.guardTakenMul / equipmentEffectMul(target.effects, 'strongGuard');
  const critical = rng.rand(0, 1) < crit.chance;
  if (critical) raw *= crit.mul;
  const damage = Math.max(1, Math.round(raw));
  target.hp -= damage;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
  }
  return { damage, crit: critical };
}

// How well the hit worked, from the multipliers the damage passed through. The random variance is left out: the
// sign of the named multipliers is what the view should show.
export function hitEffect(
  attacker: Combatant,
  target: Combatant,
  tune: BattleTune,
  areaHit = false,
  element: Element | null = null,
  ignoreFrontPenalty = false,
): HitEffect {
  const magic = areaHit || attacker.attack === 'magic';
  let mul = 1;
  if (hasTrait(target, 'tough')) mul *= magic ? tune.toughMagicMul : tune.toughPhysicalMul;
  if (!magic && attacker.classKind === 'archer' && hasTrait(target, 'flying')) {
    mul *= tune.archerFlyingMul * equipmentEffectMul(attacker.effects, 'flyingAim');
  }
  if (!magic && !ignoreFrontPenalty && attacker.row === 'front') mul *= attacker.frontPenalty;
  mul *= elementMultiplier(element, target.element);
  if (target.wardTimer > 0) mul *= CLERIC_TUNE.wardTakenMul;
  if (target.guarding) mul *= tune.guardTakenMul / equipmentEffectMul(target.effects, 'strongGuard');
  if (mul > 1) return 'strong';
  if (mul < 1) return 'weak';
  return 'normal';
}
