// The battle report's raw material: the first ally to fall, the rows that never hit, and the simple facts a loss can
// name. It reads the battle result and never tells the player what to do; the loss facts state what happened.
import { t } from '@engine/core/index.ts';
import '../../i18n/ja.ts';
import type { GambitCondition, GambitRule } from '../../data/gambits.ts';
import type { ClassKind } from '../../data/types.ts';
import { sameRule } from '../gambit.ts';
import type { BattleOutcome, Combatant, FallenAlly, MemberUnusedRules, RemainingEnemy, UnusedRule } from './types.ts';

// The row as the builder's sentence reads it: condition, arrow, action. No fresh or effect marks are added here.
export function ruleSentence(rule: GambitRule): string {
  return `${conditionText(rule.when)} ${t('builder.ruleArrow')} ${t(`action.${rule.then}`)}`;
}

function conditionText(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'enemyCountAtLeast':
      return t('condition.enemyCountValue', { n: condition.count });
    case 'enemyWeakTo':
      return t('condition.enemyWeakToValue', { element: t(`element.${condition.element}`) });
    case 'allyHpBelow':
      return t('condition.allyHpBelowValue', { pct: condition.pct });
    case 'selfHpBelow':
      return t('condition.selfHpBelowValue', { pct: condition.pct });
    default:
      return t(`condition.${condition.kind}`);
  }
}

// The rows of every ally that never hit a target in the battle. The hit count matches the fight's chips: an event with
// a target counts, and a targetless event or the fallback does not. A row that repeats the condition and action of a
// row above the same ally could never be reached, so it is left out.
export function unusedRulesOf(
  allies: readonly Combatant[],
  ruleHits: readonly (readonly number[])[],
): MemberUnusedRules[] {
  const out: MemberUnusedRules[] = [];
  for (let at = 0; at < allies.length; at++) {
    const ally = allies[at]!;
    const hits = ruleHits[at] ?? [];
    const rules: UnusedRule[] = [];
    ally.gambitRules.forEach((rule, index) => {
      if ((hits[index] ?? 0) > 0) return;
      if (repeatsRuleAbove(ally.gambitRules, index)) return;
      rules.push({ row: index + 1, text: ruleSentence(rule) });
    });
    if (rules.length > 0) out.push({ id: ally.id, rules });
  }
  return out;
}

function repeatsRuleAbove(rules: readonly GambitRule[], index: number): boolean {
  const rule = rules[index];
  if (!rule) return false;
  for (let above = 0; above < index; above++) {
    if (sameRule(rules[above]!, rule)) return true;
  }
  return false;
}

// The rows that never hit on any floor of a dive: a row stays only when it is unused on every floor.
export function unusedRulesAcross(
  floors: readonly { unusedRules: readonly MemberUnusedRules[] }[],
): MemberUnusedRules[] {
  const first = floors[0];
  if (!first) return [];
  const later = floors.slice(1);
  const out: MemberUnusedRules[] = [];
  for (const member of first.unusedRules) {
    const rules = member.rules.filter(rule =>
      later.every(floor =>
        floor.unusedRules.some(other => other.id === member.id && other.rules.some(item => item.row === rule.row)),
      ),
    );
    if (rules.length > 0) out.push({ id: member.id, rules: rules.map(rule => ({ ...rule })) });
  }
  return out;
}

// The part of a battle result that a loss fact reads.
export interface LossFactResult {
  outcome: BattleOutcome;
  firstFallen: FallenAlly | null;
  unusedRules: readonly MemberUnusedRules[];
  remainingEnemies: readonly RemainingEnemy[];
}

// One short fact about why the battle was lost, or null when it was not lost or no fact holds. The order is the
// flying enemies still standing at the loss, a row that never moved, then the first ally to fall.
export function lossFact(result: LossFactResult): string | null {
  if (result.outcome !== 'lose') return null;
  const flying = remainingFlying(result.remainingEnemies);
  if (flying > 0) return t('lossFact.flying', { n: flying });
  for (const member of result.unusedRules) {
    const rule = member.rules[0];
    if (!rule) continue;
    const className = classNameOf(member.id);
    return className
      ? t('lossFact.unused', { className, row: rule.row })
      : t('lossFact.unusedPlain', { row: rule.row });
  }
  if (result.firstFallen) {
    const className = classNameOf(result.firstFallen.id);
    const row = t(`row.${result.firstFallen.row}`);
    return className ? t('lossFact.fallen', { row, className }) : t('lossFact.fallenPlain', { row });
  }
  return null;
}

function remainingFlying(enemies: readonly RemainingEnemy[]): number {
  let count = 0;
  for (const enemy of enemies) if (enemy.traits.includes('flying')) count += enemy.count;
  return count;
}

const CLASS_KINDS: readonly ClassKind[] = ['swordsman', 'archer', 'mage', 'cleric'];

// A battle ally's id starts with its class (`mage-3`); guild member ids and scouted ids may not name a class.
export function classNameOf(id: string): string | null {
  const prefix = id.split('-')[0] as ClassKind;
  return CLASS_KINDS.includes(prefix) ? t(`class.${prefix}`) : null;
}
