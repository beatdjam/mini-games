// Fixed saves for the page tests: each state builds the whole guild and, when asked, writes it to localStorage before
// a test loads the page. The shapes come from arenaSave.ts (GuildProgress) and save.ts (PageSave).
import { ARENA_MATCHES } from '../src/data/arena.ts';
import { LEAGUES, REWARD_PICK_COUNT, allCandidateKeys, leagueCandidateKeys } from '../src/data/leagues.ts';
import { INITIAL_PARTY } from '../src/data/roster.ts';
import { MASTERY_TUNE } from '../src/data/tune.ts';
import {
  conqueredLeagues,
  createGuildProgress,
  normalizeFormation,
  normalizeGuildRules,
  partySeats,
  rosterFor,
  type GuildProgress,
} from '../src/logic/arena.ts';
import { writeGuildProgress } from '../src/ui/arenaSave.ts';
import { defaultRules, writePageSave, type PageSave } from '../src/ui/save.ts';

// The guild at a point: the matches cleared, the league parts taken and every member's mastery raised by the wins.
// The roster, the conquered leagues, the seats and the rules follow from those, as a loaded save would.
function guildAt(cleared: number, chosen: readonly string[]): GuildProgress {
  const progress = createGuildProgress();
  progress.cleared = cleared;
  progress.conquered = conqueredLeagues(cleared).map(league => league.id);
  progress.roster = rosterFor(cleared);
  progress.chosen = [...chosen];
  progress.mastery = {};
  for (const id of progress.roster) progress.mastery[id] = cleared * MASTERY_TUNE.winGain;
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
  progress.introClosed = true;
  progress.clearSeen = cleared >= ARENA_MATCHES.length;
  normalizeGuildRules(progress);
  normalizeFormation(progress);
  return progress;
}

// A guild that has just started: no match won, the first three members out, the base parts.
export function freshGuild(): GuildProgress {
  return createGuildProgress();
}

// The novice league conquered: four seats, three rule slots and two of its three parts taken.
export function noviceConqueredGuild(): GuildProgress {
  const chosen = leagueCandidateKeys(LEAGUES[0]!).slice(0, REWARD_PICK_COUNT);
  return guildAt(3, chosen);
}

// The point just before the novice league is conquered: its last match is the one open.
export function noviceLastMatchGuild(): GuildProgress {
  return guildAt(2, []);
}

// Every league conquered: the full roster, all parts taken and the clear screen already shown.
export function allLeaguesConqueredGuild(): GuildProgress {
  return guildAt(ARENA_MATCHES.length, allCandidateKeys());
}

// The state the interrupting-shot test needs: the league parts that make the casting condition and the mastery that
// opens the shot are both in hand, and the first archer reads "casting enemy -> interrupting shot".
export function castingGuild(): GuildProgress {
  const chosen = leagueCandidateKeys(LEAGUES[0]!).slice(0, REWARD_PICK_COUNT);
  const progress = guildAt(7, chosen);
  progress.mastery['archer-1'] = MASTERY_TUNE.thresholds[2]!;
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
