// The words every result shares: the headline, the battle's facts, what the money and the next goal did, and the report of
// who fell and which rows never moved. Pure models.
import { pct, t } from '@engine/core/index.ts';
import type { GuildProgress } from '../../logic/arena.ts';
import { classNameOf } from '../../logic/battle.ts';
import type { BattleOutcome, BattleResult, FallenAlly, MemberUnusedRules, RemainingEnemy } from '../../logic/battle.ts';
import type { DiveEnd, DiveResult } from '../../logic/dive.ts';
import { nextGoalState, nextGoalText } from '../../logic/guild/goal.ts';

export interface ResultHeadlineModel {
  text: string;
  tone: BattleOutcome;
}

// The result's money before and after, and the next goal as it moved or stayed.
export interface ResultProgressModel {
  money: string;
  goal: string;
}

export function resultProgressModel(
  beforeMoney: number,
  afterMoney: number,
  before: GuildProgress,
  after: GuildProgress,
): ResultProgressModel {
  return {
    money: t('result.moneyChange', { before: beforeMoney, after: afterMoney }),
    goal: resultGoalLine(before, after),
  };
}

function resultGoalLine(before: GuildProgress, after: GuildProgress): string {
  const beforeGoal = nextGoalState(before);
  const afterGoal = nextGoalState(after);
  if (beforeGoal.kind === 'league' && afterGoal.kind === 'league' && beforeGoal.league.id === afterGoal.league.id) {
    if (afterGoal.remaining < beforeGoal.remaining) {
      return t('result.goalLeagueMove', {
        league: t(`league.${afterGoal.league.id}`),
        before: beforeGoal.remaining,
        after: afterGoal.remaining,
      });
    }
    return t('result.goalUnchanged', { goal: nextGoalText(afterGoal) });
  }
  if (beforeGoal.kind === 'record' && afterGoal.kind === 'record' && beforeGoal.dungeon === afterGoal.dungeon) {
    if (afterGoal.deepest > beforeGoal.deepest) {
      return t('result.goalRecordMove', {
        dungeon: t(`dungeon.${afterGoal.dungeon}`),
        before: beforeGoal.deepest,
        after: afterGoal.deepest,
      });
    }
    return t('result.goalUnchanged', { goal: nextGoalText(afterGoal) });
  }
  const beforeText = nextGoalText(beforeGoal);
  const afterText = nextGoalText(afterGoal);
  if (beforeText === afterText) return t('result.goalUnchanged', { goal: afterText });
  return t('result.goalMove', { before: beforeText, after: afterText });
}

export function resultHeadlineModel(outcome: BattleOutcome): ResultHeadlineModel {
  return { text: t(`result.${outcome}`), tone: outcome };
}

// A dive's headline keeps the battle's three tones: a clear is a win, a wipe a loss, a return a draw.
export function diveHeadlineModel(end: DiveEnd): ResultHeadlineModel {
  return {
    text: t(`dive.end.${end}`),
    tone: end === 'clear' ? 'win' : end === 'wipe' ? 'lose' : 'draw',
  };
}

// The battle's two facts, as the result frame shows them.
export function resultFactsModel(result: BattleResult): string[] {
  return [
    t('result.time', { sec: result.sec.toFixed(1) }),
    t('result.hp', { ally: pct(result.allyHpRatio), enemy: pct(result.enemyHpRatio) }),
  ];
}

// The report's lines for a loss: the first ally to fall, the enemies still standing and every row that never moved,
// as plain statements. It also carries the battle slot index of the first member with an unused row, so Rebuild can
// open that member's rules.
export interface ResultReportModel {
  firstFallen: string | null;
  remainingEnemies: string | null;
  unusedRules: string[];
  unusedMemberIndex: number | null;
}

interface ResultReportInput {
  firstFallen: FallenAlly | null;
  unusedRules: readonly MemberUnusedRules[];
  remainingEnemies?: readonly RemainingEnemy[];
}

export function resultReportModel(input: ResultReportInput): ResultReportModel | null {
  const firstFallen = input.firstFallen ? firstFallenLine(input.firstFallen) : null;
  const remainingEnemies = remainingEnemiesLine(input.remainingEnemies ?? []);
  const unusedRules: string[] = [];
  for (const member of input.unusedRules) {
    const className = classNameOf(member.id);
    for (const rule of member.rules) {
      unusedRules.push(
        className
          ? t('result.unusedRule', { className, row: rule.row })
          : t('result.unusedRulePlain', { row: rule.row }),
      );
    }
  }
  if (firstFallen === null && remainingEnemies === null && unusedRules.length === 0) return null;
  return {
    firstFallen,
    remainingEnemies,
    unusedRules,
    unusedMemberIndex: unusedMemberIndex(input.unusedRules),
  };
}

function firstFallenLine(fallen: FallenAlly): string {
  const className = classNameOf(fallen.id);
  const row = t(`row.${fallen.row}`);
  return className ? t('result.firstFallen', { className, row }) : t('result.firstFallenPlain', { row });
}

function remainingEnemiesLine(enemies: readonly RemainingEnemy[]): string | null {
  if (enemies.length === 0) return null;
  const join = t('result.listJoin');
  const parts = enemies.map(enemy => {
    const name = t(`enemy.${enemy.kind}`);
    const traits = enemy.traits.map(trait => t(`trait.${trait}`)).join(join);
    return traits
      ? t('result.remainingEnemyTraits', { name, n: enemy.count, traits })
      : t('result.remainingEnemy', { name, n: enemy.count });
  });
  return t('result.remainingEnemies', { enemies: parts.join(join) });
}

// The battle's ids end with the party slot index (`archer-1`), the same order the build screen lists its members in.
function unusedMemberIndex(groups: readonly MemberUnusedRules[]): number | null {
  const group = groups.find(member => member.rules.length > 0);
  if (!group || !classNameOf(group.id)) return null;
  const at = Number(group.id.slice(group.id.lastIndexOf('-') + 1));
  return Number.isInteger(at) && at >= 0 ? at : null;
}

// A wiped dive's report: the first ally to fall on its last (wiped) floor, and the rows unused on every floor.
export function diveReportModel(result: DiveResult): ResultReportModel | null {
  if (result.end !== 'wipe') return null;
  const wipeFloor = result.floors[result.floors.length - 1];
  return resultReportModel({ firstFallen: wipeFloor?.firstFallen ?? null, unusedRules: result.unusedRules });
}
