// The sentences under a builder row: what a condition looks for and what an action does. Every number comes from the
// tune tables, so a value changes in one place. Everything here is provisional (仮).
import { t } from '@engine/core/index.ts';
import type { ActionKind, GambitCondition } from '../data/gambits.ts';
import { AOE_TUNE, ASSAULT_TUNE, BATTLE_TUNE, INTERRUPT_TUNE, SLOW_TUNE, TAUNT_TUNE, TRIP_TUNE } from '../data/tune.ts';

export function describeCondition(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'enemyExists':
      return t('condition.desc.enemyExists');
    case 'flyingExists':
      return t('condition.desc.flyingExists');
    case 'healerExists':
      return t('condition.desc.healerExists');
    case 'toughExists':
      return t('condition.desc.toughExists');
    case 'hordeExists':
      return t('condition.desc.hordeExists', { n: BATTLE_TUNE.hordeCount });
    case 'enemyWeakTo':
      return t('condition.desc.enemyWeakTo', { element: t(`element.${condition.element}`) });
    case 'allyHpBelow':
      return t('condition.desc.allyHpBelow', { pct: condition.pct });
    case 'selfHpBelow':
      return t('condition.desc.selfHpBelow', { pct: condition.pct });
    case 'frontAlliesAtMost':
      return t('condition.desc.frontAlliesAtMost', { count: condition.count });
    case 'selfInFront':
      return t('condition.desc.selfInFront');
    case 'noReachableEnemy':
      return t('condition.desc.noReachableEnemy');
    case 'allyTargeted':
      return t('condition.desc.allyTargeted');
    case 'castingExists':
      return t('condition.desc.castingExists');
    case 'selfResourceAtLeast':
      return t('condition.desc.selfResourceAtLeast', { pct: condition.pct });
  }
}

export function describeAction(action: ActionKind): string {
  switch (action) {
    case 'attackNearest':
      return t('action.desc.attackNearest');
    case 'attackFlying':
      return t('action.desc.attackFlying');
    case 'attackHealer':
      return t('action.desc.attackHealer');
    case 'attackTough':
      return t('action.desc.attackTough');
    case 'attackLowestHp':
      return t('action.desc.attackLowestHp');
    case 'aoe':
      return t('action.desc.aoe', { mp: AOE_TUNE.mpCost });
    case 'moveFront':
      return t('action.desc.moveFront');
    case 'moveBack':
      return t('action.desc.moveBack');
    case 'guard':
      return t('action.desc.guard', { mul: BATTLE_TUNE.guardTakenMul });
    case 'coverFront':
      return t('action.desc.coverFront');
    case 'taunt':
      return t('action.desc.taunt', { sec: TAUNT_TUNE.sec, spirit: BATTLE_TUNE.tauntSpiritCost });
    case 'heavyBlow':
      return t('action.desc.heavyBlow', {
        spirit: BATTLE_TUNE.heavyBlowSpiritCost,
        mul: BATTLE_TUNE.heavyBlowMul,
      });
    case 'trip':
      return t('action.desc.trip', { spirit: TRIP_TUNE.spiritCost, sec: TRIP_TUNE.castDelaySec });
    case 'assault':
      return t('action.desc.assault', { spirit: ASSAULT_TUNE.spiritCost });
    case 'aimedShot':
      return t('action.desc.aimedShot', {
        spirit: BATTLE_TUNE.aimedShotSpiritCost,
        mul: BATTLE_TUNE.aimedShotMul,
      });
    case 'doubleShot':
      return t('action.desc.doubleShot', {
        spirit: BATTLE_TUNE.doubleShotSpiritCost,
        mul: BATTLE_TUNE.doubleShotMul,
      });
    case 'interruptShot':
      return t('action.desc.interruptShot', { spirit: INTERRUPT_TUNE.spiritCost });
    case 'slowArrow':
      return t('action.desc.slowArrow', {
        spirit: SLOW_TUNE.spiritCost,
        sec: SLOW_TUNE.sec,
        mul: SLOW_TUNE.gaugeMul,
      });
    case 'fireAttack':
      return t('action.desc.fireAttack', { mp: BATTLE_TUNE.elementMpCost });
    case 'waterAttack':
      return t('action.desc.waterAttack', { mp: BATTLE_TUNE.elementMpCost });
    case 'windAttack':
      return t('action.desc.windAttack', { mp: BATTLE_TUNE.elementMpCost });
    case 'earthAttack':
      return t('action.desc.earthAttack', { mp: BATTLE_TUNE.elementMpCost });
    case 'lightAttack':
      return t('action.desc.lightAttack', { mp: BATTLE_TUNE.elementMpCost });
    case 'mend':
      return t('action.desc.mend', {
        mp: BATTLE_TUNE.mendMpCost,
        heal: Math.round(BATTLE_TUNE.mendHealRatio * 100),
      });
  }
}
