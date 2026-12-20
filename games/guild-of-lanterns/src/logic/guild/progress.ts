// The guild's state: what a new guild starts with, the dungeons its conquests open, and the members who are ready to
// go out. It reads the tables and never draws.
import { DUNGEON_IDS, DUNGEONS } from '../../data/dungeons.ts';
import type { ActionKind, GambitRule } from '../../data/gambits.ts';
import { leagueMatchIndexes, type League } from '../../data/leagues.ts';
import { INITIAL_MEMBERS, INITIAL_PARTY, memberConditionKinds, type GuildMember } from '../../data/roster.ts';
import { WIPE_TUNE } from '../../data/dive.ts';
import { SCOUT_TUNE, START_TUNE, type InheritanceKind } from '../../data/guild.ts';
import { EQUIPMENT_ITEMS, type EquipmentLoadout } from '../../data/equipment.ts';
import type { BossId, DungeonId, PartySlot } from '../../data/types.ts';
import type { GrowthKind } from '../../data/growth.ts';
import type { DiveParty, GuildDive, SettledDive } from '../dive.ts';
import {
  experienceForLevel,
  guildLevelCap,
  levelForExperience,
  levelProgress,
  memberGrowthKind,
  memberLevelCap,
  memberPersonalCap,
  type LevelProgress,
} from '../growth.ts';
import { masteryRankCap } from '../mastery.ts';
import { memberActions, memberRow, memberSeat, normalizeFormation, normalizeMemberRules, seatOrder } from './party.ts';
import { guildMembers, newGuildSeed, takenFor } from './memberPool.ts';
import { arenaParts, partySeats, type ArenaParts, type ArenaSkillKind } from './rewards.ts';
import { zeroDungeonWear } from './diveWear.ts';
import { zeroDungeonRecords, type DungeonRecord } from './depthRecord.ts';
import { scoutCandidates, type ScoutCandidate } from './scout.ts';

// A member left behind by a wipe: where it fell and how many other dives or matches it may wait through. A rescued
// member waits at the guild for a revive instead.
export interface StrandedMember {
  dungeon: DungeonId;
  floor: number; // 1-based floor the member fell on
  left: number; // other dives or matches that may end before the member is lost
}

// The inheritance one teacher is passing to its apprentice now: which kind, the skill picked for it, the stages that
// are open and the finished dives or matches towards the next one.
export interface ActiveInheritance {
  kind: InheritanceKind;
  pick?: ActionKind;
  stage: number;
  rounds: number;
}

// The guild's whole state: the arena's cleared count, the conquered leagues, the members, who is out, the rules each
// member keeps, and the archive's new parts. The save holds all of it.
export interface GuildProgress {
  cleared: number;
  conquered: string[]; // league ids
  bosses: BossId[]; // the bosses the guild has defeated, by id
  roster: string[]; // member ids the guild has
  arenaParty: DiveParty; // the party the arena sends, in the party list's shape
  rules: Record<string, GambitRule[]>;
  fallbacks: Record<string, ActionKind>; // the fixed last row's action, by member id
  fresh: string[]; // the archive's condition and action parts not used yet
  dungeons: DungeonId[]; // the dungeons the guild has opened
  dungeonWear: Record<DungeonId, number>; // how trodden each dungeon is, and so how thin its reward is
  dungeonRecords: Record<DungeonId, DungeonRecord>; // the deepest cleared floor and clear count of each dungeon
  dives: GuildDive[]; // the dives in progress, one per group
  settledDives: SettledDive[]; // the dives settled while other groups are still out
  diveParties: DiveParty[]; // the parties the guild remembers for its dungeons, one per group
  stranded: Record<string, StrandedMember>; // the members left in a dungeon, by member id
  downed: string[]; // the rescued members waiting for a revive or a rest
  downedRest: Record<string, number>; // the rests each downed member has left, by member id
  rescueSeed: number; // the seed the next rescue's safe and downed outcomes come from
  memberExp: Record<string, number>; // the experience each member has stored
  money: number; // the guild's money, the dungeons' reward and the scouts' and rescue requests' price
  materials: number; // the guild's materials, the dungeons' reward and the revive's price
  warehouse: string[]; // the equipment items the guild holds, by item id; one entry per copy
  equipment: Record<string, EquipmentLoadout>; // each member's equipped item ids by slot
  seenShop: string[]; // the shop stock ids the guild has already seen
  seenScouts: string[]; // the scout candidate ids the desk has already seen
  guildSeed: number; // the seed every member and scout's desk is drawn from
  members: Record<string, GuildMember>; // every member the guild can name, by id, slots and scouts together
  scouts: ScoutCandidate[]; // the candidates the desk holds now
  scoutSeed: number; // the seed the next set of candidates comes from
  departed: string[]; // the members who left the guild for good: dismissed or lost
  retired: string[]; // the members who retired and only teach now
  barracksStage: number; // the barracks' stage; opens places in the roster
  warRoomStage: number; // the war room's stage; opens one more party at each stage
  trainingStage: number; // the training hall's stage; opens places for teachers
  teachers: string[]; // the members who teach at the training hall; they neither deploy nor dive
  apprentices: Record<string, string>; // the apprentice each teacher has, by teacher id
  inheritances: Record<string, ActiveInheritance>; // the inheritance each teacher is passing now, by teacher id
  inheritanceTaught: Record<string, number>; // the apprentices each teacher has taken on in all, by teacher id
  trainingOpen: boolean; // the training hall has opened: a member first reached its own growth cap
  trainingNoticeSeen: boolean; // the home's notice that the training hall can be built has been taken
  introClosed: boolean; // the guild's how-to-play panel is folded away
  clearSeen: boolean; // the clear screen has been shown once
  homeLossFact: string | null; // the last lost match's one-line fact, shown in the home bubble until a win or a dive's end
  homeInheritanceFact: string | null; // the last finished inheritance's one-line fact, shown in the home bubble until the next end
}

// The dungeons the guild's conquered leagues have opened, in the dungeon table's order.
export function openDungeons(progress: GuildProgress): DungeonId[] {
  return DUNGEON_IDS.filter(id => progress.conquered.includes(DUNGEONS[id].openLeague));
}

// Keep the guild's own list of open dungeons in step with the conquered leagues.
export function refreshOpenDungeons(progress: GuildProgress): void {
  progress.dungeons = openDungeons(progress);
}

export function dungeonOpen(progress: GuildProgress, id: DungeonId): boolean {
  return openDungeons(progress).includes(id);
}

// The options a new guild may carry: a seed, and the fixed members a test or a saved guild brings instead of a draw.
export interface GuildProgressOptions {
  seed?: number;
  members?: Readonly<Record<string, GuildMember>>;
}

export function createGuildProgress(options: GuildProgressOptions = {}): GuildProgress {
  const guildSeed = options.seed ?? newGuildSeed();
  const members = options.members
    ? Object.fromEntries(Object.entries(options.members).map(([id, member]) => [id, { ...member }]))
    : guildMembers(guildSeed);
  const parts = arenaParts(0, INITIAL_MEMBERS, members);
  const rules: Record<string, GambitRule[]> = {};
  const fallbacks: Record<string, ActionKind> = {};
  const memberExp: Record<string, number> = {};
  // The first members start at the new guild's cap. A conquered league brings its member at the cap before it (9章).
  const startExp = experienceForLevel(guildLevelCap(0));
  for (const id of INITIAL_MEMBERS) {
    const member = members[id];
    if (!member) continue;
    rules[id] = normalizeMemberRules([], parts, member);
    fallbacks[id] = 'attack';
    memberExp[id] = startExp;
  }
  const scouts = scoutCandidates(SCOUT_TUNE.seed, 0, takenFor(members));
  const seenShop = EQUIPMENT_ITEMS.filter(item => item.shopCap <= guildLevelCap(0)).map(item => item.id);
  const progress: GuildProgress = {
    cleared: 0,
    conquered: [],
    bosses: [],
    roster: [...INITIAL_MEMBERS],
    arenaParty: {
      id: 'arena-party',
      destination: 'arena',
      members: INITIAL_PARTY.filter(id => INITIAL_MEMBERS.includes(id)).slice(0, partySeats(0)),
      seats: {},
      retreat: [],
    },
    rules,
    fallbacks,
    fresh: [],
    dungeons: [],
    dungeonWear: zeroDungeonWear(),
    dungeonRecords: zeroDungeonRecords(),
    dives: [],
    settledDives: [],
    diveParties: [],
    stranded: {},
    downed: [],
    downedRest: {},
    rescueSeed: WIPE_TUNE.rescueSeed,
    memberExp,
    money: START_TUNE.money,
    materials: 0,
    warehouse: [],
    equipment: {},
    seenShop,
    seenScouts: scouts.map(scout => scout.id),
    guildSeed,
    members,
    scouts,
    scoutSeed: SCOUT_TUNE.seed,
    departed: [],
    retired: [],
    barracksStage: 0,
    warRoomStage: 0,
    trainingStage: 0,
    teachers: [],
    apprentices: {},
    inheritances: {},
    inheritanceTaught: {},
    trainingOpen: false,
    trainingNoticeSeen: false,
    introClosed: false,
    clearSeen: false,
    homeLossFact: null,
    homeInheritanceFact: null,
  };
  refreshOpenDungeons(progress);
  normalizeFormation(progress);
  return progress;
}

// The definition of a member the guild holds.
export function memberDef(progress: GuildProgress, id: string): GuildMember | undefined {
  return progress.members[id];
}

// The pace the member grows at.
export function memberGrowth(progress: GuildProgress, id: string): GrowthKind {
  return memberGrowthKind(id, memberDef(progress, id));
}

// The level the member can never pass on its own.
export function memberPersonalCapOf(progress: GuildProgress, id: string): number {
  return memberPersonalCap(id, memberDef(progress, id));
}

// The members who are out on a dive. The arena leaves them out until they come home.
export function divingMemberIds(progress: GuildProgress): string[] {
  const ids: string[] = [];
  for (const dive of progress.dives) {
    for (const member of dive.members) ids.push(member.id);
  }
  return ids;
}

export function guildParts(progress: GuildProgress): ArenaParts {
  return arenaParts(progress.cleared, progress.roster, progress.members);
}

// The rank the conquered leagues open for every member. The arena grows no one by playing.
export function memberRank(progress: GuildProgress, id: string): number {
  if (!memberDef(progress, id)) return 1;
  return masteryRankCap(progress.conquered.length);
}

// The member's level: the level its stored experience reaches, held to the guild's cap and its own.
export function memberLevel(progress: GuildProgress, id: string): number {
  const cap = memberLevelCap(progress.conquered.length, id, memberDef(progress, id));
  return Math.min(levelForExperience(progress.memberExp[id] ?? 0), cap);
}

// The member's level and how far its experience has come towards the next one, held to the guild's cap and its own.
export function memberLevelProgress(progress: GuildProgress, id: string): LevelProgress {
  return levelProgress(
    progress.memberExp[id] ?? 0,
    memberLevelCap(progress.conquered.length, id, memberDef(progress, id)),
  );
}

// The members who can go out now: in the guild, not on a dive, not stranded, not waiting for a revive, not retired and
// not teaching or apprenticed.
export function readyMemberIds(progress: GuildProgress): string[] {
  const diving = new Set(divingMemberIds(progress));
  const apprentices = new Set(Object.values(progress.apprentices));
  return progress.roster.filter(
    id =>
      !diving.has(id) &&
      !progress.stranded[id] &&
      !progress.downed.includes(id) &&
      !progress.retired.includes(id) &&
      !progress.teachers.includes(id) &&
      !apprentices.has(id),
  );
}

// The members who sit in the arena's seats, in seat order: stranded and downed members keep their seats until they come
// home. A member who is not in the guild is left out.
export function seatedMembers(progress: GuildProgress): GuildMember[] {
  return seatOrder(progress)
    .map(id => memberDef(progress, id))
    .filter((member): member is GuildMember => member !== undefined);
}

// The members who can fight for the guild now, in seat order. A member out on a dive, stranded or downed is left out
// until it comes home.
export function deployedMembers(progress: GuildProgress): GuildMember[] {
  const ready = new Set(readyMemberIds(progress));
  return seatOrder(progress)
    .filter(id => ready.has(id))
    .map(id => memberDef(progress, id))
    .filter((member): member is GuildMember => member !== undefined);
}

// The party as the battle reads it: each member's class, row and seat, in seat order. The battle's nearest-target rule
// takes the front row first and then the line's own order, so this array is the whole formation.
export function deployedSlots(progress: GuildProgress): PartySlot[] {
  return deployedMembers(progress).map(member => ({
    classKind: member.classKind,
    row: memberRow(progress, member.id),
    seat: memberSeat(progress, member.id),
  }));
}

// The members who carry a part of the archive, bench included, in the guild's roster order. A condition comes from the
// member's class and character tables; an action from the actions the member can put in a rule at its rank. A member
// who has not joined the guild is left out.
export function archivePartHolders(
  progress: GuildProgress,
  parts: ArenaParts,
  kind: ArenaSkillKind,
  value: string,
): string[] {
  const holders: string[] = [];
  for (const id of progress.roster) {
    const member = memberDef(progress, id);
    if (!member) continue;
    const held =
      kind === 'condition'
        ? memberConditionKinds(member).some(condition => condition === value)
        : memberActions(parts, member, memberRank(progress, id)).some(action => action === value);
    if (held) holders.push(id);
  }
  return holders;
}

// Bring every member's rules up with the archive, the mastery and the temperament: locked rows drop and short lists
// fill with the plain attack.
export function normalizeGuildRules(progress: GuildProgress): void {
  const parts = guildParts(progress);
  for (const id of progress.roster) {
    const member = memberDef(progress, id);
    if (!member) continue;
    progress.rules[id] = normalizeMemberRules(progress.rules[id] ?? [], parts, member, memberRank(progress, id));
    progress.fallbacks[id] ??= 'attack';
  }
}

export function leagueProgress(progress: GuildProgress, league: League): { won: number; total: number } {
  const indexes = leagueMatchIndexes(league);
  return { won: indexes.filter(index => index < progress.cleared).length, total: indexes.length };
}
