// The result of one battle: the trial's, and the league match's with its rewards, loss reasons and sounds. Pure models.
import { pct, t } from '@engine/core/index.ts';
import type { ArenaMatch } from '../../data/arena.ts';
import type { JingleKind } from '../../data/music.ts';
import type { EncounterId } from '../../data/types.ts';
import { guildLevelCap, type ArenaSettle, type GuildProgress } from '../../logic/arena.ts';
import type { BattleResult } from '../../logic/battle.ts';
import {
  type FightActionsModel,
  type ResultNextModel,
  homeNextModel,
  resultNextModel,
  arenaActionsModel,
} from './nextModel.ts';
import {
  type ResultHeadlineModel,
  type ResultProgressModel,
  resultProgressModel,
  resultHeadlineModel,
  resultFactsModel,
  type ResultReportModel,
  resultReportModel,
} from './reportModel.ts';
import {
  type ResultLossReasonModel,
  type ResultWorkMemberModel,
  lossReasonModels,
  arenaLossReasonMembers,
  arenaWorkModel,
} from './lossModel.ts';
import {
  type ConquestModel,
  conquestModel,
  type RewardModel,
  rewardModel,
  type ArenaGainModel,
  arenaGainsModel,
} from './rewardModel.ts';

// The battle result's words: the headline, the encounter's name and the time and the two sides' remaining HP.
export interface BattleResultModel {
  headline: ResultHeadlineModel;
  match: string;
  facts: string[];
  report: ResultReportModel | null;
  progress: ResultProgressModel | null;
  next: ResultNextModel;
}

export function battleResultModel(result: BattleResult, encounter: EncounterId): BattleResultModel {
  return {
    headline: resultHeadlineModel(result.outcome),
    match: t(`encounter.${encounter}`),
    facts: resultFactsModel(result),
    report: result.outcome === 'lose' ? resultReportModel(result) : null,
    progress: null,
    next: homeNextModel(),
  };
}

// The sound the reward's frame schedules: the conquest jingle and the companions, then the new skills.
export interface ArenaResultSound {
  conquered: boolean;
  recruited: number;
  unlocks: number;
  rewards: number;
}

// The league match's result: the battle's words, the next match, the win's changes, the conquest and the parts the win
// added.
export interface ArenaResultModel {
  headline: ResultHeadlineModel;
  match: string;
  facts: string[];
  report: ResultReportModel | null;
  enemyLeft: string | null;
  reasons: ResultLossReasonModel[];
  work: ResultWorkMemberModel[];
  progress: ResultProgressModel;
  gains: ArenaGainModel | null;
  conquest: ConquestModel | null;
  reward: RewardModel | null;
  notes: string[];
  actions: FightActionsModel;
  next: ResultNextModel;
  trial: string | null;
  jingle: JingleKind | null;
  sound: ArenaResultSound;
}

export interface ArenaResultInput {
  arena: GuildProgress;
  result: BattleResult;
  settle: ArenaSettle;
  // The match the result shows and the open match the win leads to, if any.
  match: ArenaMatch | null;
  nextMatch: ArenaMatch | null;
  // How many opponents the build shows, for a skill's explanation.
  opponentCount: number;
}

export function arenaResultModel(input: ArenaResultInput): ArenaResultModel {
  const facts = resultFactsModel(input.result);
  if (input.nextMatch) facts.push(t('arena.nextMatch', { match: t(`arena.match.${input.nextMatch.id}`) }));
  const capRaised =
    guildLevelCap(input.arena.conquered.length) >
    guildLevelCap(Math.max(0, input.arena.conquered.length - input.settle.conquered.length));
  const conquest =
    input.settle.recruited.length || input.settle.alwaysRewards.length || capRaised
      ? conquestModel(
          input.arena,
          input.settle.recruited,
          input.settle.alwaysRewards,
          input.settle.masteryUnlocks,
          input.settle.conquered.length,
        )
      : null;
  const reward = input.settle.rewards.length ? rewardModel(input.settle.rewards, input.opponentCount) : null;
  const notes: string[] = [];
  // A win that advanced is the match's first win, so the words follow the progress before this settle. Any other win
  // is a replay, and only a match that carries a reward can say the reward was already taken.
  if (input.settle.won) {
    if (!input.settle.advanced) {
      notes.push(t('arena.replayWon'));
      if (input.match && input.match.reward.length > 0) notes.push(t('arena.replayRewardTaken'));
    }
  } else {
    notes.push(t('arena.loseHint'));
  }
  // Name each league the win finished under the reward frame.
  for (const league of input.settle.conquered) {
    notes.push(t('guild.conqueredLine', { league: t(`league.${league.id}`) }));
  }
  const beforeArena: GuildProgress = {
    ...input.arena,
    cleared: input.settle.advanced ? Math.max(0, input.arena.cleared - 1) : input.arena.cleared,
    conquered: input.arena.conquered.slice(
      0,
      Math.max(0, input.arena.conquered.length - input.settle.conquered.length),
    ),
  };
  const lose = input.result.outcome === 'lose';
  const reasons = lose ? lossReasonModels(input.result, arenaLossReasonMembers(input.arena)) : [];
  return {
    headline: resultHeadlineModel(input.result.outcome),
    match: input.match ? t(`arena.match.${input.match.id}`) : '',
    facts,
    report: lose ? resultReportModel(input.result) : null,
    enemyLeft: lose ? t('result.enemyLeft', { pct: pct(input.result.enemyHpRatio) }) : null,
    reasons,
    work: lose ? arenaWorkModel(input.arena, input.result) : [],
    progress: resultProgressModel(
      input.arena.money - input.settle.moneyGained,
      input.arena.money,
      beforeArena,
      input.arena,
    ),
    gains: arenaGainsModel(input.arena, input.settle),
    conquest,
    reward,
    notes,
    actions: arenaActionsModel(input.settle, input.nextMatch !== null),
    next: resultNextModel(input.arena, { dive: false, end: null, conquered: input.settle.conquered.length > 0 }),
    trial: input.result.outcome === 'lose' ? t('arena.trialRate') : null,
    jingle:
      input.settle.conquered.length > 0
        ? 'conquest'
        : input.result.outcome === 'win'
          ? 'win'
          : input.result.outcome === 'lose'
            ? 'lose'
            : null,
    sound: {
      conquered: input.settle.conquered.length > 0,
      recruited: input.settle.recruited.length,
      unlocks: input.settle.masteryUnlocks.length,
      rewards: input.settle.rewards.length,
    },
  };
}
