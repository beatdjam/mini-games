// Fixed saves for the page tests: each state builds the whole guild and, when asked, writes it to localStorage before
// a test loads the page. The shapes come from arenaSave.ts (GuildProgress) and save.ts (PageSave).
import { ARENA_MATCHES } from '../src/data/arena.ts';
import { FACILITY_TUNE, SCOUT_TUNE } from '../src/data/guild.ts';
import { LEAGUES } from '../src/data/leagues.ts';
import { INITIAL_PARTY, ROSTER } from '../src/data/roster.ts';
import {
  conqueredLeagues,
  createGuildProgress,
  guildLevelCap,
  normalizeFormation,
  normalizeGuildRules,
  partySeats,
  refreshOpenDungeons,
  rosterFor,
  scoutCandidates,
  type GuildProgress,
} from '../src/logic/arena.ts';
import { scoutMember } from '../src/logic/guild/scout.ts';
import { takenFor } from '../src/logic/guild/memberPool.ts';
import { experienceForLevel } from '../src/logic/growth.ts';
import { writeGuildProgress } from '../src/ui/arenaSave.ts';
import { defaultFallbacks, defaultRules, SAVE_VERSION, writePageSave, type PageSave } from '../src/ui/save.ts';

// The guild at a point: the matches cleared. The roster, the conquered leagues, the seats and the rules follow from
// that, as a loaded save would. Every fixture fills the eight slots with the same people, so a page test can name them.
function fixedGuild(): GuildProgress {
  return createGuildProgress({ seed: 1, members: ROSTER });
}

function guildAt(cleared: number): GuildProgress {
  const progress = fixedGuild();
  progress.cleared = cleared;
  progress.conquered = conqueredLeagues(cleared).map(league => league.id);
  progress.roster = rosterFor(cleared);
  const recruits = progress.roster.filter(id => !INITIAL_PARTY.includes(id));
  progress.arenaParty.members = [...INITIAL_PARTY.filter(id => progress.roster.includes(id)), ...recruits].slice(
    0,
    partySeats(cleared),
  );
  progress.arenaParty.seats = {};
  progress.rules = {};
  for (const id of progress.roster) progress.rules[id] = [];
  progress.fresh = [];
  progress.dungeons = [];
  progress.dives = [];
  progress.memberExp = {};
  // The first members start at the new guild's cap; a league's conquest brings its member at the cap before it.
  const startExp = experienceForLevel(guildLevelCap(0));
  for (const id of progress.roster) progress.memberExp[id] = startExp;
  for (let at = 0; at < LEAGUES.length; at++) {
    const recruit = LEAGUES[at]!.recruit;
    if (recruit && progress.roster.includes(recruit))
      progress.memberExp[recruit] = experienceForLevel(guildLevelCap(at));
  }
  progress.materials = 0;
  progress.money = 0;
  progress.scoutSeed = SCOUT_TUNE.seed;
  progress.scouts = scoutCandidates(SCOUT_TUNE.seed, progress.conquered.length, takenFor(progress.members));
  progress.introClosed = true;
  progress.clearSeen = cleared >= ARENA_MATCHES.length;
  progress.trainingNoticeSeen = true;
  normalizeGuildRules(progress);
  refreshOpenDungeons(progress);
  normalizeFormation(progress);
  return progress;
}

// A guild that has just started: no match won, the first three members out, the base parts.
export function freshGuild(): GuildProgress {
  return fixedGuild();
}

// The novice league conquered and the forest lord beaten: four seats, three rule slots, the healer in the roster and
// the horde league open.
export function noviceConqueredGuild(): GuildProgress {
  const progress = guildAt(3);
  progress.bosses = ['forestLord'];
  return progress;
}

// The novice league conquered before the forest lord is beaten: the forest is open and the horde league still locked.
export function noviceConqueredBeforeBossGuild(): GuildProgress {
  return guildAt(3);
}

// The point just before the novice league is conquered: its last match is the one open.
export function noviceLastMatchGuild(): GuildProgress {
  return guildAt(2);
}

// The point just before the horde league is conquered: its last match is the one open, with the party at the cap.
export function hordeLastMatchGuild(): GuildProgress {
  const progress = guildAt(6);
  progress.bosses = ['forestLord'];
  for (const id of progress.roster)
    progress.memberExp[id] = experienceForLevel(guildLevelCap(progress.conquered.length));
  return progress;
}

// The horde and gale league conquered: the second archer in the roster and the cave dungeon open.
export function hordeConqueredGuild(): GuildProgress {
  const progress = guildAt(7);
  progress.bosses = ['forestLord'];
  return progress;
}

// Three leagues conquered, with the later swordsman brought in for the test save: the four brave members out each
// carry five rule slots.
export function fiveSlotGuild(): GuildProgress {
  const progress = guildAt(10);
  progress.roster = [...progress.roster, 'swordsman-3'];
  progress.memberExp['swordsman-3'] = experienceForLevel(guildLevelCap(3));
  progress.arenaParty.members = ['swordsman-1', 'archer-1', 'mage-2', 'swordsman-3'];
  normalizeFormation(progress);
  return progress;
}

// Every league conquered: the full roster and the clear screen already shown.
export function allLeaguesConqueredGuild(): GuildProgress {
  return guildAt(ARENA_MATCHES.length);
}

// The state the interrupting-shot test needs: the conquered leagues bring the rank that opens the shot, and the first
// archer reads "casting enemy -> interrupting shot".
export function castingGuild(): GuildProgress {
  const progress = guildAt(7);
  progress.rules['archer-1'] = [
    { when: { kind: 'castingEnemy' }, then: 'interruptShot' },
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
  ];
  normalizeGuildRules(progress);
  return progress;
}

// The roster at its top (票2573): the barracks at its last stage holds fourteen members. Four are out; the bench carries
// a teacher and its apprentice, a retired member, a stranded one and a downed one among the rest.
export function fullRosterGuild(): GuildProgress {
  const progress = allLeaguesConqueredGuild();
  progress.barracksStage = FACILITY_TUNE.barracks.costs.length;
  progress.trainingStage = 1;
  const recruits: string[] = [];
  for (const seed of [9101, 9102]) {
    for (const candidate of scoutCandidates(seed, progress.conquered.length, takenFor(progress.members))) {
      const member = scoutMember(candidate);
      progress.members[member.id] = member;
      progress.roster.push(member.id);
      progress.memberExp[member.id] = experienceForLevel(candidate.level);
      progress.rules[member.id] = [];
      recruits.push(member.id);
    }
  }
  progress.arenaParty.members = ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1', 'cleric-1', 'archer-2'].slice(
    0,
    partySeats(progress.cleared),
  );
  progress.teachers = ['mage-2'];
  progress.apprentices = { 'mage-2': 'swordsman-3' };
  progress.retired = [recruits[0]!];
  progress.stranded = { [recruits[1]!]: { dungeon: 'forest', floor: 3, left: 2 } };
  progress.downed = [recruits[2]!];
  normalizeFormation(progress);
  normalizeGuildRules(progress);
  return progress;
}

// The guild's save for the page to read when it starts.
export function writeGuildSave(progress: GuildProgress): void {
  writeGuildProgress(progress);
}

// The page's own save (the encounter, the level and the four rule lists). A test can change one field and keep the
// rest at the trial's defaults.
export function writePageSaveFixture(overrides: Partial<PageSave> = {}): void {
  writePageSave({
    v: SAVE_VERSION,
    dungeon: 'single',
    encounter: 'field',
    level: 1,
    rules: defaultRules(),
    fallbacks: defaultFallbacks(),
    retreat: { when: { kind: 'never' } },
    settings: { sfx: 0.5, bgm: 0.3, muted: false },
    speed: 1,
    ...overrides,
  });
}
