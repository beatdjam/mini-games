// Fixed saves for the page tests: each state builds the whole guild and, when asked, writes it to localStorage before
// a test loads the page. The shapes come from arenaSave.ts (GuildProgress) and save.ts (PageSave).
import { ARENA_MATCHES } from '../src/data/arena.ts';
import { INITIAL_PARTY } from '../src/data/roster.ts';
import {
  conqueredLeagues,
  createGuildProgress,
  normalizeFormation,
  normalizeGuildRules,
  partySeats,
  refreshOpenDungeons,
  rosterFor,
  type GuildProgress,
} from '../src/logic/arena.ts';
import { writeGuildProgress } from '../src/ui/arenaSave.ts';
import { defaultRules, writePageSave, type PageSave } from '../src/ui/save.ts';

// The guild at a point: the matches cleared and the league parts taken. The roster, the conquered leagues, the seats
// and the rules follow from those, as a loaded save would.
function guildAt(cleared: number, chosen: readonly string[]): GuildProgress {
  const progress = createGuildProgress();
  progress.cleared = cleared;
  progress.conquered = conqueredLeagues(cleared).map(league => league.id);
  progress.roster = rosterFor(cleared);
  progress.chosen = [...chosen];
  const recruits = progress.roster.filter(id => !INITIAL_PARTY.includes(id));
  progress.party = [...INITIAL_PARTY.filter(id => progress.roster.includes(id)), ...recruits].slice(
    0,
    partySeats(cleared),
  );
  progress.seats = {};
  progress.rules = {};
  for (const id of progress.roster) progress.rules[id] = [];
  progress.fresh = [];
  progress.rewardPool = [];
  progress.offer = null;
  progress.dungeons = [];
  progress.dives = [];
  progress.memberExp = {};
  progress.materials = 0;
  progress.introClosed = true;
  progress.clearSeen = cleared >= ARENA_MATCHES.length;
  normalizeGuildRules(progress);
  refreshOpenDungeons(progress);
  normalizeFormation(progress);
  return progress;
}

// A guild that has just started: no match won, the first three members out, the base parts.
export function freshGuild(): GuildProgress {
  return createGuildProgress();
}

// The novice league conquered: four seats, three rule slots and the healer in the roster.
export function noviceConqueredGuild(): GuildProgress {
  return guildAt(3, []);
}

// The point just before the novice league is conquered: its last match is the one open.
export function noviceLastMatchGuild(): GuildProgress {
  return guildAt(2, []);
}

// Every league conquered: the full roster and the clear screen already shown.
export function allLeaguesConqueredGuild(): GuildProgress {
  return guildAt(ARENA_MATCHES.length, []);
}

// The state the interrupting-shot test needs: the conquered leagues bring the rank that opens the shot, and the first
// archer reads "casting enemy -> interrupting shot".
export function castingGuild(): GuildProgress {
  const progress = guildAt(7, []);
  progress.rules['archer-1'] = [
    { when: { kind: 'castingEnemy' }, then: 'interruptShot' },
    { when: { kind: 'nearestEnemy' }, then: 'attack' },
  ];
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
    v: 1,
    dungeon: 'single',
    encounter: 'field',
    level: 1,
    rules: defaultRules(),
    retreat: { when: { kind: 'never' } },
    ...overrides,
  });
}
