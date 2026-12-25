// The guild's dive: a party of guild members walks a dungeon's floors, carrying its wounds, and brings home experience
// for the members and materials for the guild. The party, its seats and its rules come from the guild. It reads the
// battle and the guild and never draws.
import { BOSSES, bossOnEncounter } from '../data/bosses.ts';
import { DIVE_EXP_TUNE, DIVE_TUNE } from '../data/dive.ts';
import { DUNGEONS } from '../data/dungeons.ts';
import { BATTLE_RULES } from '../data/rules.ts';
import { SEATS, BACK_SEATS, FRONT_SEATS, isSeat, seatRow } from '../data/roster.ts';
import type { ActionKind, GambitRule, RetreatRule } from '../data/gambits.ts';
import type { DungeonId, EncounterId, PartySlot, Seat } from '../data/types.ts';
import {
  endDownedWait,
  endStrandedWait,
  guildParts,
  leagueRescue,
  memberActions,
  memberConditions,
  memberDef,
  memberGrowth,
  memberLevel,
  memberRank,
  normalizeMemberRules,
  openDungeons,
  partySeats,
  readyMemberIds,
  refreshScoutCandidates,
  rescueStranded,
  strandParty,
  trainApprentices,
  type GuildProgress,
} from './arena.ts';
import {
  battleResult,
  createBattle,
  lossReasons,
  stepBattle,
  unusedRulesAcross,
  type BattleResult,
  type BattleRun,
  type FallenAlly,
  type LossReasonMember,
  type MemberUnusedRules,
} from './battle.ts';
import {
  floorSeed,
  type DiveEnd,
  type DiveFloor,
  type DiveResult,
  type GuildDive,
  type GuildDiveMember,
  type RescueOutcome,
  type RetreatCheck,
  type SettledDive,
} from './dive.ts';
import { addDiveCarry, diveCarryAmount } from './guild/carry.ts';
import { dungeonWearOf, dungeonWearRewardMul, recordDiveWear } from './guild/diveWear.ts';
import { memberEquipmentBonus, memberEquipmentEffects } from './guild/equipment.ts';
import { dungeonRecordOf, recordDiveDepth } from './guild/depthRecord.ts';
import { floorOmenAt, recordClearedFloor } from './guild/floorOmen.ts';
import { detachDivePartyMember, divePartyFor, partyGroupCap, rememberDiveParty } from './guild/diveParty.ts';
import { clampExperience, memberLevelCap } from './growth.ts';
import { memberStats } from './memberStats.ts';
import { retreatRowHolds, type RetreatView } from './retreat.ts';

export interface GuildDiveOptions {
  dungeon: DungeonId;
  seed: number;
  members: readonly string[]; // member ids, in the order the dive lines up
  retreat: readonly RetreatRule[];
  seats?: readonly Seat[]; // optional seats in member order; a member without one takes its guild seat
  partyId?: string; // the remembered party the dive set out from
}

// The parties to send at once, in the order their seeds are given. The ids leave out no party: every party the guild
// remembers goes out, with its own dungeon, members, seats and retreat rows.
export interface GuildBatchOptions {
  partyIds?: readonly string[];
  seeds?: readonly number[];
}

// One member's full HP, MP and spirit at its own level, with the mastery rank's growth on HP.
export interface DiveMax {
  hp: number;
  mp: number;
  spirit: number;
}

interface DiveBase {
  party: PartySlot[];
  ranks: number[];
}

// Start a dive with the guild's members. The dungeon must be open, the members must be in the guild, and nobody may
// already be out on another dive. The dive joins the guild's list so the page can show more than one.
export function createGuildDive(progress: GuildProgress, options: GuildDiveOptions): GuildDive | null {
  if (!openDungeons(progress).includes(options.dungeon)) return null;
  const ready = new Set(readyMemberIds(progress));
  const capacity = partySeats(progress.cleared);
  const ids: string[] = [];
  const preferred: (Seat | undefined)[] = [];
  options.members.forEach((id, at) => {
    if (!memberDef(progress, id) || !progress.roster.includes(id) || !ready.has(id) || ids.includes(id)) return;
    if (ids.length >= capacity) return;
    ids.push(id);
    preferred.push(options.seats?.[at]);
  });
  if (ids.length === 0) return null;

  const seats = diveSeats(progress, ids, preferred);
  const maxes = memberMaxes(progress, ids);
  const members: GuildDiveMember[] = ids.map((id, at) => ({
    id,
    seat: seats[at]!,
    hp: maxes[at]!.hp,
    mp: maxes[at]!.mp,
    spirit: maxes[at]!.spirit,
    alive: true,
  }));
  const parts = guildParts(progress);
  const rules: Record<string, GambitRule[]> = {};
  const fallbacks: Record<string, ActionKind> = {};
  for (const id of ids) {
    const def = memberDef(progress, id)!;
    rules[id] = normalizeMemberRules(progress.rules[id] ?? [], parts, def, memberRank(progress, id));
    fallbacks[id] = progress.fallbacks[id] ?? 'attack';
  }
  const retreat = options.retreat.length > 0 ? options.retreat.map(rule => cloneRetreat(rule)) : [neverRetreat()];
  const dive: GuildDive = {
    dungeon: options.dungeon,
    floorIndex: 0,
    seed: options.seed >>> 0,
    members,
    rules,
    fallbacks,
    retreat,
    records: [],
    depth: 0,
    end: null,
    depthRecordBefore: dungeonRecordOf(progress.dungeonRecords, options.dungeon).deepest,
    exp: 0,
    money: 0,
    materials: 0,
  };
  // A party that starts while no other is out opens a new batch, so the last batch's kept results no longer apply.
  if (progress.dives.length === 0) progress.settledDives = [];
  progress.dives.push(dive);
  // The party that sets out keeps its chosen members: a member another remembered party held leaves that party.
  const keep = options.partyId ?? divePartyFor(progress, options.dungeon)?.id ?? null;
  for (const id of ids) detachDivePartyMember(progress, id, keep);
  const party = rememberDiveParty(progress, dive.dungeon, dive.members, dive.retreat, options.partyId);
  if (party) dive.partyId = party.id;
  return dive;
}

// Send every party the guild remembers to its own dungeon at once, or only the parties the options name. Each party
// runs on its own; the seeds are given per party, in the list's order. A party the guild cannot send is left out.
export function launchGuildDives(progress: GuildProgress, options: GuildBatchOptions = {}): GuildDive[] {
  const wanted = options.partyIds ? new Set(options.partyIds) : null;
  const parties = progress.diveParties
    .filter(party => !wanted || wanted.has(party.id))
    .slice(0, partyGroupCap(progress));
  const dives: GuildDive[] = [];
  parties.forEach((party, at) => {
    const dive = createGuildDive(progress, {
      dungeon: party.destination as DungeonId,
      seed: options.seeds?.[at] ?? 0,
      members: party.members,
      seats: party.members.map(id => party.seats[id] ?? 1),
      retreat: party.retreat,
      partyId: party.id,
    });
    if (dive) dives.push(dive);
  });
  return dives;
}

// The battlefield the dive's next floor starts: the members' carried HP, MP and spirit, their seats, their rules,
// their own levels and growth, and the floor's own level for the enemies.
export function startGuildDiveBattle(progress: GuildProgress, dive: GuildDive): BattleRun {
  const { party, ranks } = diveBase(progress, dive);
  const gambits = dive.members.map(member => dive.rules[member.id] ?? []);
  const fallbacks = dive.members.map(member => dive.fallbacks[member.id] ?? 'attack');
  const slotLimit = dive.members.reduce((most, member) => Math.max(most, dive.rules[member.id]?.length ?? 0), 0);
  return createBattle({
    encounter: DUNGEONS[dive.dungeon].floors[dive.floorIndex]!,
    seed: floorSeed(dive.seed, dive.floorIndex),
    levels: dive.members.map(member => memberLevel(progress, member.id)),
    growth: dive.members.map(member => memberGrowth(progress, member.id)),
    enemyLevel: DUNGEONS[dive.dungeon].floorLevels[dive.floorIndex]!,
    party,
    partyGambits: gambits,
    fallbacks,
    slotLimit,
    masteryRanks: ranks,
    equipment: dive.members.map(member => memberEquipmentBonus(progress, member.id)),
    aptitude: dive.members.map(member => memberDef(progress, member.id)?.aptitude),
    inheritance: dive.members.map(member => memberDef(progress, member.id)?.inheritance?.ability),
    effects: dive.members.map(member => memberEquipmentEffects(progress, member.id)),
    start: dive.members.map(member => ({
      hp: member.hp,
      mp: member.mp,
      spirit: member.spirit,
      alive: member.alive,
    })),
  });
}

// Move the dive past the floor it just fought. A wipe or a clear ends it; so does a climbed retreat row or a battle
// that hit its time limit. The end settles the reward into the guild and takes the dive off the list. A dive that has
// ended takes no more floors: its last floor stands, so one press cannot settle it twice.
export function finishGuildDiveFloor(progress: GuildProgress, dive: GuildDive, run: BattleRun): DiveFloor {
  const last = dive.records[dive.records.length - 1];
  if (dive.end && last) return last;
  const floor = dive.floorIndex + 1;
  const encounter = DUNGEONS[dive.dungeon].floors[dive.floorIndex]!;
  const result = battleResult(run);
  const anyAlive = run.allies.some(ally => ally.alive);
  for (let at = 0; at < dive.members.length; at++) {
    const member = dive.members[at]!;
    const ally = run.allies[at];
    if (!ally) continue;
    member.hp = ally.hp;
    member.mp = ally.mp;
    member.spirit = ally.spirit;
    member.alive = ally.alive;
  }
  const maxes = diveMaxes(progress, dive);

  let end: DiveEnd | null = null;
  let retreat: RetreatCheck | null = null;
  if (!anyAlive) {
    end = 'wipe';
  } else if (result.outcome !== 'win') {
    end = 'return';
  } else {
    dive.depth++;
    // The cleared floor adds its money and materials to the load the dive brings home, up to its capacity.
    addDiveCarry(dive, DIVE_TUNE.moneyPerFloor, DIVE_TUNE.materialsPerFloor);
    recordClearedFloor(progress, dive.dungeon, floor);
    // The cleared floor is reached, so the members stranded there or shallower come home.
    addRescued(dive, rescueStranded(progress, dive.dungeon, floor));
    if (dive.floorIndex + 1 >= DUNGEONS[dive.dungeon].floors.length) {
      end = 'clear';
    } else {
      restMembers(dive.members, maxes);
      const view = retreatView(progress, dive, maxes);
      const held = retreatRowHolds(dive.retreat, view);
      retreat = { rules: dive.retreat, held };
      if (held !== null) end = 'return';
      else dive.floorIndex++;
    }
  }

  const report = guildFloorReport(dive, result);
  const record: DiveFloor = {
    floor,
    encounter,
    outcome: result.outcome,
    hpRatio: partyHpRatio(dive.members, maxes),
    allyHp: dive.members.map(member => member.hp),
    retreat,
    end,
    firstFallen: report.firstFallen,
    unusedRules: report.unusedRules,
  };
  dive.records.push(record);
  if (end) {
    dive.end = end;
    if (end === 'wipe') {
      dive.exp = 0;
      dive.money = 0;
      dive.materials = 0;
      delete dive.wearCut;
      delete dive.carryOverflow;
      dive.lossReasons = lossReasons(result, guildDiveReasonMembers(progress, dive));
    } else {
      let money = dive.money;
      let materials = dive.materials;
      if (end === 'clear') {
        const reward = addBossReward(progress, dive, encounter);
        if (reward) {
          money += reward.money;
          materials += reward.materials;
        }
      }
      applyDiveReward(progress, dive, money, materials);
    }
    settleGuildDive(progress, dive);
  }
  return record;
}

// A dive run to its end, for a test or the batch button. A dungeon that is not open returns null.
export function runGuildDive(progress: GuildProgress, options: GuildDiveOptions): DiveResult | null {
  const dive = createGuildDive(progress, options);
  if (!dive) return null;
  while (!dive.end) {
    const run = startGuildDiveBattle(progress, dive);
    while (!run.done) stepBattle(run);
    finishGuildDiveFloor(progress, dive, run);
  }
  return guildDiveResult(progress, dive);
}

export function guildDiveResult(progress: GuildProgress, dive: GuildDive): DiveResult {
  const maxes = diveMaxes(progress, dive);
  return {
    end: dive.end ?? 'return',
    depth: dive.depth,
    exp: dive.exp,
    money: dive.money,
    materials: dive.materials,
    hpRatio: partyHpRatio(dive.members, maxes),
    floors: dive.records,
    unusedRules: unusedRulesAcross(dive.records),
  };
}

// The wiped floor's party as the loss reasons see it: battle slot ids map to the party order, and each member's
// current conditions and actions let a fix name only what that member can use now.
function guildDiveReasonMembers(progress: GuildProgress, dive: GuildDive): LossReasonMember[] {
  const parts = guildParts(progress);
  return dive.members.flatMap((member, at) => {
    const def = memberDef(progress, member.id);
    if (!def) return [];
    const rank = memberRank(progress, member.id);
    return [
      {
        id: `${def.classKind}-${at}`,
        classKind: def.classKind,
        nameKey: def.name,
        conditions: memberConditions(parts, def, rank),
        actions: memberActions(parts, def, rank),
      },
    ];
  });
}

// A floor's battle report with the guild's member ids instead of the battle's slot ids (`mage-2` -> the member id).
function guildFloorReport(
  dive: GuildDive,
  result: BattleResult,
): { firstFallen: FallenAlly | null; unusedRules: MemberUnusedRules[] } {
  const firstFallen = result.firstFallen
    ? { ...result.firstFallen, id: guildMemberIdAtBattle(dive, result.firstFallen.id) }
    : null;
  const unusedRules = result.unusedRules.map(group => ({
    id: guildMemberIdAtBattle(dive, group.id),
    rules: group.rules.map(rule => ({ ...rule })),
  }));
  return { firstFallen, unusedRules };
}

// A battle ally's id ends with its slot index in the dive's member order.
function guildMemberIdAtBattle(dive: GuildDive, battleId: string): string {
  const at = Number(battleId.slice(battleId.lastIndexOf('-') + 1));
  return Number.isInteger(at) ? (dive.members[at]?.id ?? battleId) : battleId;
}

// The batch's one result: every party's end, depth, experience, money, materials and the floor it left members on, with
// the totals. The result waits until every party is home; a batch still out has none yet.
export interface GuildBatchResult {
  parties: readonly SettledDive[];
  totals: {
    exp: number;
    money: number;
    materials: number;
    stranded: number; // parties that wiped
  };
}

export function guildBatchResult(progress: GuildProgress): GuildBatchResult | null {
  if (progress.dives.length > 0 || progress.settledDives.length === 0) return null;
  const parties = [...progress.settledDives];
  let exp = 0;
  let money = 0;
  let materials = 0;
  let stranded = 0;
  for (const party of parties) {
    exp += party.exp;
    money += party.money;
    materials += party.materials;
    if (party.stranded !== null) stranded++;
  }
  return { parties, totals: { exp, money, materials, stranded } };
}

// The batch's result is on screen: the guild keeps its per-party results no longer.
export function clearSettledDives(progress: GuildProgress): void {
  progress.settledDives = [];
}

// Pay the dive's reward into the guild. A wipe carries nothing home and leaves the party stranded on its floor. A
// guild the settle leaves nobody to send sends no rescue of its own, so the league brings the stranded home. A party
// still below keeps the league away, so it can reach the stranded floor and bring its own home first. The dive leaves
// the guild's list and its result joins the batch.
export function settleGuildDive(progress: GuildProgress, dive: GuildDive): void {
  const at = progress.dives.indexOf(dive);
  if (at < 0) return;
  progress.dives.splice(at, 1);
  // A dive that ends clears the receptionist's line about the last lost match.
  progress.homeLossFact = null;
  // The dive ended: the floors it cleared stay cleared for the departure, and its dungeon grows trodden by them.
  recordClearedFloor(progress, dive.dungeon, dive.depth);
  recordDiveWear(progress.dungeonWear, openDungeons(progress), dive.dungeon, dive.depth);
  // The dive ended: its dungeon keeps the deepest floor cleared and counts a clear.
  const depthRecord = recordDiveDepth(
    progress.dungeonRecords,
    dive.dungeon,
    dive.depth,
    dive.end ?? 'return',
    dive.depthRecordBefore ?? dungeonRecordOf(progress.dungeonRecords, dive.dungeon).deepest,
  );
  if (depthRecord) dive.depthRecord = depthRecord;
  // Other dives and matches ended while this party was out; shorten those waits before this wipe adds its own party.
  endStrandedWait(progress);
  // A member this dive rescued waits out its rest from the next dive or match, not from the one that brought it home.
  endDownedWait(progress, new Set(dive.rescued?.downed ?? []));
  if (dive.end === 'return' || dive.end === 'clear') {
    progress.money += dive.money;
    progress.materials += dive.materials;
    dive.levelsBefore = Object.fromEntries(dive.members.map(member => [member.id, memberLevel(progress, member.id)]));
    shareExperience(progress, dive);
    // The party came home, so the desk offers the next three candidates.
    refreshScoutCandidates(progress);
  } else if (dive.end === 'wipe') {
    strandParty(
      progress,
      dive.dungeon,
      dive.floorIndex + 1,
      dive.members.map(member => member.id),
    );
  }
  const rescue = leagueRescue(progress);
  if (rescue) dive.leagueRescue = rescue;
  progress.settledDives.push(settledDive(dive));
  // The dive ended, so the dungeon remembers the party, its seats and its retreat rows for the next departure.
  rememberDiveParty(progress, dive.dungeon, dive.members, dive.retreat, dive.partyId);
  // The dive ended, so every teacher's apprentice has had its lesson. The last inheritance's home line gives way to a new one.
  progress.homeInheritanceFact = null;
  trainApprentices(progress);
}

// End a dive the guild calls home now. The floors it has cleared pay as a retreat does; a floor still being fought is
// not cleared, so it adds no depth and no reward. A dive that is no longer out takes no second settle.
export function withdrawGuildDive(progress: GuildProgress, dive: GuildDive): boolean {
  if (!progress.dives.includes(dive) || dive.end) return false;
  dive.end = 'return';
  applyDiveReward(progress, dive, dive.money, dive.materials);
  settleGuildDive(progress, dive);
  return true;
}

// Pay a returning or clearing dive's reward through the dungeon's wear: the money and materials taken off the full
// reward stay on the dive for the result, and a reward the wear left untouched carries no cut.
function applyDiveReward(progress: GuildProgress, dive: GuildDive, money: number, materials: number): void {
  const mul = dungeonWearRewardMul(dungeonWearOf(progress.dungeonWear, dive.dungeon));
  dive.money = Math.floor(money * mul);
  dive.materials = Math.floor(materials * mul);
  const cutMoney = money - dive.money;
  const cutMaterials = materials - dive.materials;
  if (cutMoney > 0 || cutMaterials > 0) dive.wearCut = { money: cutMoney, materials: cutMaterials };
  else delete dive.wearCut;
}

// The boss on a cleared last floor pays its reward into the dive before the settle adds it to the guild. The first
// clear is recorded in the guild and pays its larger reward; a later clear pays the smaller repeat reward.
function addBossReward(
  progress: GuildProgress,
  dive: GuildDive,
  encounter: EncounterId,
): { money: number; materials: number } | null {
  const boss = bossOnEncounter(encounter);
  if (!boss) return null;
  const first = !progress.bosses.includes(boss);
  const reward = first ? BOSSES[boss].first : BOSSES[boss].repeat;
  if (first) {
    progress.bosses.push(boss);
    dive.firstBoss = boss;
  }
  return reward;
}

// One party's result as the batch keeps it: the end, what it carried home and the floor a wipe left its members on.
function settledDive(dive: GuildDive): SettledDive {
  const end = dive.end ?? 'return';
  const settled: SettledDive = {
    dungeon: dive.dungeon,
    end,
    depth: dive.depth,
    exp: dive.exp,
    money: dive.money,
    materials: dive.materials,
    stranded: end === 'wipe' ? dive.floorIndex + 1 : null,
    rescue: dive.leagueRescue ?? null,
  };
  if (dive.wearCut) settled.wearCut = { ...dive.wearCut };
  if (dive.carryOverflow) settled.carryOverflow = { ...dive.carryOverflow };
  return settled;
}

// The experience one member carries home from a dive that cleared `depth` floors of a dungeon at `dungeonLevel`:
// each floor pays its own share by depth, scaled by the dungeon's level. A member `lowLevelGap` levels above the
// dungeon carries `lowLevelMul` of it. Everything here is provisional (仮).
export function guildDiveExperience(depth: number, dungeonLevel: number, memberLevel: number): number {
  const floors = Math.max(0, Math.floor(depth));
  let base = 0;
  for (let floor = 1; floor <= floors; floor++) {
    base += DIVE_EXP_TUNE.floorExp[Math.min(floor, DIVE_EXP_TUNE.floorExp.length) - 1]!;
  }
  const mul = memberLevel - dungeonLevel >= DIVE_EXP_TUNE.lowLevelGap ? DIVE_EXP_TUNE.lowLevelMul : 1;
  return Math.round(base * dungeonLevel * mul);
}

// Every member carries home the same amount for the floors the party cleared, lessened for a member far above the
// dungeon's level. A member at its cap takes no more experience in; the rest of its share is dropped.
function shareExperience(progress: GuildProgress, dive: GuildDive): void {
  const dungeonLevel = DUNGEONS[dive.dungeon].level;
  const shares: Record<string, number> = {};
  let total = 0;
  for (const member of dive.members) {
    const level = memberLevel(progress, member.id);
    const exp = guildDiveExperience(dive.depth, dungeonLevel, level);
    shares[member.id] = exp;
    total += exp;
    const cap = memberLevelCap(progress.conquered.length, member.id, memberDef(progress, member.id));
    const held = progress.memberExp[member.id] ?? 0;
    progress.memberExp[member.id] = clampExperience(held + exp, cap);
  }
  dive.expShares = shares;
  dive.exp = total;
}

// The seats a dive lines up in. A member keeps the seat chosen for this dive, else its guild seat; the rest take the
// lowest free seat in their own row. The dive itself never has two members in one seat.
function diveSeats(progress: GuildProgress, ids: readonly string[], preferred: readonly (Seat | undefined)[]): Seat[] {
  const used = new Set<Seat>();
  const seats: (Seat | undefined)[] = ids.map((id, at) => {
    const wanted = preferred[at];
    const seat = wanted !== undefined && isSeat(wanted) && !used.has(wanted) ? wanted : progress.arenaParty.seats[id];
    if (seat === undefined || !isSeat(seat) || used.has(seat)) return undefined;
    used.add(seat);
    return seat;
  });
  for (let at = 0; at < ids.length; at++) {
    if (seats[at] !== undefined) continue;
    const member = memberDef(progress, ids[at]!)!;
    const preferred = member.row === 'back' ? BACK_SEATS : FRONT_SEATS;
    const seat = preferred.find(item => !used.has(item)) ?? SEATS.find(item => !used.has(item));
    if (seat === undefined) continue;
    used.add(seat);
    seats[at] = seat;
  }
  return seats.map((seat, at) => seat ?? SEATS[at]!);
}

function diveBase(progress: GuildProgress, dive: GuildDive): DiveBase {
  const party: PartySlot[] = dive.members.map(member => ({
    classKind: memberDef(progress, member.id)!.classKind,
    row: seatRow(member.seat),
    seat: member.seat,
  }));
  const ranks = dive.members.map(member => memberRank(progress, member.id));
  return { party, ranks };
}

// A member's full values: its class growth over its own level and pace, the mastery gain and its equipped items' bonus
// on HP, attack, defence and speed. The battle starts the member from these, so the dive's carried HP matches the
// battle's own numbers.
function memberMaxes(progress: GuildProgress, ids: readonly string[]): DiveMax[] {
  return ids.map(id => {
    const def = memberDef(progress, id)!;
    const stats = memberStats(
      def.classKind,
      memberLevel(progress, id),
      memberRank(progress, id),
      BATTLE_RULES,
      memberGrowth(progress, id),
      memberEquipmentBonus(progress, id),
      def.aptitude,
      def.inheritance?.ability,
    );
    return {
      hp: stats.maxHp,
      mp: stats.maxMp,
      spirit: stats.maxSpirit,
    };
  });
}

function diveMaxes(progress: GuildProgress, dive: GuildDive): DiveMax[] {
  return memberMaxes(
    progress,
    dive.members.map(member => member.id),
  );
}

// The full values of a dive's members, in its member order: the watch screen draws each member's HP band against them.
export function guildDiveMaxes(progress: GuildProgress, dive: GuildDive): DiveMax[] {
  return diveMaxes(progress, dive);
}

// The floor a dive is on now, 1-based, held to the dungeon's last floor once the dive is done.
export function guildDiveFloor(dive: GuildDive): number {
  return Math.min(dive.floorIndex + 1, DUNGEONS[dive.dungeon].floors.length);
}

function restMembers(members: readonly GuildDiveMember[], maxes: readonly DiveMax[]): void {
  for (let at = 0; at < members.length; at++) {
    const member = members[at]!;
    const max = maxes[at]!;
    if (!member.alive) continue;
    member.hp = Math.min(max.hp, member.hp + Math.round(max.hp * DIVE_TUNE.restHp));
    member.mp = Math.min(max.mp, member.mp + Math.round(max.mp * DIVE_TUNE.restMp));
    member.spirit = Math.min(max.spirit, member.spirit + Math.round(max.spirit * DIVE_TUNE.restSpirit));
  }
}

function retreatView(progress: GuildProgress, dive: GuildDive, maxes: readonly DiveMax[]): RetreatView {
  let allyHp = 0;
  let allyMaxHp = 0;
  let mageMp = 0;
  let mageMaxMp = 0;
  let allyFell = false;
  const members = dive.members.map((member, at) => {
    const max = maxes[at]!;
    allyHp += member.hp;
    allyMaxHp += max.hp;
    if (!member.alive) allyFell = true;
    if (memberDef(progress, member.id)?.classKind === 'mage') {
      // A fallen mage keeps its leftover MP on the dive, but it counts as none here.
      if (member.alive) mageMp += member.mp;
      mageMaxMp += max.mp;
    }
    return { hp: member.hp, maxHp: max.hp, alive: member.alive };
  });
  return {
    nextFloor: dive.floorIndex + 2,
    allyHp,
    allyMaxHp,
    allyFell,
    mageMp,
    mageMaxMp,
    members,
    carry: diveCarryAmount(dive),
    carryCapacity: DIVE_TUNE.carryCapacity,
    nextOmen: floorOmenAt(dive.dungeon, dive.floorIndex + 1),
  };
}

function partyHpRatio(members: readonly GuildDiveMember[], maxes: readonly DiveMax[]): number {
  let hp = 0;
  let max = 0;
  for (let at = 0; at < members.length; at++) {
    hp += members[at]!.hp;
    max += maxes[at]!.hp;
  }
  return max === 0 ? 0 : hp / max;
}

function neverRetreat(): RetreatRule {
  return { when: { kind: 'never' } };
}

// Keep the members this dive rescued, so the result can name who came home safe and who came home downed.
function addRescued(dive: GuildDive, outcome: RescueOutcome): void {
  if (outcome.rescued.length === 0) return;
  const kept = dive.rescued ?? { rescued: [], safe: [], downed: [] };
  for (const id of outcome.rescued) if (!kept.rescued.includes(id)) kept.rescued.push(id);
  for (const id of outcome.safe) if (!kept.safe.includes(id)) kept.safe.push(id);
  for (const id of outcome.downed) if (!kept.downed.includes(id)) kept.downed.push(id);
  dive.rescued = kept;
}

function cloneRetreat(rule: RetreatRule): RetreatRule {
  switch (rule.when.kind) {
    case 'reachedFloor':
      return { when: { kind: rule.when.kind, floor: rule.when.floor } };
    case 'allyHpBelow':
    case 'anyAllyHpBelow':
    case 'mageMpBelow':
    case 'carryAtLeast':
      return { when: { kind: rule.when.kind, pct: rule.when.pct } };
    case 'nextFloorOmen':
      return { when: { kind: rule.when.kind, omen: rule.when.omen } };
    default:
      return { when: { kind: rule.when.kind } };
  }
}
