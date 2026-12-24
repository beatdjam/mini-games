// The one place the home's receptionist points to next, chosen from the guild's progress alone: the destination, the
// parent tab that holds it, a short spoken reason and the button's words. The order and the boundaries live in the one
// table below. Everything here is provisional (仮).
import { t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { BOSSES } from '../../data/bosses.ts';
import { DUNGEON_IDS, DUNGEONS } from '../../data/dungeons.ts';
import { equipmentItem, itemUsableBy, type EquipmentItem } from '../../data/equipment.ts';
import { LEAGUES, leagueOfMatch, type League } from '../../data/leagues.ts';
import type { BossId, DungeonId } from '../../data/types.ts';
import { arenaEnemyLevel, guildLevelCap } from '../growth.ts';
import { teacherCap, teacherEligible } from './facility.ts';
import { nextGoalState } from './goal.ts';
import {
  deployedMembers,
  divingMemberIds,
  memberDef,
  memberLevel,
  openDungeons,
  type GuildProgress,
} from './progress.ts';
import { rescueRequests } from './rescue.ts';
import { leagueBossGateMissing, leagueConquered } from './rewards.ts';
import { memberAtPersonalCap } from './roster.ts';

// Where the receptionist's way in goes. The guild's parent tab is named beside it so the tab can carry the next-stop mark.
export type GuideParent = 'leagues' | 'dungeons' | 'roster' | 'guild';

export type GuideTarget =
  | { kind: 'dungeon'; dungeon: DungeonId; rescueFloor?: number }
  | { kind: 'dive'; index: number }
  | { kind: 'match'; league: string; match: number }
  | { kind: 'facilities' }
  | { kind: 'member'; member: string };

export type GuideKind = 'rescue' | 'dive' | 'loss' | 'boss' | 'training' | 'equip' | 'grow' | 'nextMatch' | 'record';

export interface HomeGuide {
  kind: GuideKind;
  parent: GuideParent;
  target: GuideTarget;
  text: string;
  label: string;
}

// The next match still to win: the first league not conquered and its first open match. A guild past every league has
// none.
export function nextMatch(arena: GuildProgress): { league: League; index: number } | null {
  for (const league of LEAGUES) {
    if (leagueConquered(arena.cleared, league)) continue;
    const indexes = leagueMatchIndexesOf(league);
    return { league, index: indexes.find(index => index >= arena.cleared) ?? indexes[0] ?? 0 };
  }
  return null;
}

function leagueMatchIndexesOf(league: League): number[] {
  return league.matchIds
    .map(id => ARENA_MATCHES.findIndex(match => match.id === id))
    .filter(index => index >= 0)
    .sort((a, b) => a - b);
}

// The dungeon whose floors hold a boss's encounter: the ground the boss waits at the bottom of.
export function bossDungeon(boss: BossId): DungeonId | null {
  const encounter = BOSSES[boss].encounter;
  return DUNGEON_IDS.find(id => DUNGEONS[id].floors.includes(encounter)) ?? null;
}

// The open dungeon whose level is closest to the guild's cap, below it first: the deepest ground it has opened. When
// every open dungeon stands above the cap, the lowest one is the way in.
export function homeDungeon(arena: GuildProgress, cap: number): DungeonId | null {
  const open = openDungeons(arena);
  if (open.length === 0) return null;
  const sorted = [...open].sort((a, b) => DUNGEONS[b].level - DUNGEONS[a].level);
  return sorted.find(id => DUNGEONS[id].level <= cap) ?? sorted[sorted.length - 1]!;
}

function rescueCandidates(arena: GuildProgress) {
  return rescueRequests(arena)
    .map(request => ({
      ...request,
      left: Math.min(...request.members.map(id => arena.stranded[id]?.left ?? Number.POSITIVE_INFINITY)),
    }))
    .filter(request => Number.isFinite(request.left))
    .sort(
      (a, b) => a.left - b.left || DUNGEON_IDS.indexOf(a.dungeon) - DUNGEON_IDS.indexOf(b.dungeon) || a.floor - b.floor,
    );
}

function activeDives(arena: GuildProgress): { index: number; dive: GuildProgress['dives'][number] }[] {
  return arena.dives
    .map((dive, index) => ({ index, dive }))
    .filter(entry => !entry.dive.end)
    .sort(
      (a, b) =>
        DUNGEON_IDS.indexOf(a.dive.dungeon) - DUNGEON_IDS.indexOf(b.dive.dungeon) ||
        a.dive.floorIndex - b.dive.floorIndex,
    );
}

function lastMatchTarget(arena: GuildProgress): { league: string; match: number } {
  const next = nextMatch(arena);
  if (next) return { league: next.league.id, match: next.index };
  const index = ARENA_MATCHES.length - 1;
  const league = leagueOfMatch(index) ?? LEAGUES[LEAGUES.length - 1]!;
  return { league: league.id, match: index };
}

function retireCandidate(arena: GuildProgress): string | null {
  for (const id of arena.roster) {
    if (!memberDef(arena, id)) continue;
    if (arena.retired.includes(id) || arena.teachers.includes(id)) continue;
    if (!memberAtPersonalCap(arena, id)) continue;
    if (!teacherEligible(arena, id)) continue;
    if (Object.values(arena.apprentices).includes(id)) continue;
    return id;
  }
  return null;
}

function equipCandidate(arena: GuildProgress): { memberId: string; item: EquipmentItem } | null {
  const diving = divingMemberIds(arena);
  for (const id of arena.roster) {
    const member = memberDef(arena, id);
    if (!member || diving.includes(id)) continue;
    for (const raw of arena.warehouse) {
      const item = equipmentItem(raw);
      if (item && itemUsableBy(item, member.classKind)) return { memberId: id, item };
    }
  }
  return null;
}

function averageLevel(arena: GuildProgress): number {
  const members = deployedMembers(arena);
  if (members.length === 0) return 0;
  return members.reduce((sum, member) => sum + memberLevel(arena, member.id), 0) / members.length;
}

function levelText(level: number): string {
  return Number.isInteger(level) ? String(level) : level.toFixed(1);
}

// The conditions in top-to-bottom order: the first row that applies names the next place. Each row keeps its boundary
// beside its destination and words, so the order and the edges are read in one table.
interface GuideRule {
  kind: GuideKind;
  build(arena: GuildProgress): HomeGuide | null;
}

export const HOME_GUIDE_RULES: readonly GuideRule[] = [
  {
    kind: 'rescue',
    build: arena => {
      const request = rescueCandidates(arena)[0];
      if (!request) return null;
      const floorText = t('dungeon.floorLabel', { dungeon: t(`dungeon.${request.dungeon}`), floor: request.floor });
      return {
        kind: 'rescue',
        parent: 'dungeons',
        target: { kind: 'dungeon', dungeon: request.dungeon, rescueFloor: request.floor },
        text: t('home.guideRescue', { floorText, n: request.members.length }),
        label: t('home.guideRescueGo'),
      };
    },
  },
  {
    kind: 'dive',
    build: arena => {
      const active = activeDives(arena)[0];
      if (!active) return null;
      const floor = Math.min(active.dive.floorIndex + 1, DUNGEONS[active.dive.dungeon].floors.length);
      const floorText = t('dungeon.floorLabel', {
        dungeon: t(`dungeon.${active.dive.dungeon}`),
        floor,
      });
      return {
        kind: 'dive',
        parent: 'dungeons',
        target: { kind: 'dive', index: active.index },
        text: t('home.guideDive', { floorText }),
        label: t('home.guideDiveGo'),
      };
    },
  },
  {
    kind: 'loss',
    build: arena => {
      if (arena.homeLossFact === null) return null;
      const match = lastMatchTarget(arena);
      return {
        kind: 'loss',
        parent: 'leagues',
        target: { kind: 'match', league: match.league, match: match.match },
        text: t('home.guideLoss', {
          match: t(`arena.match.${ARENA_MATCHES[match.match]!.id}`),
          fact: arena.homeLossFact,
        }),
        label: t('home.guideLossGo'),
      };
    },
  },
  {
    kind: 'boss',
    build: arena => {
      const goal = nextGoalState(arena);
      if (goal.kind !== 'bossGate') return null;
      const dungeon = bossDungeon(goal.boss);
      if (!dungeon) return null;
      return {
        kind: 'boss',
        parent: 'dungeons',
        target: { kind: 'dungeon', dungeon },
        text: t('home.guideBoss', { boss: t(`enemy.${goal.boss}`), dungeon: t(`dungeon.${dungeon}`) }),
        label: t('home.goDungeon', { dungeon: t(`dungeon.${dungeon}`) }),
      };
    },
  },
  {
    kind: 'training',
    build: arena => {
      const id = retireCandidate(arena);
      if (!id) return null;
      if (arena.teachers.length >= teacherCap(arena)) return null;
      return {
        kind: 'training',
        parent: 'guild',
        target: { kind: 'facilities' },
        text: t('home.guideTraining', { name: t(memberDef(arena, id)!.name) }),
        label: t('home.guideTrainingGo'),
      };
    },
  },
  {
    kind: 'equip',
    build: arena => {
      const found = equipCandidate(arena);
      if (!found) return null;
      return {
        kind: 'equip',
        parent: 'roster',
        target: { kind: 'member', member: found.memberId },
        text: t('home.guideEquip', {
          item: t(found.item.name),
          name: t(memberDef(arena, found.memberId)!.name),
        }),
        label: t('home.guideEquipGo'),
      };
    },
  },
  {
    kind: 'grow',
    build: arena => {
      const next = nextMatch(arena);
      if (!next) return null;
      if (leagueBossGateMissing(next.league, arena.bosses)) return null;
      const cap = guildLevelCap(arena.conquered.length);
      const target = Math.min(arenaEnemyLevel(next.index), cap);
      const average = averageLevel(arena);
      if (average >= target) return null;
      const dungeon = homeDungeon(arena, cap);
      if (!dungeon) return null;
      return {
        kind: 'grow',
        parent: 'dungeons',
        target: { kind: 'dungeon', dungeon },
        text: t('home.guideGrow', {
          match: t(`arena.match.${ARENA_MATCHES[next.index]!.id}`),
          target: levelText(target),
          average: levelText(average),
          dungeon: t(`dungeon.${dungeon}`),
        }),
        label: t('home.guideGrowGo'),
      };
    },
  },
  {
    kind: 'nextMatch',
    build: arena => {
      const next = nextMatch(arena);
      if (!next) return null;
      if (leagueBossGateMissing(next.league, arena.bosses)) return null;
      return {
        kind: 'nextMatch',
        parent: 'leagues',
        target: { kind: 'match', league: next.league.id, match: next.index },
        text: t('home.guideNext', { match: t(`arena.match.${ARENA_MATCHES[next.index]!.id}`) }),
        label: t('home.guideNextGo'),
      };
    },
  },
  {
    kind: 'record',
    build: arena => {
      const goal = nextGoalState(arena);
      if (goal.kind !== 'record') return null;
      return {
        kind: 'record',
        parent: 'dungeons',
        target: { kind: 'dungeon', dungeon: goal.dungeon },
        text: t('home.guideRecord', {
          dungeon: t(`dungeon.${goal.dungeon}`),
          deepest: goal.deepest,
        }),
        label: t('home.guideRecordGo'),
      };
    },
  },
];

// The first row that applies names the next place. Every guild has one: either a league still to conquer or, past every
// league, the deepest ground to aim past.
export function homeGuide(arena: GuildProgress): HomeGuide {
  for (const rule of HOME_GUIDE_RULES) {
    const guide = rule.build(arena);
    if (guide) return guide;
  }
  const goal = nextGoalState(arena);
  const dungeon = goal.kind === 'record' ? goal.dungeon : (DUNGEON_IDS[0] ?? 'forest');
  return {
    kind: 'record',
    parent: 'dungeons',
    target: { kind: 'dungeon', dungeon },
    text: t('home.guideRecord', { dungeon: t(`dungeon.${dungeon}`), deepest: 0 }),
    label: t('home.guideRecordGo'),
  };
}
