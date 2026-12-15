// The sentences under a builder row: whom a condition picks and what an action does to that one. Every number comes
// from the tune tables, so a value changes in one place. Everything here is provisional (仮).
import { t } from '@engine/core/index.ts';
import { ENEMIES } from '../data/enemies.ts';
import type { ActionKind, GambitCondition } from '../data/gambits.ts';
import {
  AOE_TUNE,
  ASSAULT_TUNE,
  BATTLE_TUNE,
  CLERIC_TUNE,
  INTERRUPT_TUNE,
  SLOW_TUNE,
  TAUNT_TUNE,
  TRIP_TUNE,
} from '../data/tune.ts';
import type { EnemyKind, EnemyTrait } from '../data/types.ts';
import { aoeShare } from '../logic/battle.ts';
import { elementMatchups } from '../logic/elements.ts';

export function describeCondition(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'nearestEnemy':
      return t('condition.desc.nearestEnemy');
    case 'enemyCountAtLeast':
      return t('condition.desc.enemyCountAtLeast', { n: condition.count });
    case 'lowestHpEnemy':
      return t('condition.desc.lowestHpEnemy');
    case 'healerEnemy':
      return t('condition.desc.healerEnemy');
    case 'flyingEnemy':
      return t('condition.desc.flyingEnemy');
    case 'backRowEnemy':
      return t('condition.desc.backRowEnemy');
    case 'toughEnemy':
      return t('condition.desc.toughEnemy');
    case 'castingEnemy':
      return t('condition.desc.castingEnemy');
    case 'enemyWeakTo':
      return t('condition.desc.enemyWeakTo', { element: t(`element.${condition.element}`) });
    case 'enemyTargetingSelf':
      return t('condition.desc.enemyTargetingSelf');
    case 'enemyTargetingAlly':
      return t('condition.desc.enemyTargetingAlly');
    case 'allyHpBelow':
      return t('condition.desc.allyHpBelow', { pct: condition.pct });
    case 'frontAlly':
      return t('condition.desc.frontAlly');
    case 'selfHpBelow':
      return t('condition.desc.selfHpBelow', { pct: condition.pct });
    case 'alwaysSelf':
      return t('condition.desc.alwaysSelf');
  }
}

export function describeAction(action: ActionKind, enemyCount?: number): string {
  switch (action) {
    case 'attack':
      return t('action.desc.attack');
    case 'aoe': {
      const base = t('action.desc.aoe', {
        mp: AOE_TUNE.mpCost,
        total: AOE_TUNE.total,
        min: AOE_TUNE.minShare,
        max: AOE_TUNE.maxShare,
      });
      if (enemyCount === undefined || enemyCount <= 0) return base;
      return `${base} ${t('action.desc.aoeNow', { n: enemyCount, share: shareText(aoeShare(enemyCount)) })}`;
    }
    case 'heavyBlow':
      return t('action.desc.heavyBlow', {
        spirit: BATTLE_TUNE.heavyBlowSpiritCost,
        mul: BATTLE_TUNE.heavyBlowMul,
      });
    case 'trip':
      return t('action.desc.trip', { spirit: TRIP_TUNE.spiritCost, sec: TRIP_TUNE.castDelaySec });
    case 'assault':
      return t('action.desc.assault', { spirit: ASSAULT_TUNE.spiritCost });
    case 'taunt':
      return t('action.desc.taunt', { sec: TAUNT_TUNE.sec, spirit: BATTLE_TUNE.tauntSpiritCost });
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
    case 'heal':
      return t('action.desc.heal', {
        mp: CLERIC_TUNE.healMpCost,
        heal: Math.round(CLERIC_TUNE.healRatio * 100),
      });
    case 'prayer':
      return t('action.desc.prayer', {
        mp: CLERIC_TUNE.wardMpCost,
        sec: CLERIC_TUNE.wardSec,
        mul: CLERIC_TUNE.wardTakenMul,
      });
    case 'purify':
      return t('action.desc.purify', { mp: CLERIC_TUNE.purifyMpCost, mul: CLERIC_TUNE.purifyMul });
    case 'guard':
      return t('action.desc.guard', { mul: BATTLE_TUNE.guardTakenMul });
    case 'coverFront':
      return t('action.desc.coverFront');
    case 'moveFront':
      return t('action.desc.moveFront');
    case 'moveBack':
      return t('action.desc.moveBack');
  }
}

// The lines under an enemy's name: each trait, its own move, and the attributes that beat it. An enemy with neither a
// trait nor a move says so. Every number comes from the tune table.
export function describeEnemy(kind: EnemyKind): string[] {
  const def = ENEMIES[kind];
  const lines = def.traits.map(traitText);
  const move = moveText(kind);
  if (move) lines.push(move);
  if (lines.length === 0) lines.push(t('enemy.noTraits'));
  const match = elementMatchups(def.element);
  if (match.strong.length) {
    lines.push(
      t('enemy.weakTo', { elements: match.strong.map(element => t(`element.${element}`)).join(t('list.sep')) }),
    );
  }
  return lines;
}

function traitText(trait: EnemyTrait): string {
  switch (trait) {
    case 'flying':
      return t('trait.desc.flying', {
        air: BATTLE_TUNE.flyingAirSec,
        land: BATTLE_TUNE.flyingLandSec,
        archer: BATTLE_TUNE.archerFlyingMul,
      });
    case 'healer':
      return t('trait.desc.healer', {
        ratio: Math.round(BATTLE_TUNE.healerHpRatio * 100),
        cast: BATTLE_TUNE.castSec,
      });
    case 'tough':
      return t('trait.desc.tough', {
        physical: BATTLE_TUNE.toughPhysicalMul,
        magic: BATTLE_TUNE.toughMagicMul,
        aimed: BATTLE_TUNE.aimedShotToughMul,
      });
  }
}

function moveText(kind: EnemyKind): string | null {
  switch (kind) {
    case 'brute':
      return t('enemy.moveDesc.brute', { charge: BATTLE_TUNE.chargeSec, mul: BATTLE_TUNE.bruteHeavyMul });
    case 'forestLord':
      return t('enemy.moveDesc.forestLord', {
        charge: BATTLE_TUNE.chargeSec,
        mul: BATTLE_TUNE.forestLordHeavyMul,
        every: BATTLE_TUNE.forestLordChargeEvery,
        ratio: Math.round(BATTLE_TUNE.forestLordSummonHpRatio * 100),
        wolves: BATTLE_TUNE.forestLordSummonWolves,
      });
    case 'storm':
      return t('enemy.moveDesc.storm', { cast: BATTLE_TUNE.castSec, mul: BATTLE_TUNE.stormAreaMul });
    default:
      return null;
  }
}

// A share shown to two places without trailing zeros: 0.8, 0.35, 0.53.
function shareText(share: number): string {
  return String(Number(share.toFixed(2)));
}
