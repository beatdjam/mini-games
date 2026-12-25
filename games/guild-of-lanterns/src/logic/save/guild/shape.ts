// The guild's stored shape: the key, the versions, the fields a save may hold and the shape the store writes.
import { createGuildProgress, type GuildProgress } from '../../arena.ts';

export const ARENA_SAVE_KEY = 'guild-of-lanterns/arena';
export const ARENA_SAVE_VERSION = 34;
// The earliest version whose saved shape a step can carry forward. A save from before it starts from the beginning.
export const ARENA_SAVE_BASE_VERSION = 19;

export interface RawGuildSave {
  v?: unknown;
  cleared?: unknown;
  conquered?: unknown;
  bosses?: unknown;
  roster?: unknown;
  arenaParty?: unknown;
  rules?: unknown;
  fallbacks?: unknown;
  fresh?: unknown;
  dungeons?: unknown;
  dungeonWear?: unknown;
  dungeonRecords?: unknown;
  dungeonCleared?: unknown;
  dives?: unknown;
  settledDives?: unknown;
  diveParties?: unknown;
  stranded?: unknown;
  downed?: unknown;
  downedRest?: unknown;
  rescueSeed?: unknown;
  memberExp?: unknown;
  money?: unknown;
  materials?: unknown;
  warehouse?: unknown;
  equipment?: unknown;
  seenShop?: unknown;
  seenScouts?: unknown;
  guildSeed?: unknown;
  members?: unknown;
  scouts?: unknown;
  scoutSeed?: unknown;
  departed?: unknown;
  retired?: unknown;
  barracksStage?: unknown;
  warRoomStage?: unknown;
  trainingStage?: unknown;
  teachers?: unknown;
  apprentices?: unknown;
  inheritances?: unknown;
  inheritanceTaught?: unknown;
  trainingOpen?: unknown;
  trainingNoticeSeen?: unknown;
  introClosed?: unknown;
  clearSeen?: unknown;
  homeLossFact?: unknown;
  homeInheritanceFact?: unknown;
}

export function defaultGuildSave(): GuildProgress {
  return createGuildProgress();
}

// The shape written to the store: the current version and the fields a later read needs.
export function guildSaveShape(progress: GuildProgress): Record<string, unknown> {
  return {
    v: ARENA_SAVE_VERSION,
    cleared: progress.cleared,
    conquered: progress.conquered,
    bosses: progress.bosses,
    roster: progress.roster,
    arenaParty: progress.arenaParty,
    rules: progress.rules,
    fallbacks: progress.fallbacks,
    fresh: progress.fresh,
    dungeons: progress.dungeons,
    dungeonWear: progress.dungeonWear,
    dungeonRecords: progress.dungeonRecords,
    dives: progress.dives.map(dive => ({
      dungeon: dive.dungeon,
      floorIndex: dive.floorIndex,
      seed: dive.seed,
      partyId: dive.partyId,
      members: dive.members,
      rules: dive.rules,
      fallbacks: dive.fallbacks,
      retreat: dive.retreat,
      depth: dive.depth,
      ...(dive.depthRecordBefore !== undefined ? { depthRecordBefore: dive.depthRecordBefore } : {}),
      money: dive.money,
      materials: dive.materials,
      ...(dive.carryOverflow ? { carryOverflow: dive.carryOverflow } : {}),
      ...(dive.rescued ? { rescued: dive.rescued } : {}),
    })),
    settledDives: progress.settledDives.map(party => ({
      dungeon: party.dungeon,
      end: party.end,
      depth: party.depth,
      exp: party.exp,
      money: party.money,
      materials: party.materials,
      stranded: party.stranded,
      rescue: party.rescue,
      ...(party.wearCut ? { wearCut: party.wearCut } : {}),
      ...(party.carryOverflow ? { carryOverflow: party.carryOverflow } : {}),
    })),
    diveParties: progress.diveParties.map(party => ({
      id: party.id,
      destination: party.destination,
      members: party.members,
      seats: party.seats,
      retreat: party.retreat,
    })),
    stranded: progress.stranded,
    downed: progress.downed,
    downedRest: progress.downedRest,
    rescueSeed: progress.rescueSeed,
    memberExp: progress.memberExp,
    money: progress.money,
    materials: progress.materials,
    warehouse: progress.warehouse,
    equipment: progress.equipment,
    seenShop: progress.seenShop,
    seenScouts: progress.seenScouts,
    guildSeed: progress.guildSeed,
    members: progress.members,
    scouts: progress.scouts,
    scoutSeed: progress.scoutSeed,
    departed: progress.departed,
    retired: progress.retired,
    barracksStage: progress.barracksStage,
    warRoomStage: progress.warRoomStage,
    trainingStage: progress.trainingStage,
    teachers: progress.teachers,
    apprentices: progress.apprentices,
    inheritances: progress.inheritances,
    inheritanceTaught: progress.inheritanceTaught,
    trainingOpen: progress.trainingOpen,
    trainingNoticeSeen: progress.trainingNoticeSeen,
    introClosed: progress.introClosed,
    clearSeen: progress.clearSeen,
    homeLossFact: progress.homeLossFact,
    homeInheritanceFact: progress.homeInheritanceFact,
  };
}
