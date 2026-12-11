// The arena and the guild: the leagues the matches are split into, the archive a win adds to, the roster and the
// rules each member carries. It reads the battle module and never draws.
import { ARENA_BASE, ARENA_MATCHES, ARENA_TUNE, type ArenaMatch, type ArenaPart } from '../data/arena.ts';
import { WIPE_TUNE } from '../data/dive.ts';
import { DUNGEON_IDS, DUNGEONS } from '../data/dungeons.ts';
import { actionAllowed, pairAllowed, type ActionKind, type ConditionKind, type GambitRule } from '../data/gambits.ts';
import {
  LEAGUES,
  REWARD_OFFER_COUNT,
  REWARD_PICK_COUNT,
  leagueAlwaysParts,
  leagueCandidateKeys,
  leagueMatchIndexes,
  matchGrantsReward,
  rewardPartByKey,
  type League,
} from '../data/leagues.ts';
import {
  BACK_SEATS,
  CLASS_CONDITIONS,
  COMMON_CONDITIONS,
  FORMATION_TUNE,
  FRONT_SEATS,
  INITIAL_MEMBERS,
  INITIAL_PARTY,
  PARTY_TUNE,
  ROSTER,
  ROSTER_ORDER,
  SEATS,
  formationFrontMax,
  isSeat,
  memberConditionKinds,
  memberElementAllowed,
  memberMasteryActions,
  memberSlots,
  seatRow,
  temperamentAllows,
  type GuildMember,
} from '../data/roster.ts';
import type { ClassKind, DungeonId, PartySlot, Row, Seat } from '../data/types.ts';
import { battleResult, createBattle, type BattleOutcome, type BattleRun } from './battle.ts';
import type { GuildDive } from './dive.ts';
import { elementOfAction } from './elements.ts';
import { masteryRankCap, masterySlotBonus, masteryStatMul, newMasteryActions } from './mastery.ts';

export interface ArenaParts {
  conditions: readonly ConditionKind[];
  actions: readonly ActionKind[];
  slots: number;
  allies: readonly PartySlot[];
  // The comparison fills these in so a synthetic party can use the mastery tables: one member and one rank per ally.
  members?: readonly GuildMember[];
  masteryRanks?: readonly number[];
  slotLimit?: number; // the most rules a member may read; left out, the archive's slots
}

// The parts the archive holds after this many matches are cleared. A condition belongs to a member, so the archive's
// conditions are every member's conditions together. Only the first league rewards a win; a conquered league always
// grants its rule slots, and the parts picked at conquests come from the save.
export function arenaParts(
  cleared: number,
  chosen: readonly string[] = [],
  roster: readonly string[] = rosterFor(cleared),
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
  for (const key of chosen) {
    const part = rewardPartByKey(key);
    if (part) addPart(part, actions, allies, value => (slots = value));
  }
  return { conditions: rosterConditions(roster), actions, slots, allies };
}

// Every condition the members in the guild carry, in the roster's order and without repeats.
function rosterConditions(roster: readonly string[]): ConditionKind[] {
  const conditions: ConditionKind[] = [];
  for (const id of ROSTER_ORDER) {
    if (!roster.includes(id)) continue;
    const member = ROSTER[id];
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
  for (const id of ROSTER_ORDER) {
    if (!progress.roster.includes(id)) continue;
    const member = ROSTER[id];
    if (!member) continue;
    const held =
      kind === 'condition'
        ? memberConditionKinds(member).some(condition => condition === value)
        : memberActions(parts, member, memberRank(progress, id)).some(action => action === value);
    if (held) holders.push(id);
  }
  return holders;
}

// A reward part and where it comes to hand. The first league's matches carry their own rewards; a later league's
// parts are the previous league's conquest candidates, so the source names that conquest and the match that lists them.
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

// A conquest's open choice: the parts still on the table. It stays in the save until the player takes two, so closing
// the panel loses nothing.
export interface RewardOffer {
  league: string;
  keys: string[];
}

// A member left behind by a wipe: where it fell and how many other dives or matches it may wait through. A rescued
// member waits at the guild for a revive instead.
export interface StrandedMember {
  dungeon: DungeonId;
  floor: number; // 1-based floor the member fell on
  left: number; // other dives or matches that may end before the member is lost
}

// The guild's whole state: the arena's cleared count, the conquered leagues, the members, who is out, the rules each
// member keeps, and the archive's new parts. The save holds all of it.
export interface GuildProgress {
  cleared: number;
  conquered: string[]; // league ids
  roster: string[]; // member ids the guild has
  party: string[]; // the members who go out, in seat order
  seats: Record<string, Seat>; // the seat each deployed member sits in
  rules: Record<string, GambitRule[]>;
  fresh: string[]; // the archive's condition and action parts not used yet
  chosen: string[]; // the condition and action parts taken at conquests
  rewardPool: string[]; // the candidate keys not taken yet
  offer: RewardOffer | null; // a conquest reward waiting for the player
  dungeons: DungeonId[]; // the dungeons the guild has opened
  dives: GuildDive[]; // the dives in progress, one per group
  stranded: Record<string, StrandedMember>; // the members left in a dungeon, by member id
  downed: string[]; // the rescued members waiting for a revive
  memberExp: Record<string, number>; // the experience each member has stored
  materials: number; // the guild's materials, the dungeons' money
  introClosed: boolean; // the guild's how-to-play panel is folded away
  clearSeen: boolean; // the clear screen has been shown once
}

export interface MasteryUnlock {
  member: GuildMember;
  rank: number; // the rank the conquest opened
  actions: readonly ActionKind[]; // the skills the rank opens
  slots: number; // the rule slots the rank adds
  statGain: number; // the share the rank adds to HP and attack
}

export interface ArenaSettle {
  outcome: BattleOutcome;
  won: boolean;
  advanced: boolean; // this win opened the next match
  match: ArenaMatch;
  rewards: readonly ArenaPart[]; // the parts this win added by itself
  conquered: readonly League[]; // leagues this win finished
  recruited: readonly GuildMember[]; // members the conquests brought
  rewardOffer: RewardOffer | null; // a conquest reward left for the player to choose
  autoRewards: readonly string[]; // conquest candidates granted without a choice
  alwaysRewards: readonly ArenaPart[]; // the rule slots and seats the conquests granted
  masteryUnlocks: readonly MasteryUnlock[]; // skills the members learned as their ranks rose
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

export function createGuildProgress(): GuildProgress {
  const parts = arenaParts(0);
  const rules: Record<string, GambitRule[]> = {};
  const seats: Record<string, Seat> = {};
  for (const id of INITIAL_MEMBERS) {
    rules[id] = normalizeMemberRules([], parts, ROSTER[id]!);
  }
  const progress: GuildProgress = {
    cleared: 0,
    conquered: [],
    roster: [...INITIAL_MEMBERS],
    party: INITIAL_PARTY.filter(id => INITIAL_MEMBERS.includes(id)).slice(0, partySeats(0)),
    seats,
    rules,
    fresh: [],
    chosen: [],
    rewardPool: [],
    offer: null,
    dungeons: [],
    dives: [],
    stranded: {},
    downed: [],
    memberExp: {},
    materials: 0,
    introClosed: false,
    clearSeen: false,
  };
  refreshOpenDungeons(progress);
  normalizeFormation(progress);
  return progress;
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
  return arenaParts(progress.cleared, progress.chosen, progress.roster);
}

// The rank the conquered leagues open for every member. The arena grows no one by playing.
export function memberRank(progress: GuildProgress, id: string): number {
  if (!ROSTER[id]) return 1;
  return masteryRankCap(progress.conquered.length);
}

// The members who can go out now: in the guild, not on a dive, not stranded and not waiting for a revive.
export function readyMemberIds(progress: GuildProgress): string[] {
  const diving = new Set(divingMemberIds(progress));
  return progress.roster.filter(id => !diving.has(id) && !progress.stranded[id] && !progress.downed.includes(id));
}

// The members who go out, in seat order. A member out on a dive, stranded or downed is left out until it comes home.
export function deployedMembers(progress: GuildProgress): GuildMember[] {
  const ready = new Set(readyMemberIds(progress));
  return seatOrder(progress)
    .filter(id => ready.has(id))
    .map(id => ROSTER[id])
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

// Leave a wiped party on the floor it fell on. The wipe itself does not shorten anyone's wait. When no other member
// would stay ready to rescue the party, the party comes home instead.
export function strandParty(
  progress: GuildProgress,
  dungeon: DungeonId,
  floor: number,
  memberIds: readonly string[],
): boolean {
  const leaving = new Set(memberIds);
  const others = readyMemberIds(progress).filter(id => !leaving.has(id));
  if (others.length === 0) return false;
  for (const id of memberIds) {
    if (!progress.roster.includes(id)) continue;
    progress.stranded[id] = { dungeon, floor, left: WIPE_TUNE.lostAfter };
  }
  return true;
}

// Bring home every member stranded in this dungeon at or above the floor a party has cleared. They come home downed
// and wait for a revive.
export function rescueStranded(progress: GuildProgress, dungeon: DungeonId, floor: number): string[] {
  const rescued: string[] = [];
  for (const [id, entry] of Object.entries(progress.stranded)) {
    if (entry.dungeon !== dungeon || entry.floor > floor) continue;
    delete progress.stranded[id];
    if (progress.roster.includes(id) && !progress.downed.includes(id)) progress.downed.push(id);
    rescued.push(id);
  }
  return rescued;
}

// One other dive or match has ended: every stranded member has one less to wait. A member whose wait runs out is lost.
// The first members never leave the guild, so their wait stops at one.
export function endStrandedWait(progress: GuildProgress): void {
  let lost = false;
  for (const [id, entry] of Object.entries(progress.stranded)) {
    if (entry.left > 1) {
      entry.left -= 1;
      continue;
    }
    if (INITIAL_MEMBERS.includes(id)) continue;
    loseMember(progress, id);
    lost = true;
  }
  if (!lost) return;
  if (progress.party.length === 0) progress.party = progress.roster.slice(0, partySeats(progress.cleared));
  normalizeFormation(progress);
  normalizeGuildRules(progress);
}

// Pay the guild's materials to bring a rescued member back. A member that is not waiting, or a guild that cannot pay,
// is refused.
export function reviveMember(progress: GuildProgress, id: string): boolean {
  const at = progress.downed.indexOf(id);
  if (at < 0) return false;
  if (progress.materials < WIPE_TUNE.reviveMaterials) return false;
  progress.materials -= WIPE_TUNE.reviveMaterials;
  progress.downed.splice(at, 1);
  return true;
}

// A lost member leaves the guild and everything the guild kept for it.
function loseMember(progress: GuildProgress, id: string): void {
  delete progress.stranded[id];
  progress.roster = progress.roster.filter(other => other !== id);
  progress.party = progress.party.filter(other => other !== id);
  delete progress.seats[id];
  delete progress.rules[id];
  delete progress.memberExp[id];
}

// A member's seat. A member with no saved seat falls back to its place in the party.
export function memberSeat(progress: GuildProgress, id: string): Seat {
  const seat = progress.seats[id];
  if (isSeat(seat)) return seat;
  const at = progress.party.indexOf(id);
  return isSeat(at + 1) ? ((at + 1) as Seat) : 1;
}

export function memberRow(progress: GuildProgress, id: string): Row {
  return seatRow(memberSeat(progress, id));
}

export function rowMembers(progress: GuildProgress, row: Row): string[] {
  return seatOrder(progress).filter(id => memberRow(progress, id) === row);
}

// Keep the party in seat order and the front row within its bounds: it never empties and never grows past its most.
// A party that breaks either rule is pulled back to the nearest seats that hold.
export function normalizeFormation(progress: GuildProgress): void {
  const capacity = partySeats(progress.cleared);
  progress.party = progress.party.filter((id, at) => ROSTER[id] && progress.party.indexOf(id) === at);
  assignMissingSeats(progress);
  if (progress.party.length > capacity) {
    progress.party = seatOrder(progress).slice(0, capacity);
  }
  for (const id of Object.keys(progress.seats)) {
    if (!progress.party.includes(id)) delete progress.seats[id];
  }
  let front = rowMembers(progress, 'front');
  if (front.length < FORMATION_TUNE.frontMin) {
    const free = freeSeats(progress, FRONT_SEATS);
    const back = rowMembers(progress, 'back');
    for (let i = 0; i < FORMATION_TUNE.frontMin - front.length; i++) {
      const seat = free[i];
      const id = back[i];
      if (seat === undefined || id === undefined) break;
      progress.seats[id] = seat;
    }
    front = rowMembers(progress, 'front');
  }
  const frontMax = formationFrontMax(capacity);
  if (front.length > frontMax) {
    const free = freeSeats(progress, BACK_SEATS);
    const moving = front.slice().reverse();
    for (let i = 0; i < front.length - frontMax; i++) {
      const seat = free[i];
      const id = moving[i];
      if (seat === undefined || id === undefined) break;
      progress.seats[id] = seat;
    }
  }
  progress.party = seatOrder(progress);
}

// Move a member to a seat. An occupied seat swaps the two members. The move is refused when it would empty the front
// or fill it past its most. The party stays in seat order.
export function setMemberSeat(progress: GuildProgress, id: string, seat: Seat): boolean {
  if (!progress.party.includes(id) || !isSeat(seat)) return false;
  const current = memberSeat(progress, id);
  if (current === seat) return false;
  const occupant = progress.party.find(other => other !== id && memberSeat(progress, other) === seat) ?? null;
  const front = progress.party.filter(other => {
    const at = other === id ? seat : other === occupant ? current : memberSeat(progress, other);
    return seatRow(at) === 'front';
  }).length;
  if (front < FORMATION_TUNE.frontMin) return false;
  if (front > formationFrontMax(partySeats(progress.cleared))) return false;
  if (occupant) progress.seats[occupant] = current;
  progress.seats[id] = seat;
  progress.party = seatOrder(progress);
  return true;
}

// The party ids by seat. A party that has not been normalized yet still gets a stable order.
function seatOrder(progress: GuildProgress): string[] {
  return [...progress.party].sort((a, b) => memberSeat(progress, a) - memberSeat(progress, b));
}

// Give a seat to every deployed member: an older save or a new member may not name one. A front member takes the
// lowest free front seat, a back member the lowest free back seat.
function assignMissingSeats(progress: GuildProgress): void {
  const used = new Set<Seat>();
  for (const id of progress.party) {
    const seat = progress.seats[id];
    if (isSeat(seat) && !used.has(seat)) used.add(seat);
    else delete progress.seats[id];
  }
  for (const id of progress.party) {
    if (progress.seats[id]) continue;
    const preferred = ROSTER[id]?.row === 'back' ? BACK_SEATS : FRONT_SEATS;
    const seat = preferred.find(item => !used.has(item)) ?? SEATS.find(item => !used.has(item));
    if (seat === undefined) break;
    progress.seats[id] = seat;
    used.add(seat);
  }
}

function freeSeats(progress: GuildProgress, seats: readonly Seat[]): Seat[] {
  const used = new Set(Object.values(progress.seats));
  return seats.filter(seat => !used.has(seat));
}

export function memberSlotsFor(parts: ArenaParts, member: GuildMember, rank = 1): number {
  return memberSlots(parts.slots, member.temperament) + masterySlotBonus(rank);
}

// The actions a member may put in a rule: the archive's actions, the skills its mastery has opened, the temperament's
// veto, and the attributes the member's magic may carry.
export function memberActions(parts: ArenaParts, member: GuildMember, rank = 1): ActionKind[] {
  const actions = [...parts.actions];
  for (const action of memberMasteryActions(member, rank)) {
    if (!actions.includes(action)) actions.push(action);
  }
  return actions.filter(
    action =>
      actionAllowed(member.classKind, action) &&
      temperamentAllows(member.temperament, action) &&
      memberActionElementAllowed(member, action),
  );
}

// A mage casts only the attributes its table names; an action without an attribute is open to every class.
function memberActionElementAllowed(member: GuildMember, action: ActionKind): boolean {
  const element = elementOfAction(action);
  return element === null || memberElementAllowed(member, element);
}

// A condition that names an attribute follows the same table as the mage's actions.
function memberConditionElementAllowed(member: GuildMember, condition: GambitRule['when']): boolean {
  return condition.kind !== 'enemyWeakTo' || memberElementAllowed(member, condition.element);
}

// The conditions a member may put in a rule: the common ones, its class's, its own, and only those that pair with an
// action it can use.
export function memberConditions(parts: ArenaParts, member: GuildMember, rank = 1): ConditionKind[] {
  const actions = memberActions(parts, member, rank);
  return memberConditionKinds(member).filter(condition => actions.some(action => pairAllowed(condition, action)));
}

// A rule is usable when the member carries the condition, the member's mastery has opened the action, the temperament
// allows it, and the action is done to the kind of character the condition picks.
export function memberRuleAllowed(parts: ArenaParts, member: GuildMember, rule: GambitRule, rank = 1): boolean {
  return (
    memberConditionKinds(member).includes(rule.when.kind) &&
    memberConditionElementAllowed(member, rule.when) &&
    memberActions(parts, member, rank).includes(rule.then) &&
    pairAllowed(rule.when.kind, rule.then)
  );
}

export function normalizeMemberRules(
  rules: readonly GambitRule[],
  parts: ArenaParts,
  member: GuildMember,
  rank = 1,
): GambitRule[] {
  const slots = memberSlotsFor(parts, member, rank);
  const kept: GambitRule[] = [];
  for (const rule of rules) {
    if (!memberRuleAllowed(parts, member, rule, rank)) continue;
    kept.push(cloneRule(rule));
    if (kept.length >= slots) break;
  }
  while (kept.length < slots) kept.push(fallbackRule());
  return kept;
}

// Bring every member's rules up with the archive, the mastery and the temperament: locked rows drop and short lists
// fill with the plain attack.
export function normalizeGuildRules(progress: GuildProgress): void {
  const parts = guildParts(progress);
  for (const id of progress.roster) {
    const member = ROSTER[id];
    if (!member) continue;
    progress.rules[id] = normalizeMemberRules(progress.rules[id] ?? [], parts, member, memberRank(progress, id));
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
    case 'enemyCountAtLeast':
      return { when: { kind: rule.when.kind, count: rule.when.count }, then: rule.then };
    default:
      return { when: { kind: rule.when.kind }, then: rule.then };
  }
}

// A rule is usable when the class carries the condition and the action, and the condition fits the action.
export function arenaRuleAllowed(parts: ArenaParts, classKind: ClassKind, rule: GambitRule): boolean {
  const conditions = [...COMMON_CONDITIONS, ...CLASS_CONDITIONS[classKind]];
  return (
    conditions.includes(rule.when.kind) &&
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

export function leagueProgress(progress: GuildProgress, league: League): { won: number; total: number } {
  const indexes = leagueMatchIndexes(league);
  return { won: indexes.filter(index => index < progress.cleared).length, total: indexes.length };
}

// The battle a match starts. The party, each member's rule list, the largest slot count and the mastery stat gain all
// come from the guild.
export function startArenaBattle(progress: GuildProgress, index: number, seed: number): BattleRun {
  const parts = guildParts(progress);
  const members = deployedMembers(progress);
  const party = deployedSlots(progress);
  const ranks = members.map(member => memberRank(progress, member.id));
  const partyGambits = members.map((member, at) =>
    normalizeMemberRules(progress.rules[member.id] ?? [], parts, member, ranks[at] ?? 1),
  );
  const slotLimit = members.reduce(
    (most, member, at) => Math.max(most, memberSlotsFor(parts, member, ranks[at] ?? 1)),
    0,
  );
  return createBattle({
    enemies: ARENA_MATCHES[index].enemies,
    seed,
    level: ARENA_TUNE.level,
    party,
    partyGambits,
    slotLimit,
    masteryRanks: ranks,
  });
}

// After a match: only a win on the open match advances. A replay win adds nothing. A win that finishes a league
// records the conquest, brings the member the league names, and opens the choice of that league's parts. A conquest
// also raises every member's mastery rank, and the ranks' skills, rule slots and stat gain come back with it.
export function finishArenaMatch(progress: GuildProgress, index: number, run: BattleRun): ArenaSettle {
  const result = battleResult(run);
  const match = ARENA_MATCHES[index];
  const rankBefore = masteryRankCap(progress.conquered.length);
  let won = false;
  let advanced = false;
  if (result.outcome === 'win' && index <= progress.cleared) {
    won = true;
    if (index === progress.cleared && progress.cleared < ARENA_MATCHES.length) {
      progress.cleared++;
      advanced = true;
    }
  }
  const rewards: readonly ArenaPart[] = advanced && matchGrantsReward(index) ? match.reward : [];
  for (const part of rewards) {
    const key = arenaSkillKey(part);
    if (key && !progress.fresh.includes(key)) progress.fresh.push(key);
  }
  const conquered: League[] = [];
  const recruited: GuildMember[] = [];
  const alwaysRewards: ArenaPart[] = [];
  let rewardOffer: RewardOffer | null = null;
  const autoRewards: string[] = [];
  if (won) {
    for (const league of LEAGUES) {
      if (!leagueConquered(progress.cleared, league)) continue;
      if (!progress.conquered.includes(league.id)) {
        progress.conquered.push(league.id);
        conquered.push(league);
        alwaysRewards.push(...leagueAlwaysParts(league));
        const opened = openLeagueReward(progress, league);
        if (opened.offer) rewardOffer = opened.offer;
        autoRewards.push(...opened.auto);
      }
      if (league.recruit && !progress.roster.includes(league.recruit)) {
        progress.roster.push(league.recruit);
        progress.roster = ROSTER_ORDER.filter(id => progress.roster.includes(id));
        const member = ROSTER[league.recruit];
        if (member) recruited.push(member);
      }
    }
  }
  // A conquest opens the next rank for everyone, including the member it just brought.
  const rankAfter = masteryRankCap(progress.conquered.length);
  const masteryUnlocks: MasteryUnlock[] = [];
  for (const id of progress.roster) {
    const member = ROSTER[id];
    if (!member) continue;
    const actions = newMasteryActions(member, rankBefore, rankAfter);
    const slots = masterySlotBonus(rankAfter) - masterySlotBonus(rankBefore);
    const statGain = masteryStatMul(rankAfter) - masteryStatMul(rankBefore);
    if (actions.length > 0 || slots > 0 || statGain > 0) {
      masteryUnlocks.push({ member, rank: rankAfter, actions, slots, statGain });
    }
  }
  normalizeGuildRules(progress);
  dropUsedFresh(progress.rules, progress.fresh);
  refreshOpenDungeons(progress);
  // The match ended, so the members waiting out a wipe have one less dive or match to wait through.
  endStrandedWait(progress);
  return {
    outcome: result.outcome,
    won,
    advanced,
    match,
    rewards,
    conquered,
    recruited,
    rewardOffer,
    autoRewards,
    alwaysRewards,
    masteryUnlocks,
  };
}

// The candidates a conquest puts on the table: its own league's parts first, then the ones earlier conquests left.
function openLeagueReward(progress: GuildProgress, league: League): { offer: RewardOffer | null; auto: string[] } {
  const candidates = [...leagueCandidateKeys(league), ...progress.rewardPool];
  progress.rewardPool = candidates.filter((key, at) => candidates.indexOf(key) === at);
  if (progress.offer) return { offer: null, auto: [] };
  if (progress.rewardPool.length < REWARD_OFFER_COUNT) {
    const auto = [...progress.rewardPool];
    for (const key of auto) takeRewardPart(progress, key);
    progress.rewardPool = [];
    return { offer: null, auto };
  }
  const offer: RewardOffer = { league: league.id, keys: progress.rewardPool.slice(0, REWARD_OFFER_COUNT) };
  progress.offer = offer;
  return { offer, auto: [] };
}

function takeRewardPart(progress: GuildProgress, key: string): void {
  if (!progress.chosen.includes(key)) progress.chosen.push(key);
  if (!progress.fresh.includes(key)) progress.fresh.push(key);
}

// Take the two parts the player picked. The parts not picked stay in the pool for the next conquest.
export function chooseLeagueReward(progress: GuildProgress, keys: readonly string[]): boolean {
  const offer = progress.offer;
  if (!offer) return false;
  const picked = [...new Set(keys)];
  if (picked.length !== Math.min(REWARD_PICK_COUNT, offer.keys.length)) return false;
  if (!picked.every(key => offer.keys.includes(key))) return false;
  for (const key of picked) takeRewardPart(progress, key);
  const taken = new Set(picked);
  progress.rewardPool = progress.rewardPool.filter(key => !taken.has(key));
  progress.offer = null;
  return true;
}
