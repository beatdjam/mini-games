// The guild's next goal as one factual line: the boss gate holding the next league, the matches left to conquer it,
// or every league conquered. It reads the progress and never tells the player what to do. Everything here is
// provisional (仮).
import { t } from '@engine/core/index.ts';
import { LEAGUES, type League } from '../../data/leagues.ts';
import type { BossId } from '../../data/types.ts';
import { leagueProgress, type GuildProgress } from './progress.ts';
import { leagueBossGateMissing, leagueConquered } from './rewards.ts';

export type NextGoalState =
  | { kind: 'bossGate'; boss: BossId; league: League }
  | { kind: 'league'; league: League; remaining: number }
  | { kind: 'all' };

export function nextGoalState(progress: GuildProgress): NextGoalState {
  for (const league of LEAGUES) {
    if (leagueConquered(progress.cleared, league)) continue;
    const gate = leagueBossGateMissing(league, progress.bosses);
    if (gate) return { kind: 'bossGate', boss: gate, league };
    const { won, total } = leagueProgress(progress, league);
    return { kind: 'league', league, remaining: total - won };
  }
  return { kind: 'all' };
}

export function nextGoalText(goal: NextGoalState): string {
  if (goal.kind === 'bossGate') {
    return t('home.goalBossGate', {
      boss: t(`enemy.${goal.boss}`),
      league: t(`league.${goal.league.id}.short`),
    });
  }
  if (goal.kind === 'league') {
    return t('home.goalLeague', { league: t(`league.${goal.league.id}`), n: goal.remaining });
  }
  return t('home.goalAllConquered');
}

export function nextGoal(progress: GuildProgress): string {
  return nextGoalText(nextGoalState(progress));
}
