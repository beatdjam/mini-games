// Why a battle was lost: the reasons with their fixes, and what each member and each of its rule rows did. Pure models.
import { t } from '@engine/core/index.ts';
import type { GambitCondition } from '../../data/gambits.ts';
import {
  deployedMembers,
  guildParts,
  memberActions,
  memberConditions,
  memberRank,
  type GuildProgress,
} from '../../logic/arena.ts';
import { lossReasons } from '../../logic/battle.ts';
import type { BattleResult, LossReason, LossReasonMember } from '../../logic/battle.ts';
import { memberNameText, memberPortraitUrl } from '../members.ts';

// One loss reason as the result frame shows it: heading, one-sentence body, the optional fix and the moment in the
// battle the scene button opens.
export interface ResultLossReasonModel {
  title: string;
  body: string;
  fix: string | null;
  atSec: number;
}

// One member's work in a lost match: what it dealt, took and healed, and each rule row's hits and misses.
interface ResultWorkRowModel {
  label: string;
  hits: number;
  misses: number;
}

export interface ResultWorkMemberModel {
  id: string;
  name: string;
  portrait: string | null;
  dealt: number;
  taken: number;
  heal: number;
  rows: ResultWorkRowModel[];
}

export function lossReasonModels(result: BattleResult, members: readonly LossReasonMember[]): ResultLossReasonModel[] {
  return lossReasons(result, members).map(reason => ({
    title: lossReasonText(reason.title),
    body: lossReasonText(reason.body),
    fix: reason.fix ? lossReasonText(reason.fix) : null,
    atSec: reason.atSec,
  }));
}

function lossReasonText(text: LossReason['title']): string {
  return t(text.key, text.params);
}

export function lossReasonModelsFromSaved(reasons: readonly LossReason[] | undefined): ResultLossReasonModel[] {
  if (!reasons) return [];
  return reasons.map(reason => ({
    title: lossReasonText(reason.title),
    body: lossReasonText(reason.body),
    fix: reason.fix ? lossReasonText(reason.fix) : null,
    atSec: reason.atSec,
  }));
}

export function arenaLossReasonMembers(arena: GuildProgress): LossReasonMember[] {
  const parts = guildParts(arena);
  return deployedMembers(arena).map((member, at) => {
    const rank = memberRank(arena, member.id);
    return {
      id: `${member.classKind}-${at}`,
      classKind: member.classKind,
      nameKey: member.name,
      conditions: memberConditions(parts, member, rank),
      actions: memberActions(parts, member, rank),
    };
  });
}

// The row's condition as the builder names it, including the value a valued condition carries.
function conditionText(when: GambitCondition): string {
  switch (when.kind) {
    case 'enemyCountAtLeast':
      return t('condition.enemyCountValue', { n: when.count });
    case 'enemyWeakTo':
      return t('condition.enemyWeakToValue', { element: t(`element.${when.element}`) });
    case 'allyHpBelow':
      return t('condition.allyHpBelowValue', { pct: when.pct });
    case 'selfHpBelow':
      return t('condition.selfHpBelowValue', { pct: when.pct });
    default:
      return t(`condition.${when.kind}`);
  }
}

export function arenaWorkModel(arena: GuildProgress, result: BattleResult): ResultWorkMemberModel[] {
  const events = result.history?.events ?? [];
  return deployedMembers(arena).map((member, at) => {
    const battleId = `${member.classKind}-${at}`;
    const rules = arena.rules[member.id] ?? [];
    const hits = rules.map(() => 0);
    const misses = rules.map(() => 0);
    let dealt = 0;
    let taken = 0;
    let heal = 0;
    for (const event of events) {
      if (event.actorSide === 'ally') {
        if (event.actorId !== battleId) continue;
        for (const target of event.targets) {
          dealt += target.damage;
          heal += target.heal;
        }
        if (event.rule !== null && event.rule >= 0 && event.rule < rules.length) {
          if (event.targets.length === 0) misses[event.rule]++;
          else hits[event.rule]++;
        }
      } else {
        for (const target of event.targets) if (target.id === battleId) taken += target.damage;
      }
    }
    return {
      id: member.id,
      name: memberNameText(member),
      portrait: memberPortraitUrl(member),
      dealt,
      taken,
      heal,
      rows: rules.map((rule, index) => ({
        label: t('result.workRow', {
          n: index + 1,
          condition: conditionText(rule.when),
          action: t(`action.${rule.then}`),
        }),
        hits: hits[index] ?? 0,
        misses: misses[index] ?? 0,
      })),
    };
  });
}
