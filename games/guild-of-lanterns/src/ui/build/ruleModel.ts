// What a rule row says and offers: its sentence, the marks on its action, why it is never read, and the choices of its two
// pickers. Pure models; screens/rules.ts draws them.
import { t } from '@engine/core/index.ts';
import { ENEMIES } from '../../data/enemies.ts';
import {
  COMMON_ACTIONS,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
} from '../../data/gambits.ts';
import { GAMBIT_TUNE } from '../../data/tune.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import type { Element, EnemySpawn, PartySlot } from '../../data/types.ts';
import { elementMatchups, elementOfAction } from '../../logic/elements.ts';
import { deadRules, type DeadRuleReason } from '../../logic/gambit.ts';
import { makeCondition } from '../save.ts';

// The words a rule uses: the opponents whose attributes put the strong and weak marks on an action, and whether a
// condition or action is new to the guild's rewards.
export interface RuleTextInput {
  opponents: readonly EnemySpawn[];
  conditionFresh(kind: ConditionKind): boolean;
  actionFresh(action: ActionKind): boolean;
}

// One row of a member's rules: what it says, why it is never read, and which way it may move.
export interface RuleRowModel {
  slotIndex: number;
  rule: GambitRule;
  sentence: string;
  dead: DeadRuleReason | null;
  fallthrough: boolean;
  upDisabled: boolean;
  downDisabled: boolean;
}

interface RuleRowsInput {
  rules: readonly GambitRule[];
  classKind: PartySlot['classKind'];
  slotCount: number;
  text: RuleTextInput;
}

// A group of actions in the action picker: the member's own skills first, then the actions every class carries.
interface ActionGroupModel {
  key: 'builder.skillGroup' | 'builder.commonGroup';
  kinds: readonly ActionKind[];
}

// The member's rules as rows, top to bottom. A row under one that always holds and always runs is never read, and so
// is a row that repeats the condition and action above it.
export function ruleRowsModel(input: RuleRowsInput): RuleRowModel[] {
  const dead = deadRules(input.rules, input.classKind);
  const rows: RuleRowModel[] = [];
  for (let slotIndex = 0; slotIndex < input.slotCount; slotIndex++) {
    const rule = input.rules[slotIndex];
    if (!rule) continue;
    rows.push({
      slotIndex,
      rule,
      sentence: ruleSentence(rule.when, rule.then, input.text),
      dead: dead[slotIndex] ?? null,
      fallthrough: slotIndex > 0,
      upDisabled: slotIndex === 0,
      downDisabled: slotIndex >= input.slotCount - 1,
    });
  }
  return rows;
}

// The actions the picker offers, split into the member's own skills and the common actions, each in table order.
export function actionGroups(actions: readonly ActionKind[]): ActionGroupModel[] {
  const groups: ActionGroupModel[] = [
    {
      key: 'builder.skillGroup',
      kinds: actions.filter(action => !COMMON_ACTIONS.includes(action)),
    },
    {
      key: 'builder.commonGroup',
      kinds: actions.filter(action => COMMON_ACTIONS.includes(action)),
    },
  ];
  return groups.filter(group => group.kinds.length > 0);
}

// The number steps a valued condition offers, keeping the value a saved rule carries even when the table lacks it.
function conditionSteps(steps: readonly number[], current: number | null): number[] {
  const values = [...steps];
  if (current !== null && !values.includes(current)) values.push(current);
  return values.sort((a, b) => a - b);
}

// A condition's key in the dropdown: the kind alone, or the kind with the number it carries folded in.
export function conditionKey(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'enemyCountAtLeast':
      return `${condition.kind}:${condition.count}`;
    case 'enemyWeakTo':
      return `${condition.kind}:${condition.element}`;
    case 'allyHpBelow':
    case 'selfHpBelow':
      return `${condition.kind}:${condition.pct}`;
    default:
      return condition.kind;
  }
}

// The dropdown's choices: a condition that carries a number appears once per number, so one pick sets both. The
// kinds and elements come from the member the rows belong to.
export function conditionChoices(
  current: GambitCondition,
  kinds: readonly ConditionKind[],
  elements: readonly Element[],
): GambitCondition[] {
  const choices: GambitCondition[] = [];
  for (const kind of kinds) {
    switch (kind) {
      case 'enemyCountAtLeast':
        for (const count of conditionSteps(GAMBIT_TUNE.enemyCounts, current.kind === kind ? current.count : null))
          choices.push({ kind, count });
        break;
      case 'enemyWeakTo':
        for (const element of elements) choices.push({ kind, element });
        break;
      case 'allyHpBelow':
      case 'selfHpBelow':
        for (const pct of conditionSteps(VIEW_TUNE.hpPctSteps, current.kind === kind ? current.pct : null))
          choices.push({ kind, pct });
        break;
      default:
        choices.push(makeCondition(kind, current));
    }
  }
  return choices;
}

// The words of a condition, with the value it carries folded in: "an ally at or below 25% HP", not a bare "n".
export function conditionName(condition: GambitCondition): string {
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

export function conditionLabel(condition: GambitCondition, fresh: boolean): string {
  const name = conditionName(condition);
  return fresh ? `${name} ${t('builder.new')}` : name;
}

// A rule's first-line words, shared by the builder row and the roster's summary so both say the same thing.
export function ruleSentence(when: GambitCondition, then: ActionKind, text: RuleTextInput): string {
  return `${conditionLabel(when, text.conditionFresh(when.kind))} ${t('builder.ruleArrow')} ${actionLabel(then, text)}`;
}

type EffectMark = 'strong' | 'weak';

// Whether the attribute finds a weak opponent (◎), only opponents that shrug it off (△), or neither.
export function actionEffect(element: Element | null, opponents: readonly EnemySpawn[]): EffectMark | null {
  if (!element) return null;
  let strong = false;
  let weak = false;
  let neutral = false;
  for (const spawn of opponents) {
    const defender = ENEMIES[spawn.kind].element;
    if (!defender) {
      neutral = true;
      continue;
    }
    const match = elementMatchups(defender);
    if (match.strong.includes(element)) strong = true;
    else if (match.weak.includes(element)) weak = true;
    else neutral = true;
  }
  if (strong) return 'strong';
  if (weak && !neutral) return 'weak';
  return null;
}

export function effectSymbol(mark: EffectMark | null): string {
  return mark === 'strong' ? '◎' : mark === 'weak' ? '△' : '';
}

export function actionLabel(action: ActionKind, text: RuleTextInput): string {
  const mark = effectSymbol(actionEffect(elementOfAction(action), text.opponents));
  const name = t(`action.${action}`);
  const label = mark ? `${name} ${mark}` : name;
  return text.actionFresh(action) ? `${label} ${t('builder.new')}` : label;
}

// The row's sentence, shared by its dataset and the fight card's chip title.
export function fallbackSentence(action: ActionKind, text: RuleTextInput): string {
  return `${t('builder.ruleOther')} ${t('builder.ruleArrow')} ${actionLabel(action, text)}`;
}
