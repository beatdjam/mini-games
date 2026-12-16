// The archive and the leagues: the parts a win adds, the skills still new, where each part comes to hand, and the seats
// and leagues the conquests open. It reads the tables and never draws.
import { ARENA_BASE, ARENA_MATCHES, type ArenaMatch, type ArenaPart } from '../../data/arena.ts';
import type { ActionKind, ConditionKind, GambitRule } from '../../data/gambits.ts';
import { LEAGUES, leagueAlwaysParts, leagueMatchIndexes, matchGrantsReward, type League } from '../../data/leagues.ts';
import {
  INITIAL_MEMBERS,
  PARTY_TUNE,
  ROSTER,
  ROSTER_ORDER,
  memberConditionKinds,
  type GuildMember,
} from '../../data/roster.ts';
import type { BossId, PartySlot } from '../../data/types.ts';
import type { GrowthKind } from '../../data/growth.ts';

export interface ArenaParts {
  conditions: readonly ConditionKind[];
  actions: readonly ActionKind[];
  slots: number;
  allies: readonly PartySlot[];
  // The comparison fills these in so a synthetic party can use the mastery tables and each ally its own level and
  // growth: one member, one rank, one level and one pace per ally.
  members?: readonly GuildMember[];
  masteryRanks?: readonly number[];
  levels?: readonly number[];
  growthKinds?: readonly GrowthKind[];
  slotLimit?: number; // the most rules a member may read; left out, the archive's slots
}

// The parts the archive holds after this many matches are cleared. A condition belongs to a member, so the archive's
// conditions are every member's conditions together. Only the first league rewards a win; a conquered league always
// grants its rule slots.
export function arenaParts(
  cleared: number,
  roster: readonly string[] = rosterFor(cleared),
  members?: Readonly<Record<string, GuildMember>>,
): ArenaParts {
  const actions = [...ARENA_BASE.actions];
  const allies = ARENA_BASE.allies.map(ally => ({ ...ally }));
  let slots = ARENA_BASE.slots;
  const limit = Math.max(0, Math.min(ARENA_MATCHES.length, cleared));
  for (let i = 0; i < limit; i++) {
    if (!matchGrantsReward(i)) continue;
    for (const part of ARENA_MATCHES[i].reward) addPart(part, actions, allies, value => (slots = value));
  }
  for (const league of LEAGUES) {
    if (!leagueConquered(cleared, league)) continue;
    for (const part of leagueAlwaysParts(league)) addPart(part, actions, allies, value => (slots = value));
  }
  return { conditions: rosterConditions(roster, members), actions, slots, allies };
}

// Every condition the members in the guild carry, in the roster's order and without repeats. A guild that names its
// own members reads them; the bare table falls back to the fixed slots.
function rosterConditions(roster: readonly string[], members?: Readonly<Record<string, GuildMember>>): ConditionKind[] {
  const conditions: ConditionKind[] = [];
  const order = [...ROSTER_ORDER, ...roster.filter(id => !ROSTER_ORDER.includes(id))];
  for (const id of order) {
    if (!roster.includes(id)) continue;
    const member = members?.[id] ?? ROSTER[id];
    if (!member) continue;
    for (const condition of memberConditionKinds(member)) {
      if (!conditions.includes(condition)) conditions.push(condition);
    }
  }
  return conditions;
}

function addPart(part: ArenaPart, actions: ActionKind[], allies: PartySlot[], setSlots: (slots: number) => void): void {
  switch (part.kind) {
    case 'condition':
      // A condition is part of a member now, not a shared reward part.
      return;
    case 'action':
      if (!actions.includes(part.action)) actions.push(part.action);
      return;
    case 'slots':
      setSlots(part.slots);
      return;
    case 'seats':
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

// A reward part and where it comes to hand. The first league's matches carry their own rewards; a later league's parts
// are the previous league's conquest reward, so the source names that conquest and the match that lists them.
export interface RewardPartSource {
  part: ArenaPart;
  league: League;
  match: ArenaMatch;
  conquest: boolean;
}

function sourcePartKey(part: ArenaPart): string {
  switch (part.kind) {
    case 'condition':
      return `condition:${part.condition}`;
    case 'action':
      return `action:${part.action}`;
    case 'slots':
      return `slots:${part.slots}`;
    case 'seats':
      return `seats:${part.seats}`;
    case 'ally':
      return `ally:${part.ally.classKind}:${part.ally.row}`;
  }
}

// Every condition, action and rule-slot part the reward tables name, once each, in the tables' order.
export function rewardPartSources(): RewardPartSource[] {
  const sources: RewardPartSource[] = [];
  const seen = new Set<string>();
  for (const league of LEAGUES) {
    const leagueAt = LEAGUES.indexOf(league);
    for (const id of league.matchIds) {
      const matchAt = ARENA_MATCHES.findIndex(match => match.id === id);
      const match = ARENA_MATCHES[matchAt];
      if (!match) continue;
      const direct = matchGrantsReward(matchAt);
      const sourceLeague = direct ? league : LEAGUES[leagueAt - 1];
      if (!sourceLeague) continue;
      for (const part of match.reward) {
        if (part.kind === 'seats' || part.kind === 'ally') continue;
        const key = sourcePartKey(part);
        if (seen.has(key)) continue;
        seen.add(key);
        sources.push({ part, league: sourceLeague, match, conquest: !direct });
      }
    }
  }
  return sources;
}

export interface MasteryUnlock {
  member: GuildMember;
  rank: number; // the rank the conquest opened
  actions: readonly ActionKind[]; // the skills the rank opens
  slots: number; // the rule slots the rank adds
  statGain: number; // the share the rank adds to HP and attack
}

// The party's seats after this many matches are cleared: the tune's first seats plus what the conquests opened. A
// seat part adds the seats it names, so a save from before the seats still opens with the cap its leagues allow.
export function partySeats(cleared: number): number {
  let seats = PARTY_TUNE.seats;
  for (const league of LEAGUES) {
    if (!leagueConquered(cleared, league)) continue;
    for (const part of leagueAlwaysParts(league)) {
      if (part.kind === 'seats') seats += part.seats;
    }
  }
  return seats;
}

// A league is conquered when every one of its matches is won. Its matches stay open for a replay.
export function leagueConquered(cleared: number, league: League): boolean {
  const indexes = leagueMatchIndexes(league);
  return indexes.length > 0 && indexes.every(index => index < cleared);
}

// The matches before a league's first one are won, which is the league-against-league gate.
export function leaguePreviousCleared(cleared: number, league: League): boolean {
  const indexes = leagueMatchIndexes(league);
  return indexes.length > 0 && indexes[0] < cleared + 1;
}

// The dungeon boss a league waits behind, or null when the guild has already defeated it or the league has no gate.
export function leagueBossGateMissing(league: League, bosses: readonly BossId[]): BossId | null {
  return league.bossGate && !bosses.includes(league.bossGate) ? league.bossGate : null;
}

// A league opens once the league before it is cleared and its dungeon boss, when it has one, is defeated.
export function leagueOpen(cleared: number, league: League, bosses: readonly BossId[]): boolean {
  return leaguePreviousCleared(cleared, league) && leagueBossGateMissing(league, bosses) === null;
}

// The first match in the league still to win, or the league's first match when it is conquered.
export function firstOpenMatch(cleared: number, leagueId: string): number {
  const league = LEAGUES.find(item => item.id === leagueId);
  if (!league) return Math.min(cleared, ARENA_MATCHES.length - 1);
  const indexes = leagueMatchIndexes(league);
  return indexes.find(index => index >= cleared) ?? indexes[0] ?? 0;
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
