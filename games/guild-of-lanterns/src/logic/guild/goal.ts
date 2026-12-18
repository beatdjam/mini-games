// The guild's next goal as one factual line: the boss gate holding the next league, the matches left to conquer it,
// or every league conquered. It reads the progress and never tells the player what to do. Everything here is
// provisional (仮).
import { t } from '@engine/core/index.ts';
import { DUNGEON_IDS } from '../../data/dungeons.ts';
import { LEAGUES, type League } from '../../data/leagues.ts';
import type { BossId, DungeonId } from '../../data/types.ts';
import { dungeonRecordOf } from './depthRecord.ts';
import { leagueProgress, type GuildProgress } from './progress.ts';
import { leagueBossGateMissing, leagueConquered } from './rewards.ts';

export type NextGoalState =
  | { kind: 'bossGate'; boss: BossId; league: League }
  | { kind: 'league'; league: League; remaining: number }
  | { kind: 'record'; dungeon: DungeonId; deepest: number };

export function nextGoalState(progress: GuildProgress): NextGoalState {
  for (const league of LEAGUES) {
    if (leagueConquered(progress.cleared, league)) continue;
    const gate = leagueBossGateMissing(league, progress.bosses);
    if (gate) return { kind: 'bossGate', boss: gate, league };
    const { won, total } = leagueProgress(progress, league);
    return { kind: 'league', league, remaining: total - won };
  }
  return deepestRecordGoal(progress);
}

// The deepest record the guild holds, across every dungeon. Ties go to the later dungeon in the table, so a guild
// with no record at all sees the deepest ground.
function deepestRecordGoal(progress: GuildProgress): NextGoalState {
  let best: { kind: 'record'; dungeon: DungeonId; deepest: number } = {
    kind: 'record',
    dungeon: DUNGEON_IDS[DUNGEON_IDS.length - 1]!,
    deepest: -1,
  };
  for (const dungeon of DUNGEON_IDS) {
    const deepest = dungeonRecordOf(progress.dungeonRecords, dungeon).deepest;
    if (deepest >= best.deepest) best = { kind: 'record', dungeon, deepest };
  }
  return best;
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
  return t('home.goalRecord', { dungeon: t(`dungeon.${goal.dungeon}`), n: goal.deepest });
}

export function nextGoal(progress: GuildProgress): string {
  return nextGoalText(nextGoalState(progress));
}
