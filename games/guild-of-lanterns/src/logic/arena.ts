// The arena and the guild: the leagues the matches are split into, the archive a win adds to, the roster and the rules
// each member carries. The code lives in guild/; this file stays as the entry the page, the tools and the tests load.
export {
  arenaFresh,
  arenaMatchOpen,
  arenaMatchWon,
  arenaParts,
  arenaSkillKey,
  conqueredLeagues,
  dropUsedFresh,
  firstOpenMatch,
  leagueConquered,
  leagueOpen,
  markArenaUsed,
  partySeats,
  recruitsFor,
  rewardPartSources,
  rosterFor,
  type ArenaParts,
  type ArenaSkillKind,
  type MasteryUnlock,
  type RewardPartSource,
} from './guild/rewards.ts';
export {
  arenaRuleAllowed,
  memberActions,
  memberConditions,
  memberRow,
  memberRuleAllowed,
  memberSeat,
  memberSlotsFor,
  normalizeArenaRules,
  normalizeFormation,
  normalizeMemberRules,
  rowMembers,
  seatMoveAllowed,
  setMemberSeat,
} from './guild/party.ts';
export {
  archivePartHolders,
  createGuildProgress,
  deployedMembers,
  deployedSlots,
  divingMemberIds,
  dungeonOpen,
  guildParts,
  leagueProgress,
  memberDef,
  memberGrowth,
  memberLevel,
  memberLevelProgress,
  memberPersonalCapOf,
  memberRank,
  normalizeGuildRules,
  openDungeons,
  readyMemberIds,
  refreshOpenDungeons,
  seatedMembers,
  type GuildProgress,
  type StrandedMember,
} from './guild/progress.ts';
export { arenaEnemyLevel, arenaEnemyLevelForMatch, guildLevelCap, memberGrowthKind } from './growth.ts';
export { endStrandedWait, leagueRescue, rescueStranded, reviveMember, strandParty } from './guild/stranded.ts';
export {
  dismissMember,
  hireScout,
  memberAtPersonalCap,
  refreshScoutCandidates,
  retireMember,
  rosterCap,
  rosterFull,
} from './guild/roster.ts';
export { scoutCandidates, scoutLevelRange, scoutPrice, type ScoutCandidate } from './guild/scout.ts';
export { diveDeparture, divePartyFor, rememberDiveParty, type DiveDeparture } from './guild/diveParty.ts';
export { requestRescue, rescueCost, rescueRequests, type RescueRequest } from './guild/rescue.ts';
export { finishArenaMatch, startArenaBattle, type ArenaSettle } from './guild/arenaBattle.ts';
export {
  apprenticeExperience,
  apprenticeOf,
  appointApprentice,
  appointTeacher,
  buildFacility,
  facilityCost,
  facilityStage,
  removeApprentice,
  removeTeacher,
  teacherCap,
  teacherEligible,
  trainApprentices,
  type FacilityKind,
} from './guild/facility.ts';
