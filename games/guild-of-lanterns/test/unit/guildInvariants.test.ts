// Random guilds played through every action the screens offer. After each action the guild has to hold together: no
// member in two places, nothing lost from the warehouse, whole numbers for money, a way to move on, and a save that
// reads back the same guild.
import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { EQUIPMENT_ITEMS, EQUIPMENT_SLOTS } from '../../src/data/equipment.ts';
import { COMMON_ACTIONS, RETREAT_KINDS } from '../../src/data/gambits.ts';
import { INHERITANCE_TUNE, SCOUT_TUNE } from '../../src/data/guild.ts';
import { leagueOfMatch } from '../../src/data/leagues.ts';
import { SEATS, seatRow } from '../../src/data/roster.ts';
import {
  appointTeacher,
  buildFacility,
  buyItem,
  canHireScout,
  createGuildProgress,
  deployedMembers,
  detachDivePartyMember,
  dismissMember,
  diveDeparture,
  divePartyFor,
  divingMemberIds,
  equipItem,
  finishArenaMatch,
  freeScout,
  guildParts,
  hireScout,
  inheritanceBlock,
  leagueOpen,
  leagueRescue,
  memberActions,
  memberConditions,
  memberRank,
  normalizeFormation,
  normalizeMemberRules,
  openDungeons,
  partyGroupCap,
  partySeats,
  readyMemberIds,
  removeTeacher,
  requestRescue,
  rescueRequests,
  retireMember,
  reviveMember,
  sellItem,
  setArenaParty,
  setDiveParty,
  setMemberSeat,
  startArenaBattle,
  startInheritance,
  strandParty,
  unequipItem,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { stepBattle, type BattleRun } from '../../src/logic/battle.ts';
import { removeMember } from '../../src/logic/guild/roster.ts';
import { experienceForLevel, memberLevelCap } from '../../src/logic/growth.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  launchGuildDives,
  startGuildDiveBattle,
  withdrawGuildDive,
} from '../../src/logic/guildDive.ts';
import { guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import { makeCondition, makeRetreatCondition } from '../../src/logic/save/page.ts';

const GUILDS = 24;
const ACTIONS = 90;
const FACILITIES = ['barracks', 'warRoom', 'training'] as const;

// A small seeded generator, so a failing guild can be played again.
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

class Player {
  progress: GuildProgress;
  readonly owned: string[] = [];
  readonly dismissed: string[] = [];
  freeHires = 0;
  fallShare = 0.15; // share of battles the party loses at once
  private readonly random: () => number;

  constructor(seed: number) {
    this.random = seeded(seed);
    this.progress = createGuildProgress({ seed: this.seed() });
  }

  chance(share: number): boolean {
    return this.random() < share;
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)]!;
  }

  seed(): number {
    return Math.floor(this.random() * 0x100000000);
  }

  // Most battles are decided at once, so a guild reaches the later leagues; the rest are fought step by step.
  fight(run: BattleRun): void {
    const roll = this.random();
    const fallen = roll < 0.5 ? run.enemies : roll < 0.5 + this.fallShare ? run.allies : null;
    if (fallen) {
      for (const actor of fallen) {
        actor.hp = 0;
        actor.alive = false;
      }
      run.done = true;
      return;
    }
    while (!run.done) {
      stepBattle(run);
      checkBattle(run);
    }
  }

  // A gift now and then, so some guilds reach the training hall and the dear items.
  gift(): void {
    const { progress } = this;
    progress.money += 60;
    progress.materials += 20;
    for (const id of progress.roster) {
      if (!this.chance(0.4)) continue;
      const cap = memberLevelCap(progress.conquered.length, id, progress.members[id]);
      progress.memberExp[id] = experienceForLevel(cap);
    }
  }
}

function match(player: Player): void {
  const { progress } = player;
  const open = Math.min(progress.cleared, ARENA_MATCHES.length - 1);
  const index = player.chance(0.7) ? open : Math.floor(player.seed() % (open + 1));
  if (!leagueOpen(progress.cleared, leagueOfMatch(index)!, progress.bosses)) return;
  if (deployedMembers(progress).length === 0) return;
  const run = startArenaBattle(progress, index, player.seed());
  player.fight(run);
  finishArenaMatch(progress, index, run);
}

function sendParty(player: Player): void {
  const { progress } = player;
  const open = openDungeons(progress);
  if (open.length === 0) return;
  const dungeon = player.pick(open);
  const out = (id: string): boolean => progress.dives.some(dive => dive.partyId === id);
  const idle = progress.diveParties.find(party => !out(party.id));
  if (idle && player.chance(0.5)) {
    launchGuildDives(progress, { partyIds: [idle.id], seeds: [player.seed()] });
    return;
  }
  const party = divePartyFor(progress, dungeon);
  if (party ? out(party.id) : progress.diveParties.length >= partyGroupCap(progress)) return;
  if (!party && player.chance(0.5)) {
    const choice = diveDeparture(progress, dungeon);
    for (const id of choice.picks) detachDivePartyMember(progress, id);
    setDiveParty(progress, { ...choice, destination: dungeon, members: choice.picks });
    return;
  }
  const when = makeRetreatCondition(player.pick(RETREAT_KINDS), { kind: 'never' }, DUNGEONS[dungeon].floors.length - 1);
  createGuildDive(progress, {
    dungeon,
    seed: player.seed(),
    members: readyMemberIds(progress).filter(() => player.chance(0.5)),
    retreat: [{ when }],
    ...(party ? { partyId: party.id } : {}),
  });
}

function diveFloor(player: Player): void {
  const { progress } = player;
  if (progress.dives.length === 0) return;
  const dive = player.pick(progress.dives);
  if (player.chance(0.07)) {
    withdrawGuildDive(progress, dive);
    return;
  }
  const run = startGuildDiveBattle(progress, dive);
  player.fight(run);
  finishGuildDiveFloor(progress, dive, run);
}

// Take the free scout when there is one. It brings a member and nothing else.
function hire(player: Player): void {
  const { progress } = player;
  const free = freeScout(progress);
  if (!free) {
    hireScout(progress, player.pick(progress.scouts).id);
    return;
  }
  const before = { money: progress.money, warehouse: [...progress.warehouse], equipment: { ...progress.equipment } };
  if (!hireScout(progress, free.id)) return;
  player.freeHires += 1;
  expect(progress).toMatchObject(before);
  expect(progress.roster.filter(id => !progress.retired.includes(id)).length).toBeLessThanOrEqual(SCOUT_TUNE.freeBelow);
}

// Leave some of the members in the forest on purpose.
function abandon(player: Player): void {
  const { progress } = player;
  strandParty(
    progress,
    'forest',
    1,
    readyMemberIds(progress).filter(() => player.chance(0.6)),
  );
  leagueRescue(progress);
}

// Conquer the first league, then lose all but one to three members for good.
function loseMost(player: Player): void {
  const { progress } = player;
  while (progress.cleared < 3) match(player);
  for (const id of progress.roster.slice(1 + (player.seed() % SCOUT_TUNE.freeBelow))) removeMember(progress, id);
  normalizeFormation(progress);
}

// Every free scout stands in for a member the guild lost in a dungeon. A dismissal, a retirement or a rescue never
// earns one.
function checkFreeHires(player: Player): void {
  const lost = player.progress.departed.filter(id => !player.dismissed.includes(id));
  expect(player.freeHires).toBeLessThanOrEqual(lost.length);
}

function people(player: Player): void {
  const { progress } = player;
  const id = player.pick(progress.roster);
  const roll = player.pick(['hire', 'hire', 'dismiss', 'retire', 'revive', 'rescue', 'teacher', 'leave', 'inherit']);
  if (roll === 'hire' && progress.scouts.length > 0) hire(player);
  if (roll === 'dismiss' && dismissMember(progress, id)) player.dismissed.push(id);
  if (roll === 'retire') retireMember(progress, id);
  if (roll === 'revive') reviveMember(progress, id);
  if (roll === 'teacher') appointTeacher(progress, id);
  if (roll === 'leave') removeTeacher(progress, id);
  if (roll === 'rescue') {
    const request = rescueRequests(progress)[0];
    if (request) requestRescue(progress, request.dungeon, request.floor);
  }
  if (roll === 'inherit' && progress.teachers.length > 0) {
    const teacher = player.pick(progress.teachers);
    const apprentice = progress.apprentices[teacher] ?? id;
    const kind = player.pick(INHERITANCE_TUNE.kinds);
    if (!inheritanceBlock(progress, teacher, apprentice, kind)) startInheritance(progress, teacher, apprentice, kind);
  }
}

function shop(player: Player): void {
  const { progress, owned } = player;
  const id = player.pick(progress.roster);
  const roll = player.pick(['buy', 'buy', 'equip', 'equip', 'unequip', 'sell', 'build']);
  if (roll === 'build') buildFacility(progress, player.pick(FACILITIES));
  if (roll === 'buy') {
    const item = player.pick(EQUIPMENT_ITEMS).id;
    if (buyItem(progress, item)) owned.push(item);
  }
  if (roll === 'unequip') unequipItem(progress, id, player.pick(EQUIPMENT_SLOTS));
  if (progress.warehouse.length === 0) return;
  const held = player.pick(progress.warehouse);
  if (roll === 'equip') equipItem(progress, id, held);
  if (roll === 'sell' && sellItem(progress, held)) owned.splice(owned.indexOf(held), 1);
}

function plans(player: Player): void {
  const { progress } = player;
  const id = player.pick(progress.roster);
  if (player.chance(0.3)) {
    const members = readyMemberIds(progress).slice(0, partySeats(progress.cleared));
    if (members.length > 0) setArenaParty(progress, { members });
    return;
  }
  if (player.chance(0.2)) {
    setMemberSeat(progress, id, player.pick(SEATS));
    return;
  }
  const member = progress.members[id]!;
  const parts = guildParts(progress);
  const rank = memberRank(progress, id);
  const rules = Array.from({ length: 5 }, () => ({
    when: makeCondition(player.pick(memberConditions(parts, member, rank)), { kind: 'nearestEnemy' }),
    then: player.pick(memberActions(parts, member, rank)),
  }));
  progress.rules[id] = normalizeMemberRules(rules, parts, member, rank);
  progress.fallbacks[id] = player.pick(COMMON_ACTIONS);
}

const TURNS = [match, match, match, sendParty, sendParty, diveFloor, diveFloor, diveFloor, diveFloor];
const CHORES = [people, people, shop, plans];

function checkBattle(run: BattleRun): void {
  for (const actor of [...run.allies, ...run.enemies]) {
    const pools = [actor.hp, actor.mp, actor.spirit];
    const most = [actor.maxHp, actor.maxMp, actor.maxSpirit];
    if (!pools.every((value, at) => value >= 0 && value <= most[at]!)) throw new Error(`${actor.id} pools ${pools}`);
    if (!Number.isFinite(actor.gauge)) throw new Error(`${actor.id} gauge ${actor.gauge}`);
    if (actor.side === 'ally' && !SEATS.includes(actor.seat!)) throw new Error(`${actor.id} seat ${actor.seat}`);
  }
  const seats = run.allies.filter(ally => ally.alive).map(ally => ally.seat);
  if (new Set(seats).size !== seats.length) throw new Error(`living allies share a seat: ${seats}`);
}

function checkGuild(progress: GuildProgress, owned: readonly string[]): void {
  const { roster } = progress;
  expect(new Set(roster).size).toBe(roster.length);
  expect(roster.filter(id => !progress.members[id] || !progress.rules[id] || progress.departed.includes(id))).toEqual(
    [],
  );

  const diving = divingMemberIds(progress);
  const apprentices = Object.values(progress.apprentices);
  const away = [...diving, ...Object.keys(progress.stranded), ...progress.downed, ...progress.teachers, ...apprentices];
  expect(new Set(away).size).toBe(away.length);
  const named = [
    ...away,
    ...progress.retired,
    ...progress.arenaParty.members,
    ...progress.diveParties.flatMap(party => party.members),
    ...Object.keys(progress.equipment),
    ...Object.keys(progress.memberExp),
    ...Object.keys(progress.fallbacks),
  ];
  expect(named.filter(id => !roster.includes(id))).toEqual([]);
  expect(Object.keys(progress.downedRest).sort()).toEqual([...progress.downed].sort());
  expect(Object.keys(progress.apprentices).filter(id => !progress.teachers.includes(id))).toEqual([]);
  expect(Object.keys(progress.inheritances).filter(id => !progress.apprentices[id])).toEqual([]);

  expect(Number.isInteger(progress.money)).toBe(true);
  expect(Number.isInteger(progress.materials) && progress.materials >= 0).toBe(true);
  const held = [...progress.warehouse, ...Object.values(progress.equipment).flatMap(items => Object.values(items))];
  expect(held.sort()).toEqual([...owned].sort());

  const most = partySeats(progress.cleared);
  for (const party of [progress.arenaParty, ...progress.diveParties]) {
    const seats = party.members.map(id => party.seats[id]);
    expect(party.members.length).toBeLessThanOrEqual(most);
    expect(new Set(seats).size).toBe(seats.length);
    expect(seats.every(seat => SEATS.includes(seat!))).toBe(true);
  }
  const front = progress.arenaParty.members.filter(id => seatRow(progress.arenaParty.seats[id]!) === 'front');
  if (progress.arenaParty.members.length > 0) expect(front.length).toBeGreaterThan(0);
  for (const dive of progress.dives) expect(dive.members.length).toBeLessThanOrEqual(most);
  expect(canMoveOn(progress)).toBe(true);
}

// Whether the guild has a member to send, or something it can still do to get one.
function canMoveOn(progress: GuildProgress): boolean {
  if (progress.dives.length > 0 || readyMemberIds(progress).length > 0) return true;
  if (progress.teachers.some(id => !progress.retired.includes(id)) || Object.keys(progress.apprentices).length > 0) {
    return true;
  }
  if (progress.downed.length > 0 && progress.materials >= WIPE_TUNE.reviveMaterials) return true;
  if (rescueRequests(progress).some(request => request.cost <= progress.money)) return true;
  return progress.scouts.some(scout => canHireScout(progress, scout));
}

// The saved shape without the two fields the reader tidies: a slot whose member left is drawn again, and a hired
// candidate is no longer on the desk.
function comparableShape(progress: GuildProgress): Record<string, unknown> {
  const shape = JSON.parse(JSON.stringify(guildSaveShape(progress))) as Record<string, unknown>;
  delete shape.members;
  delete shape.seenScouts;
  delete shape.trainingOpen;
  return shape;
}

function reload(progress: GuildProgress): GuildProgress {
  const saved = JSON.parse(JSON.stringify(guildSaveShape(progress))) as RawGuildSave;
  return readGuildSave(saved, saved);
}

// Play one guild, checking it after every action. `before` runs ahead of each action.
function play(guild: number, player: Player, turnShare: number, before: (at: number) => void): void {
  for (let at = 0; at < ACTIONS; at++) {
    before(at);
    const action = player.pick(player.chance(turnShare) ? TURNS : CHORES);
    try {
      action(player);
      checkGuild(player.progress, player.owned);
      checkFreeHires(player);
      const loaded = reload(player.progress);
      expect(comparableShape(loaded)).toEqual(comparableShape(player.progress));
      if (player.chance(0.1)) player.progress = loaded;
    } catch (error) {
      if (error instanceof Error) error.message = `guild ${guild}, action ${at} (${action.name}): ${error.message}`;
      throw error;
    }
  }
}

test('a guild played at random holds together after every action and reads back from its save', () => {
  for (let guild = 0; guild < GUILDS; guild++) {
    const player = new Player(guild * 7919 + 13);
    const helped = guild % 2 === 0;
    play(guild, player, 0.6, at => {
      if (helped && at % 10 === 0) player.gift();
    });
  }
}, 60_000);

test('a guild that throws its money and members away gets no more free scouts than the members it lost', () => {
  let freeHires = 0;
  for (let guild = 0; guild < GUILDS; guild++) {
    const player = new Player(guild * 104729 + 7);
    player.fallShare = 0.4;
    play(guild, player, 0.5, at => {
      if (at === 0) loseMost(player);
      if (at === 45 && guild % 3 === 0) player.gift();
      if (player.chance(0.5)) player.progress.money = Math.min(player.progress.money, player.seed() % 20);
      if (player.chance(0.2)) abandon(player);
    });
    freeHires += player.freeHires;
  }
  expect(freeHires).toBeGreaterThan(0);
}, 60_000);
