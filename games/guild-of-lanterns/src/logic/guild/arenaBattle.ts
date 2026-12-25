// A match: the party, each member's rules and the mastery ranks the battle starts with, and what a win adds on the way
// back. It reads the battle module and never draws.
import { ARENA_MATCHES, ARENA_WIN_TUNE, type ArenaMatch, type ArenaPart } from '../../data/arena.ts';
import { LEAGUES, leagueAlwaysParts, matchGrantsReward, type League } from '../../data/leagues.ts';
import { ROSTER_ORDER, type GuildMember } from '../../data/roster.ts';
import { battleResult, createBattle, lossFact, type BattleOutcome, type BattleRun } from '../battle.ts';
import { arenaEnemyLevel, experienceForLevel, guildLevelCap } from '../growth.ts';
import { masteryRankCap, masterySlotBonus, masteryStatMul, newMasteryActions } from '../mastery.ts';
import { memberSlotsFor, normalizeMemberRules } from './party.ts';
import {
  deployedMembers,
  deployedSlots,
  guildParts,
  memberDef,
  memberGrowth,
  memberLevel,
  memberRank,
  normalizeGuildRules,
  openDungeons,
  refreshOpenDungeons,
  type GuildProgress,
} from './progress.ts';
import { refreshScoutCandidates } from './roster.ts';
import { memberEquipmentBonus, memberEquipmentEffects } from './equipment.ts';
import { recordMatchEndWear } from './diveWear.ts';
import { trainApprentices } from './facility.ts';
import { arenaSkillKey, dropUsedFresh, leagueConquered, type MasteryUnlock } from './rewards.ts';
import { endDownedWait, endStrandedWait } from './stranded.ts';

export interface ArenaMemberExpChange {
  id: string;
  before: number; // the experience the member held before the match
  after: number; // the experience it holds after the match
}

export interface ArenaSettle {
  outcome: BattleOutcome;
  won: boolean;
  advanced: boolean; // this win opened the next match
  match: ArenaMatch;
  rewards: readonly ArenaPart[]; // the parts this win added by itself
  conquered: readonly League[]; // leagues this win finished
  recruited: readonly GuildMember[]; // members the conquests brought
  alwaysRewards: readonly ArenaPart[]; // the rule slots and seats the conquests granted
  masteryUnlocks: readonly MasteryUnlock[]; // skills the members learned as their ranks rose
  moneyGained: number; // money the match's first win paid
  materialsGained: number; // materials the match added (none yet)
  expChanges: readonly ArenaMemberExpChange[]; // the experience of each member who fought
}

// The battle a match starts. The party, each member's rule list, the largest slot count, each member's own level and
// growth, and the mastery stat gain all come from the guild; the enemies fight at the match's league level.
export function startArenaBattle(progress: GuildProgress, index: number, seed: number): BattleRun {
  const parts = guildParts(progress);
  const members = deployedMembers(progress);
  const party = deployedSlots(progress);
  const ranks = members.map(member => memberRank(progress, member.id));
  const levels = members.map(member => memberLevel(progress, member.id));
  const growth = members.map(member => memberGrowth(progress, member.id));
  const equipment = members.map(member => memberEquipmentBonus(progress, member.id));
  const aptitude = members.map(member => member.aptitude);
  const inheritance = members.map(member => member.inheritance?.ability);
  const effects = members.map(member => memberEquipmentEffects(progress, member.id));
  const partyGambits = members.map((member, at) =>
    normalizeMemberRules(progress.rules[member.id] ?? [], parts, member, ranks[at] ?? 1),
  );
  const fallbacks = members.map(member => progress.fallbacks[member.id] ?? 'attack');
  const slotLimit = members.reduce(
    (most, member, at) => Math.max(most, memberSlotsFor(parts, member, ranks[at] ?? 1)),
    0,
  );
  return createBattle({
    enemies: ARENA_MATCHES[index].enemies,
    seed,
    levels,
    growth,
    enemyLevel: arenaEnemyLevel(index),
    party,
    partyGambits,
    fallbacks,
    slotLimit,
    masteryRanks: ranks,
    equipment,
    aptitude,
    inheritance,
    effects,
  });
}

// After a match: only a win on the open match advances. A replay win adds nothing. A win that finishes a league
// records the conquest, brings the member the league names, and opens the choice of that league's parts. A conquest
// also raises every member's mastery rank, and the ranks' skills, rule slots and stat gain come back with it.
export function finishArenaMatch(progress: GuildProgress, index: number, run: BattleRun): ArenaSettle {
  const result = battleResult(run);
  if (result.outcome === 'lose') progress.homeLossFact = lossFact(result);
  else if (result.outcome === 'win') progress.homeLossFact = null;
  const match = ARENA_MATCHES[index];
  const partyIds = deployedMembers(progress).map(member => member.id);
  const expBefore = new Map(progress.roster.map(id => [id, progress.memberExp[id] ?? 0]));
  const rankBefore = masteryRankCap(progress.conquered.length);
  let won = false;
  let advanced = false;
  if (result.outcome === 'win' && index <= progress.cleared) {
    won = true;
    if (index === progress.cleared && progress.cleared < ARENA_MATCHES.length) {
      progress.cleared++;
      advanced = true;
    }
  }
  let moneyGained = 0;
  if (won && advanced) {
    moneyGained = arenaEnemyLevel(index) * ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel;
    progress.money += moneyGained;
  }
  const rewards: readonly ArenaPart[] = advanced && matchGrantsReward(index) ? match.reward : [];
  for (const part of rewards) {
    const key = arenaSkillKey(part);
    if (key && !progress.fresh.includes(key)) progress.fresh.push(key);
  }
  const conquered: League[] = [];
  const recruited: GuildMember[] = [];
  const alwaysRewards: ArenaPart[] = [];
  const conquestsBefore = progress.conquered.length;
  if (won) {
    for (const league of LEAGUES) {
      if (!leagueConquered(progress.cleared, league)) continue;
      if (!progress.conquered.includes(league.id)) {
        progress.conquered.push(league.id);
        conquered.push(league);
        alwaysRewards.push(...leagueAlwaysParts(league));
      }
      // A recruit who left the guild for good stays gone, however often a later match is won.
      if (league.recruit && !progress.roster.includes(league.recruit) && !progress.departed.includes(league.recruit)) {
        progress.roster.push(league.recruit);
        // The fixed members keep the roster table's order; a scouted member stays behind them.
        progress.roster = [
          ...ROSTER_ORDER.filter(id => progress.roster.includes(id)),
          ...progress.roster.filter(id => !ROSTER_ORDER.includes(id)),
        ];
        // The member joins at the cap this conquest raised: the cap before it, one league back.
        const joined = experienceForLevel(guildLevelCap(progress.conquered.length - 1));
        progress.memberExp[league.recruit] = Math.max(progress.memberExp[league.recruit] ?? 0, joined);
        const member = memberDef(progress, league.recruit);
        if (member) recruited.push(member);
      }
    }
  }
  // A conquest opens the next rank for everyone, including the member it just brought.
  const rankAfter = masteryRankCap(progress.conquered.length);
  const masteryUnlocks: MasteryUnlock[] = [];
  for (const id of progress.roster) {
    const member = memberDef(progress, id);
    if (!member) continue;
    const actions = newMasteryActions(member, rankBefore, rankAfter);
    const slots = masterySlotBonus(rankAfter) - masterySlotBonus(rankBefore);
    const statGain = masteryStatMul(rankAfter) - masteryStatMul(rankBefore);
    if (actions.length > 0 || slots > 0 || statGain > 0) {
      masteryUnlocks.push({ member, rank: rankAfter, actions, slots, statGain });
    }
  }
  normalizeGuildRules(progress);
  dropUsedFresh(progress.rules, progress.fresh);
  refreshOpenDungeons(progress);
  // A conquest raises the guild's level cap, so the desk offers the next three candidates.
  if (progress.conquered.length > conquestsBefore) refreshScoutCandidates(progress);
  // The match ended, so the members waiting out a wipe have one less dive or match to wait through.
  endStrandedWait(progress);
  endDownedWait(progress);
  // So does every dungeon settle a little while the guild fought in the arena.
  recordMatchEndWear(progress.dungeonWear, openDungeons(progress));
  // So did every teacher's apprentice have its lesson. The last inheritance's home line gives way to a new one.
  progress.homeInheritanceFact = null;
  trainApprentices(progress);
  // The fighters always get a line, and any other member whose experience changed (an apprentice's lesson) does too.
  const expIds = [...partyIds];
  for (const id of progress.roster) {
    if (expIds.includes(id) || !expBefore.has(id)) continue;
    if ((progress.memberExp[id] ?? 0) > (expBefore.get(id) ?? 0)) expIds.push(id);
  }
  const expChanges = expIds.map(id => {
    const before = expBefore.get(id) ?? 0;
    return { id, before, after: progress.memberExp[id] ?? before };
  });
  return {
    outcome: result.outcome,
    won,
    advanced,
    match,
    rewards,
    conquered,
    recruited,
    alwaysRewards,
    masteryUnlocks,
    moneyGained,
    materialsGained: 0,
    expChanges,
  };
}
