// The party: the seat each member sits in, the formation the arena and the dives read, and the rules each member may
// carry. It reads the tables and never draws.
import {
  actionAllowed,
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitRule,
} from '../../data/gambits.ts';
import {
  BACK_SEATS,
  CLASS_CONDITIONS,
  COMMON_CONDITIONS,
  FORMATION_TUNE,
  FRONT_SEATS,
  ORIGINAL_FACE_COLOR,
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
} from '../../data/roster.ts';
import type { ClassKind, Row, Seat } from '../../data/types.ts';
import { elementOfAction } from '../elements.ts';
import { masterySlotBonus } from '../mastery.ts';
import type { GuildProgress } from './progress.ts';
import { partySeats, type ArenaParts } from './rewards.ts';

// A member's seat. A member with no saved seat falls back to its place in the party.
export function memberSeat(progress: GuildProgress, id: string): Seat {
  const seat = progress.arenaParty.seats[id];
  if (isSeat(seat)) return seat;
  const at = progress.arenaParty.members.indexOf(id);
  return isSeat(at + 1) ? ((at + 1) as Seat) : 1;
}

export function memberRow(progress: GuildProgress, id: string): Row {
  return seatRow(memberSeat(progress, id));
}

export function rowMembers(progress: GuildProgress, row: Row): string[] {
  return seatOrder(progress).filter(id => memberRow(progress, id) === row);
}

// Keep the party in seat order and the front row within its bounds: it never empties and never grows past its most.
// A stranded or downed member keeps its seat until it comes home; a retired member, teacher or apprentice leaves the
// party. A party that breaks another rule is pulled back to the nearest seats that hold.
export function normalizeFormation(progress: GuildProgress): void {
  const capacity = partySeats(progress.cleared);
  const party = progress.arenaParty;
  const apprentices = new Set(Object.values(progress.apprentices));
  party.members = party.members.filter(
    (id, at) =>
      progress.members[id] &&
      !progress.retired.includes(id) &&
      !progress.teachers.includes(id) &&
      !apprentices.has(id) &&
      party.members.indexOf(id) === at,
  );
  assignMissingSeats(progress);
  if (party.members.length > capacity) {
    party.members = seatOrder(progress).slice(0, capacity);
  }
  for (const id of Object.keys(party.seats)) {
    if (!party.members.includes(id)) delete party.seats[id];
  }
  let front = rowMembers(progress, 'front');
  if (front.length < FORMATION_TUNE.frontMin) {
    const free = freeSeats(progress, FRONT_SEATS);
    const back = rowMembers(progress, 'back');
    for (let i = 0; i < FORMATION_TUNE.frontMin - front.length; i++) {
      const seat = free[i];
      const id = back[i];
      if (seat === undefined || id === undefined) break;
      party.seats[id] = seat;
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
      party.seats[id] = seat;
    }
  }
  party.members = seatOrder(progress);
}

// Put the arena's party in the list's shape: the members in the guild, their seats, and the front row inside its bounds.
export interface ArenaPartyInput {
  members: readonly string[];
  seats?: Readonly<Record<string, Seat>>;
}

export function setArenaParty(progress: GuildProgress, input: ArenaPartyInput): void {
  progress.arenaParty.members = input.members.filter(
    (id, at) => progress.roster.includes(id) && input.members.indexOf(id) === at,
  );
  progress.arenaParty.seats = {};
  for (const [id, seat] of Object.entries(input.seats ?? {})) {
    if (progress.arenaParty.members.includes(id) && isSeat(seat)) progress.arenaParty.seats[id] = seat;
  }
  normalizeFormation(progress);
}

// Whether a member may move to a seat. An occupied seat swaps the two members. The move is refused when it would empty
// the front or fill it past its most.
export function seatMoveAllowed(progress: GuildProgress, id: string, seat: Seat): boolean {
  if (!progress.arenaParty.members.includes(id) || !isSeat(seat)) return false;
  const current = memberSeat(progress, id);
  if (current === seat) return false;
  const occupant =
    progress.arenaParty.members.find(other => other !== id && memberSeat(progress, other) === seat) ?? null;
  const front = progress.arenaParty.members.filter(other => {
    const at = other === id ? seat : other === occupant ? current : memberSeat(progress, other);
    return seatRow(at) === 'front';
  }).length;
  return front >= FORMATION_TUNE.frontMin && front <= formationFrontMax(partySeats(progress.cleared));
}

// Move a member to a seat. An occupied seat swaps the two members. The party stays in seat order.
export function setMemberSeat(progress: GuildProgress, id: string, seat: Seat): boolean {
  if (!seatMoveAllowed(progress, id, seat)) return false;
  const current = memberSeat(progress, id);
  const occupant =
    progress.arenaParty.members.find(other => other !== id && memberSeat(progress, other) === seat) ?? null;
  if (occupant) progress.arenaParty.seats[occupant] = current;
  progress.arenaParty.seats[id] = seat;
  progress.arenaParty.members = seatOrder(progress);
  return true;
}

// The party ids by seat. A party that has not been normalized yet still gets a stable order.
export function seatOrder(progress: GuildProgress): string[] {
  return [...progress.arenaParty.members].sort((a, b) => memberSeat(progress, a) - memberSeat(progress, b));
}

// Give a seat to every deployed member: an older save or a new member may not name one. A front member takes the
// lowest free front seat, a back member the lowest free back seat.
function assignMissingSeats(progress: GuildProgress): void {
  const used = new Set<Seat>();
  const party = progress.arenaParty;
  for (const id of party.members) {
    const seat = party.seats[id];
    if (isSeat(seat) && !used.has(seat)) used.add(seat);
    else delete party.seats[id];
  }
  for (const id of party.members) {
    if (party.seats[id]) continue;
    const preferred = progress.members[id]?.row === 'back' ? BACK_SEATS : FRONT_SEATS;
    const seat = preferred.find(item => !used.has(item)) ?? SEATS.find(item => !used.has(item));
    if (seat === undefined) break;
    party.seats[id] = seat;
    used.add(seat);
  }
}

function freeSeats(progress: GuildProgress, seats: readonly Seat[]): Seat[] {
  const used = new Set(Object.values(progress.arenaParty.seats));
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
      name: 'member.name.lisa',
      face: 'swordsman-1',
      faceColor: ORIGINAL_FACE_COLOR,
      growthKind: 'normal',
      growthCap: 30,
      condition: 'nearestEnemy',
    };
    out.push(normalizeMemberRules(rules[i] ?? [], parts, member));
  }
  return out;
}
