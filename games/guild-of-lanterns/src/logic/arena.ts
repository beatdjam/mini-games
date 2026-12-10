// The arena and the guild: the leagues the matches are split into, the archive a win adds to, the roster and the
// rules each member carries. It reads the battle module and never draws.
import { ARENA_BASE, ARENA_MATCHES, ARENA_TUNE, type ArenaMatch, type ArenaPart } from '../data/arena.ts';
import { actionAllowed, pairAllowed, type ActionKind, type ConditionKind, type GambitRule } from '../data/gambits.ts';
import { LEAGUES, leagueMatchIndexes, type League } from '../data/leagues.ts';
import {
  INITIAL_MEMBERS,
  ROSTER,
  ROSTER_ORDER,
  memberSlots,
  temperamentAllows,
  type GuildMember,
} from '../data/roster.ts';
import type { ClassKind, PartySlot } from '../data/types.ts';
import { battleResult, createBattle, type BattleOutcome, type BattleRun } from './battle.ts';

export interface ArenaParts {
  conditions: readonly ConditionKind[];
  actions: readonly ActionKind[];
  slots: number;
  allies: readonly PartySlot[];
}

// The parts the archive holds after this many matches are cleared.
export function arenaParts(cleared: number): ArenaParts {
  const conditions = [...ARENA_BASE.conditions];
  const actions = [...ARENA_BASE.actions];
  const allies = ARENA_BASE.allies.map(ally => ({ ...ally }));
  let slots = ARENA_BASE.slots;
  const limit = Math.max(0, Math.min(ARENA_MATCHES.length, cleared));
  for (let i = 0; i < limit; i++) {
    for (const part of ARENA_MATCHES[i].reward) addPart(part, conditions, actions, allies, value => (slots = value));
  }
  return { conditions, actions, slots, allies };
}

function addPart(
  part: ArenaPart,
  conditions: ConditionKind[],
  actions: ActionKind[],
  allies: PartySlot[],
  setSlots: (slots: number) => void,
): void {
  switch (part.kind) {
    case 'condition':
      if (!conditions.includes(part.condition)) conditions.push(part.condition);
      return;
    case 'action':
      if (!actions.includes(part.action)) actions.push(part.action);
      return;
    case 'slots':
      setSlots(part.slots);
      return;
    case 'ally':
      allies.push({ ...part.ally });
      return;
  }
}

export type ArenaSkillKind = 'condition' | 'action';

function skillKey(kind: ArenaSkillKind, value: string): string {
  return `${kind}:${value}`;
}

export function arenaSkillKey(part: ArenaPart): string | null {
  if (part.kind === 'condition') return skillKey('condition', part.condition);
  if (part.kind === 'action') return skillKey('action', part.action);
  return null;
}

export function arenaFresh(fresh: readonly string[], kind: ArenaSkillKind, value: string): boolean {
  return fresh.includes(skillKey(kind, value));
}

// A skill the player has put in a rule is no longer new, even if the rule changes later.
export function markArenaUsed(fresh: string[], kind: ArenaSkillKind, value: string): boolean {
  const at = fresh.indexOf(skillKey(kind, value));
  if (at < 0) return false;
  fresh.splice(at, 1);
  return true;
}

export function dropUsedFresh(rules: Record<string, readonly GambitRule[]>, fresh: string[]): void {
  const used = new Set<string>();
  for (const list of Object.values(rules)) {
    for (const rule of list) {
      used.add(skillKey('condition', rule.when.kind));
      used.add(skillKey('action', rule.then));
    }
  }
  fresh.splice(0, fresh.length, ...fresh.filter(key => !used.has(key)));
}

// The guild's whole state: the arena's cleared count, the conquered leagues, the members, who is out, the rules each
// member keeps, and the archive's new parts. The save holds all of it.
export interface GuildProgress {
  cleared: number;
  conquered: string[]; // league ids
  roster: string[]; // member ids the guild has
  party: string[]; // the members who go out, in roster order
  rules: Record<string, GambitRule[]>;
  fresh: string[]; // the archive's condition and action parts not used yet
}

export interface ArenaSettle {
  outcome: BattleOutcome;
  won: boolean;
  advanced: boolean; // this win opened the next match
  match: ArenaMatch;
  conquered: readonly League[]; // leagues this win finished
  recruited: readonly GuildMember[]; // members the conquests brought
}

export function createGuildProgress(): GuildProgress {
  const parts = arenaParts(0);
  const rules: Record<string, GambitRule[]> = {};
  for (const id of INITIAL_MEMBERS) rules[id] = normalizeMemberRules([], parts, ROSTER[id]!);
  return {
    cleared: 0,
    conquered: [],
    roster: [...INITIAL_MEMBERS],
    party: [...INITIAL_MEMBERS],
    rules,
    fresh: [],
  };
}

export function guildParts(progress: GuildProgress): ArenaParts {
  return arenaParts(progress.cleared);
}

export function deployedMembers(progress: GuildProgress): GuildMember[] {
  return progress.party.map(id => ROSTER[id]).filter((member): member is GuildMember => member !== undefined);
}

export function memberSlotsFor(parts: ArenaParts, member: GuildMember): number {
  return memberSlots(parts.slots, member.temperament);
}

// The actions a member may put in a rule: the archive's actions, the class's own skills, and the temperament's veto.
export function memberActions(parts: ArenaParts, member: GuildMember): ActionKind[] {
  return parts.actions.filter(
    action => actionAllowed(member.classKind, action) && temperamentAllows(member.temperament, action),
  );
}

export function memberConditions(parts: ArenaParts, member: GuildMember): ConditionKind[] {
  const actions = memberActions(parts, member);
  return parts.conditions.filter(condition => actions.some(action => pairAllowed(condition, action)));
}

// A rule is usable when its parts are in the archive, the class carries the action, the temperament allows it, and
// the action is done to the kind of character the condition picks.
export function memberRuleAllowed(parts: ArenaParts, member: GuildMember, rule: GambitRule): boolean {
  return (
    parts.conditions.includes(rule.when.kind) &&
    memberActions(parts, member).includes(rule.then) &&
    pairAllowed(rule.when.kind, rule.then)
  );
}

export function normalizeMemberRules(
  rules: readonly GambitRule[],
  parts: ArenaParts,
  member: GuildMember,
): GambitRule[] {
  const slots = memberSlotsFor(parts, member);
  const kept: GambitRule[] = [];
  for (const rule of rules) {
    if (!memberRuleAllowed(parts, member, rule)) continue;
    kept.push(cloneRule(rule));
    if (kept.length >= slots) break;
  }
  while (kept.length < slots) kept.push(fallbackRule());
  return kept;
}

// Bring every member's rules up with the archive and the temperament: locked rows drop and short lists fill with the
// plain attack.
export function normalizeGuildRules(progress: GuildProgress): void {
  const parts = guildParts(progress);
  for (const id of progress.roster) {
    const member = ROSTER[id];
    if (!member) continue;
    progress.rules[id] = normalizeMemberRules(progress.rules[id] ?? [], parts, member);
  }
}

function fallbackRule(): GambitRule {
  return { when: { kind: 'nearestEnemy' }, then: 'attack' };
}

function cloneRule(rule: GambitRule): GambitRule {
  switch (rule.when.kind) {
    case 'allyHpBelow':
    case 'selfHpBelow':
      return { when: { kind: rule.when.kind, pct: rule.when.pct }, then: rule.then };
    case 'enemyWeakTo':
      return { when: { kind: rule.when.kind, element: rule.when.element }, then: rule.then };
    default:
      return { when: { kind: rule.when.kind }, then: rule.then };
  }
}

// A rule is usable when its parts are in the archive, the class carries it, and the condition fits the action.
export function arenaRuleAllowed(parts: ArenaParts, classKind: ClassKind, rule: GambitRule): boolean {
  return (
    parts.conditions.includes(rule.when.kind) &&
    parts.actions.includes(rule.then) &&
    actionAllowed(classKind, rule.then) &&
    pairAllowed(rule.when.kind, rule.then)
  );
}

// The old party-shaped rule lists, kept for the comparison tool and the older tests.
export function normalizeArenaRules(rules: readonly (readonly GambitRule[])[], parts: ArenaParts): GambitRule[][] {
  const out: GambitRule[][] = [];
  for (let i = 0; i < parts.allies.length; i++) {
    const member: GuildMember = {
      id: `slot-${i}`,
      classKind: parts.allies[i].classKind,
      row: parts.allies[i].row,
      temperament: 'brave',
    };
    out.push(normalizeMemberRules(rules[i] ?? [], parts, member));
  }
  return out;
}

// A league is conquered when every one of its matches is won. Its matches stay open for a replay.
export function leagueConquered(cleared: number, league: League): boolean {
  const indexes = leagueMatchIndexes(league);
  return indexes.length > 0 && indexes.every(index => index < cleared);
}

// The leagues up to the first unconquered one are open. A later league waits behind the one before it.
export function leagueOpen(cleared: number, league: League): boolean {
  const indexes = leagueMatchIndexes(league);
  return indexes.length > 0 && indexes[0] < cleared + 1;
}

export function conqueredLeagues(cleared: number): League[] {
  return LEAGUES.filter(league => leagueConquered(cleared, league));
}

// The members the conquered leagues have brought, in the roster's order.
export function recruitsFor(cleared: number): string[] {
  const ids = new Set<string>();
  for (const league of conqueredLeagues(cleared)) {
    if (league.recruit) ids.add(league.recruit);
  }
  return ROSTER_ORDER.filter(id => ids.has(id));
}

export function rosterFor(cleared: number): string[] {
  const ids = new Set<string>([...INITIAL_MEMBERS, ...recruitsFor(cleared)]);
  return ROSTER_ORDER.filter(id => ids.has(id));
}

export function arenaMatchOpen(cleared: number, index: number): boolean {
  return index >= 0 && index < ARENA_MATCHES.length && index <= cleared;
}

export function arenaMatchWon(cleared: number, index: number): boolean {
  return index >= 0 && index < ARENA_MATCHES.length && index < cleared;
}

export function leagueProgress(progress: GuildProgress, league: League): { won: number; total: number } {
  const indexes = leagueMatchIndexes(league);
  return { won: indexes.filter(index => index < progress.cleared).length, total: indexes.length };
}

// The battle a match starts. The party, each member's rule list and the largest slot count all come from the guild.
export function startArenaBattle(progress: GuildProgress, index: number, seed: number): BattleRun {
  const parts = guildParts(progress);
  const members = deployedMembers(progress);
  const party = members.map(member => ({ classKind: member.classKind, row: member.row }));
  const partyGambits = members.map(member => normalizeMemberRules(progress.rules[member.id] ?? [], parts, member));
  const slotLimit = members.reduce((most, member) => Math.max(most, memberSlotsFor(parts, member)), 0);
  return createBattle({
    enemies: ARENA_MATCHES[index].enemies,
    seed,
    level: ARENA_TUNE.level,
    party,
    partyGambits,
    slotLimit,
  });
}

// After a match: only a win on the open match advances. A replay win adds nothing. A win that finishes a league
// records the conquest and brings the member the league names.
export function finishArenaMatch(progress: GuildProgress, index: number, run: BattleRun): ArenaSettle {
  const result = battleResult(run);
  const match = ARENA_MATCHES[index];
  let won = false;
  let advanced = false;
  if (result.outcome === 'win' && index <= progress.cleared) {
    won = true;
    if (index === progress.cleared && progress.cleared < ARENA_MATCHES.length) {
      progress.cleared++;
      advanced = true;
    }
  }
  if (advanced) {
    for (const part of match.reward) {
      const key = arenaSkillKey(part);
      if (key && !progress.fresh.includes(key)) progress.fresh.push(key);
    }
  }
  const conquered: League[] = [];
  const recruited: GuildMember[] = [];
  if (won) {
    for (const league of LEAGUES) {
      if (!leagueConquered(progress.cleared, league)) continue;
      if (!progress.conquered.includes(league.id)) {
        progress.conquered.push(league.id);
        conquered.push(league);
      }
      if (league.recruit && !progress.roster.includes(league.recruit)) {
        progress.roster.push(league.recruit);
        progress.roster = ROSTER_ORDER.filter(id => progress.roster.includes(id));
        const member = ROSTER[league.recruit];
        if (member) recruited.push(member);
      }
    }
    normalizeGuildRules(progress);
  }
  dropUsedFresh(progress.rules, progress.fresh);
  return { outcome: result.outcome, won, advanced, match, conquered, recruited };
}
