// The guild's next goal as one factual line: the boss gate holding the next league, the matches left to conquer it,
// or every league conquered. It reads the progress and never tells the player what to do. Everything here is
// provisional (仮).
import { t } from '@engine/core/index.ts';
import { BOSSES } from '../../data/bosses.ts';
import { LEAGUES } from '../../data/leagues.ts';
import { leagueProgress, type GuildProgress } from './progress.ts';
import { leagueBossGateMissing, leagueConquered } from './rewards.ts';

export function nextGoal(progress: GuildProgress): string {
  for (const league of LEAGUES) {
    if (leagueConquered(progress.cleared, league)) continue;
    const gate = leagueBossGateMissing(league, progress.bosses);
    if (gate) {
      return t('home.goalBossGate', {
        boss: t(`enemy.${BOSSES[gate].enemy}`),
        league: t(`league.${league.id}.short`),
      });
    }
    const { won, total } = leagueProgress(progress, league);
    return t('home.goalLeague', { league: t(`league.${league.id}`), n: total - won });
  }
  return t('home.goalAllConquered');
}
