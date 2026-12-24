// The guild's save: the arena's cleared count, the conquered leagues, the archive, the roster, who goes out and the rules
// each member keeps. The shape, the version steps and the readers of each part live in guild/, without a page, so a test
// can read a save without localStorage; this file puts them together and stays as the entry the store and the tests
// load. ui/app/storage.ts writes the save. A save from an earlier version is carried forward one step per version from
// ARENA_SAVE_BASE_VERSION; a version before it or a missing step starts from the beginning.
import { FACILITY_TUNE } from '../../data/guild.ts';
import { ROSTER_ORDER } from '../../data/roster.ts';
import {
  createGuildProgress,
  dropUsedFresh,
  normalizeDiveParties,
  normalizeFormation,
  normalizeGuildRules,
  openTrainingHall,
  refreshOpenDungeons,
  type GuildProgress,
} from '../arena.ts';
import { guildLevelCap } from '../growth.ts';
import { shopStockAtCap } from '../guild/equipment.ts';
import { clampCleared, readArenaParty, readBosses, readConquered } from './guild/arena.ts';
import {
  readDiveParties,
  readDives,
  readDowned,
  readDownedRest,
  readDungeonRecords,
  readDungeonWear,
  readRescueSeed,
  readSettledDives,
  readStranded,
} from './guild/dives.ts';
import {
  readApprentices,
  readFacilityStage,
  readInheritances,
  readInheritanceTaught,
  readTeachers,
} from './guild/facilities.ts';
import {
  readDeparted,
  readMemberExp,
  readMembers,
  readRetired,
  readRoster,
  readScouts,
  readScoutSeed,
} from './guild/members.ts';
import { SAVE_MIGRATIONS, type GuildSaveMigration } from './guild/migrations.ts';
import { readFallbacks, readFresh, readRules } from './guild/rules.ts';
import { ARENA_SAVE_BASE_VERSION, ARENA_SAVE_VERSION, type RawGuildSave } from './guild/shape.ts';
import { readEquipment, readMoney, readSeenIds, readWarehouse } from './guild/stock.ts';
import { readCount, readSeed } from './guild/values.ts';
import { migrateSave } from './migrate.ts';

export { SAVE_MIGRATIONS, type GuildSaveMigration } from './guild/migrations.ts';
export {
  ARENA_SAVE_BASE_VERSION,
  ARENA_SAVE_KEY,
  ARENA_SAVE_VERSION,
  defaultGuildSave,
  guildSaveShape,
  type RawGuildSave,
} from './guild/shape.ts';

// The guild as the page reads it: older saves are carried forward to the current shape, or a new guild starts when the
// save is too old or a step is missing.
export function readGuildSave(data: RawGuildSave, raw: RawGuildSave | null): GuildProgress {
  return readGuildSaveVersion(data, raw, ARENA_SAVE_VERSION, SAVE_MIGRATIONS);
}

// The guild as the page reads it at a given version. A save with no stored value is the defaults the store built. A
// stored save runs every step from its version to `version` first, then the current readers fill every missing field.
export function readGuildSaveVersion(
  data: RawGuildSave,
  raw: RawGuildSave | null,
  version: number,
  migrations: Readonly<Record<number, GuildSaveMigration>> = SAVE_MIGRATIONS,
): GuildProgress {
  let saved = data;
  if (raw !== null) {
    const migrated = migrateSave<RawGuildSave>(raw, version, ARENA_SAVE_BASE_VERSION, migrations);
    if (migrated === null) return createGuildProgress();
    saved = migrated;
  }
  return readCurrentGuildSave(saved);
}

function readCurrentGuildSave(data: RawGuildSave): GuildProgress {
  const cleared = clampCleared(data.cleared);
  const conquered = readConquered(data.conquered, cleared);
  // A save names every member player and scout. The default guild is read only when no save exists, so a page load
  // does not draw a second set of people.
  const saved = data;
  const guildSeed = readSeed(saved.guildSeed);
  const members = readMembers(saved.members, guildSeed);
  const scoutSeed = readScoutSeed(saved.scoutSeed);
  const scouts = readScouts(saved.scouts, conquered.length, scoutSeed, members);
  const departed = readDeparted(data.departed);
  const roster = readRoster(saved.roster, conquered, departed, members);
  for (const id of Object.keys(members)) {
    if (!ROSTER_ORDER.includes(id) && !roster.includes(id)) delete members[id];
  }
  const warehouse = readWarehouse(data.warehouse);
  const equipment = readEquipment(data.equipment, roster, members);
  const seenShop = readSeenIds(
    data.seenShop,
    shopStockAtCap(guildLevelCap(conquered.length)).map(item => item.id),
  );
  const seenScouts = readSeenIds(
    data.seenScouts,
    scouts.map(scout => scout.id),
  );
  const rules = readRules(data.rules, cleared, roster, conquered.length, members);
  const fallbacks = readFallbacks(data.fallbacks, roster, members);
  const arenaParty = readArenaParty(saved.arenaParty, roster, cleared);
  // A member is in one place at a time. A save that names it in several keeps the first of a dive, the revive, a
  // dungeon's floor and the training hall, so each reader below picks from the members the earlier ones left.
  const dives = readDives(data.dives, roster, rules, members);
  const diving = new Set(dives.flatMap(dive => dive.members.map(member => member.id)));
  const home = roster.filter(id => !diving.has(id));
  const downed = readDowned(data.downed, home);
  const downedRest = readDownedRest(data.downedRest, downed);
  const stranded = readStranded(data.stranded, home, downed);
  const atGuild = home.filter(id => !downed.includes(id) && !stranded[id]);
  const retired = readRetired(data.retired, home);
  const barracksStage = readFacilityStage(data.barracksStage, 'barracks');
  const warRoomStage = readFacilityStage(data.warRoomStage, 'warRoom');
  const trainingStage = readFacilityStage(data.trainingStage, 'training');
  const teachers = readTeachers(data.teachers, atGuild, trainingStage * FACILITY_TUNE.training.placesPerStage);
  const apprentices = readApprentices(
    data.apprentices,
    teachers,
    atGuild.filter(id => !retired.includes(id)),
  );
  const inheritances = readInheritances(data.inheritances, apprentices);
  const inheritanceTaught = readInheritanceTaught(data.inheritanceTaught, roster);
  const progress: GuildProgress = {
    cleared,
    conquered,
    bosses: readBosses(data.bosses),
    roster,
    arenaParty,
    rules,
    fallbacks,
    fresh: readFresh(data.fresh),
    dungeons: [],
    dungeonWear: readDungeonWear(data.dungeonWear),
    dungeonRecords: readDungeonRecords(data.dungeonRecords),
    dives,
    settledDives: readSettledDives(data.settledDives),
    diveParties: readDiveParties(data.diveParties, roster, members),
    stranded,
    downed,
    downedRest,
    rescueSeed: readRescueSeed(data.rescueSeed),
    memberExp: readMemberExp(data.memberExp, conquered.length, members),
    money: readMoney(data.money),
    materials: readCount(data.materials),
    warehouse,
    equipment,
    seenShop,
    seenScouts,
    guildSeed,
    members,
    scouts,
    scoutSeed,
    departed,
    retired,
    barracksStage,
    warRoomStage,
    trainingStage,
    teachers,
    apprentices,
    inheritances,
    inheritanceTaught,
    trainingOpen: data.trainingOpen === true,
    trainingNoticeSeen: data.trainingNoticeSeen === true,
    introClosed: data.introClosed === true,
    clearSeen: data.clearSeen === true,
    homeLossFact: typeof data.homeLossFact === 'string' && data.homeLossFact !== '' ? data.homeLossFact : null,
    homeInheritanceFact:
      typeof data.homeInheritanceFact === 'string' && data.homeInheritanceFact !== '' ? data.homeInheritanceFact : null,
  };
  openTrainingHall(progress);
  refreshOpenDungeons(progress);
  normalizeFormation(progress);
  normalizeGuildRules(progress);
  normalizeDiveParties(progress);
  dropUsedFresh(progress.rules, progress.fresh);
  return progress;
}
