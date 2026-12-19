import { expect, test } from 'vitest';
import { BOSSES } from '../../src/data/bosses.ts';
import { DIVE_EXP_TUNE, DIVE_TUNE, WIPE_TUNE } from '../../src/data/dive.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import {
  deployedMembers,
  deployedSlots,
  dungeonOpen,
  openDungeons,
  readyMemberIds,
  reviveMember,
} from '../../src/logic/arena.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  guildDiveExperience,
  runGuildDive,
  settleGuildDive,
  startGuildDiveBattle,
  withdrawGuildDive,
} from '../../src/logic/guildDive.ts';
import { ARENA_SAVE_KEY, loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';
import { stepBattle } from '../../src/logic/battle.ts';
import { allLeaguesConqueredGuild, fiveSlotGuild, hordeConqueredGuild, noviceConqueredGuild } from '../fixtures.ts';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

const NEVER = { when: { kind: 'never' } } as const;
const DIVE_MEMBERS = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'] as const;

test('the forest stays shut until the novice league is conquered', () => {
  const fresh = allLeaguesConqueredGuild();
  fresh.conquered = [];
  fresh.cleared = 0;
  fresh.dungeons = [];
  expect(dungeonOpen(fresh, 'forest')).toBe(false);
  expect(openDungeons(fresh)).toEqual([]);
  expect(createGuildDive(fresh, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] })).toBeNull();

  const novice = noviceConqueredGuild();
  expect(novice.dungeons).toContain('forest');
  expect(dungeonOpen(novice, 'forest')).toBe(true);
  expect(
    createGuildDive(novice, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] }),
  ).not.toBeNull();
});

test('each dungeon opens with the conquest of its own league', () => {
  const horde = hordeConqueredGuild();
  expect(openDungeons(horde)).toEqual(['forest', 'cave']);
  expect(dungeonOpen(horde, 'cave')).toBe(true);
  expect(dungeonOpen(horde, 'catacomb')).toBe(false);

  const crypt = fiveSlotGuild();
  expect(openDungeons(crypt)).toEqual(['forest', 'cave', 'catacomb']);
  expect(dungeonOpen(crypt, 'catacomb')).toBe(true);
});

test('a dive that comes home shares experience among its members and adds money and materials apart', () => {
  const progress = allLeaguesConqueredGuild();
  const beforeById = DIVE_MEMBERS.map(id => progress.memberExp[id] ?? 0);
  const before = beforeById.reduce((sum, exp) => sum + exp, 0);
  const result = runGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: DIVE_MEMBERS,
    retreat: [NEVER, { when: { kind: 'reachedFloor', floor: 1 } }],
  });
  expect(result).not.toBeNull();
  expect(result!.end).toBe('return');
  expect(result!.depth).toBe(1);
  const perMember = guildDiveExperience(1, DUNGEONS.forest.level, 5);
  expect(result!.exp).toBe(perMember * DIVE_MEMBERS.length);
  expect(result!.money).toBe(DIVE_TUNE.moneyPerFloor);
  expect(result!.materials).toBe(DIVE_TUNE.materialsPerFloor);
  // The second retreat row held, so the party turned back after the first floor.
  expect(result!.floors[0]?.retreat?.held).toBe(1);

  expect(progress.money).toBe(DIVE_TUNE.moneyPerFloor);
  expect(progress.materials).toBe(DIVE_TUNE.materialsPerFloor);
  const gained = DIVE_MEMBERS.reduce((sum, id) => sum + (progress.memberExp[id] ?? 0), 0) - before;
  expect(gained).toBe(result!.exp);
  DIVE_MEMBERS.forEach((id, at) => expect(progress.memberExp[id]).toBeGreaterThan(beforeById[at]!));
  expect(progress.dives).toHaveLength(0);
});

test('the guild dive turns back when one living ally is at or below the share, not for a downed ally', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: DIVE_MEMBERS,
    retreat: [{ when: { kind: 'anyAllyHpBelow', pct: 30 } }],
  });
  expect(dive).not.toBeNull();
  const run = startGuildDiveBattle(progress, dive!);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  run.allies[0]!.hp = Math.floor(run.allies[0]!.maxHp * 0.1);
  const record = finishGuildDiveFloor(progress, dive!, run);
  expect(record.end).toBe('return');
  expect(record.retreat?.held).toBe(0);
  expect(dive!.depth).toBe(1);

  const other = allLeaguesConqueredGuild();
  const downed = createGuildDive(other, {
    dungeon: 'forest',
    seed: 0,
    members: DIVE_MEMBERS,
    retreat: [{ when: { kind: 'anyAllyHpBelow', pct: 70 } }],
  });
  expect(downed).not.toBeNull();
  const downedRun = startGuildDiveBattle(other, downed!);
  for (const enemy of downedRun.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  downedRun.done = true;
  downedRun.allies[1]!.hp = 0;
  downedRun.allies[1]!.alive = false;
  const downedRecord = finishGuildDiveFloor(other, downed!, downedRun);
  expect(downedRecord.end).toBe(null);
  expect(downed!.floorIndex).toBe(1);
});

test('every member carries home the same experience, and the party size does not divide it', () => {
  const solo = noviceConqueredGuild();
  const soloBefore = solo.memberExp['swordsman-1'] ?? 0;
  const soloDive = createGuildDive(solo, { dungeon: 'forest', seed: 0, members: ['swordsman-1'], retreat: [NEVER] });
  expect(soloDive).not.toBeNull();
  soloDive!.end = 'return';
  soloDive!.depth = 1;
  soloDive!.money = 0;
  settleGuildDive(solo, soloDive!);
  const soloGain = (solo.memberExp['swordsman-1'] ?? 0) - soloBefore;
  expect(soloGain).toBe(guildDiveExperience(1, DUNGEONS.forest.level, 5));

  const party = noviceConqueredGuild();
  const partyBefore = DIVE_MEMBERS.map(id => party.memberExp[id] ?? 0);
  const partyDive = createGuildDive(party, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] });
  expect(partyDive).not.toBeNull();
  partyDive!.end = 'return';
  partyDive!.depth = 1;
  partyDive!.money = 0;
  settleGuildDive(party, partyDive!);
  DIVE_MEMBERS.forEach((id, at) => expect((party.memberExp[id] ?? 0) - partyBefore[at]!).toBe(soloGain));
});

test('a deeper dive and a higher-level dungeon pay more experience, and a low dungeon pays less', () => {
  const level = DUNGEONS.forest.level;
  expect(guildDiveExperience(2, level, level)).toBeGreaterThan(guildDiveExperience(1, level, level));
  expect(guildDiveExperience(1, level + 5, level)).toBeGreaterThan(guildDiveExperience(1, level, level));

  const full = guildDiveExperience(2, level, level);
  const above = guildDiveExperience(2, level, level + DIVE_EXP_TUNE.lowLevelGap);
  expect(above).toBe(Math.round(full * DIVE_EXP_TUNE.lowLevelMul));
  expect(guildDiveExperience(2, level, level + DIVE_EXP_TUNE.lowLevelGap - 1)).toBe(full);
});

test('a fixed-seed wipe carries nothing home and strands the party on the floor it fell on', () => {
  const progress = allLeaguesConqueredGuild();
  const partyBefore = [...progress.arenaParty.members];
  const before = DIVE_MEMBERS.reduce((sum, id) => sum + (progress.memberExp[id] ?? 0), 0);
  const result = runGuildDive(progress, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] });
  expect(result).not.toBeNull();
  expect(result!.end).toBe('wipe');
  expect(progress.money).toBe(0);
  expect(progress.materials).toBe(0);
  expect(DIVE_MEMBERS.reduce((sum, id) => sum + (progress.memberExp[id] ?? 0), 0)).toBe(before);
  expect(progress.dives).toHaveLength(0);

  const floor = result!.depth + 1;
  for (const id of DIVE_MEMBERS) {
    expect(progress.stranded[id]).toEqual({ dungeon: 'forest', floor, left: WIPE_TUNE.lostAfter });
    expect(readyMemberIds(progress)).not.toContain(id);
    expect(deployedMembers(progress).map(member => member.id)).not.toContain(id);
    // The stranded member keeps its seat until it comes home; the fight leaves it out.
    if (partyBefore.includes(id)) {
      expect(progress.arenaParty.members).toContain(id);
      expect(progress.arenaParty.seats[id]).toBeDefined();
    }
  }
  // The members who did not dive stay ready and can be sent next.
  expect(readyMemberIds(progress).length).toBeGreaterThan(0);
  // A stranded member cannot start another dive.
  expect(
    createGuildDive(progress, { dungeon: 'forest', seed: 1, members: [DIVE_MEMBERS[0]], retreat: [NEVER] }),
  ).toBeNull();
});

test('a rescue party that clears the stranded floor brings its members home downed at a downed draw', () => {
  const progress = allLeaguesConqueredGuild();
  // One mage wipes on the first floor with seed 0.
  const wipe = runGuildDive(progress, { dungeon: 'forest', seed: 0, members: ['mage-1'], retreat: [NEVER] });
  expect(wipe).not.toBeNull();
  expect(wipe!.end).toBe('wipe');
  expect(progress.stranded['mage-1']).toEqual({ dungeon: 'forest', floor: 1, left: WIPE_TUNE.lostAfter });
  // This rescue seed draws a downed member rather than a safe one.
  progress.rescueSeed = 3;

  const rescue = createGuildDive(progress, { dungeon: 'forest', seed: 5, members: ['swordsman-1'], retreat: [NEVER] });
  expect(rescue).not.toBeNull();
  const run = startGuildDiveBattle(progress, rescue!);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  const record = finishGuildDiveFloor(progress, rescue!, run);
  expect(record.outcome).toBe('win');

  expect(progress.stranded['mage-1']).toBeUndefined();
  expect(progress.downed).toContain('mage-1');
  expect(progress.downedRest['mage-1']).toBe(WIPE_TUNE.restAfter);
  expect(readyMemberIds(progress)).not.toContain('mage-1');
  expect(deployedMembers(progress).map(member => member.id)).not.toContain('mage-1');
  // The rescued member waits downed in the seat it held.
  expect(progress.arenaParty.members).toContain('mage-1');
  expect(progress.arenaParty.seats['mage-1']).toBeDefined();
});

// A dive that has ended: its last floor stands, and finishing it again pays nothing and adds no floor.
test('a settled dive is not settled again', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 0, members: ['mage-1'], retreat: [NEVER] });
  expect(dive).not.toBeNull();
  while (!dive!.end) {
    const run = startGuildDiveBattle(progress, dive!);
    while (!run.done) stepBattle(run);
    finishGuildDiveFloor(progress, dive!, run);
  }
  const end = dive!.end;
  const depth = dive!.depth;
  const records = dive!.records.length;
  const materials = progress.materials;
  const money = progress.money;
  const exp = { ...progress.memberExp };

  const again = startGuildDiveBattle(progress, dive!);
  for (const enemy of again.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  again.done = true;
  const record = finishGuildDiveFloor(progress, dive!, again);

  expect(record).toBe(dive!.records[records - 1]);
  expect(dive!.end).toBe(end);
  expect(dive!.depth).toBe(depth);
  expect(dive!.records).toHaveLength(records);
  expect(progress.materials).toBe(materials);
  expect(progress.money).toBe(money);
  expect(progress.memberExp).toEqual(exp);
  expect(progress.dives).toHaveLength(0);
});

test('a dive keeps the seats chosen for its members', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: ['archer-1', 'swordsman-1'],
    seats: [6, 1],
    retreat: [NEVER],
  });
  expect(dive).not.toBeNull();
  expect(dive!.members.map(member => member.seat)).toEqual([6, 1]);
});

// A rule changed while the party is away reaches the guild, not the dive already out: leaving the page and coming back
// replays the same floor from the rules the dive took in.
test('changing a rule while the party is out leaves the dive floor as it was', () => {
  const options = { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] } as const;
  const control = allLeaguesConqueredGuild();
  const away = allLeaguesConqueredGuild();
  const controlDive = createGuildDive(control, options)!;
  const awayDive = createGuildDive(away, options)!;
  // The page starts the floor, then leaves before it ends and drops the battle.
  startGuildDiveBattle(away, awayDive);
  for (const id of DIVE_MEMBERS) away.rules[id] = [{ when: { kind: 'alwaysSelf' }, then: 'guard' }];

  const controlRecord = startGuildDiveBattle(control, controlDive);
  while (!controlRecord.done) stepBattle(controlRecord);
  const awayRecord = startGuildDiveBattle(away, awayDive);
  while (!awayRecord.done) stepBattle(awayRecord);

  expect(finishGuildDiveFloor(away, awayDive, awayRecord)).toEqual(
    finishGuildDiveFloor(control, controlDive, controlRecord),
  );

  // The same change before the dive starts does reach the floor, so the dive's own copy is what keeps it fixed.
  const changed = allLeaguesConqueredGuild();
  for (const id of DIVE_MEMBERS) changed.rules[id] = [{ when: { kind: 'alwaysSelf' }, then: 'guard' }];
  const changedDive = createGuildDive(changed, options)!;
  const changedRun = startGuildDiveBattle(changed, changedDive);
  while (!changedRun.done) stepBattle(changedRun);
  expect(finishGuildDiveFloor(changed, changedDive, changedRun)).not.toEqual(
    finishGuildDiveFloor(control, controlDive, controlRecord),
  );
});

test('a member stranded on a deeper floor waits for a party that reaches it', () => {
  const progress = allLeaguesConqueredGuild();
  progress.rescueSeed = 3;
  progress.stranded['mage-1'] = { dungeon: 'forest', floor: 3, left: WIPE_TUNE.lostAfter };

  // Clearing the first floor leaves the member on the third floor stranded.
  const rescue = createGuildDive(progress, { dungeon: 'forest', seed: 5, members: ['swordsman-1'], retreat: [NEVER] });
  const first = startGuildDiveBattle(progress, rescue!);
  for (const enemy of first.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  first.done = true;
  finishGuildDiveFloor(progress, rescue!, first);
  expect(progress.stranded['mage-1']).toBeDefined();
  expect(progress.downed).not.toContain('mage-1');

  // The second floor is still short of it.
  const second = startGuildDiveBattle(progress, rescue!);
  for (const enemy of second.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  second.done = true;
  finishGuildDiveFloor(progress, rescue!, second);
  expect(progress.stranded['mage-1']).toBeDefined();

  // Clearing the third floor reaches it.
  const third = startGuildDiveBattle(progress, rescue!);
  for (const enemy of third.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  third.done = true;
  finishGuildDiveFloor(progress, rescue!, third);
  expect(progress.stranded['mage-1']).toBeUndefined();
  expect(progress.downed).toContain('mage-1');
});

test('another dive that ends shortens a stranded member wait', () => {
  const progress = allLeaguesConqueredGuild();
  progress.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: WIPE_TUNE.lostAfter };
  const result = runGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: DIVE_MEMBERS,
    retreat: [NEVER, { when: { kind: 'reachedFloor', floor: 1 } }],
  });
  expect(result).not.toBeNull();
  expect(result!.end).toBe('return');
  // The drowning party was not rescued, and the dive that turned back counted once.
  expect(progress.stranded['swordsman-2']).toEqual({
    dungeon: 'forest',
    floor: 2,
    left: WIPE_TUNE.lostAfter - 1,
  });
});

test('withdrawing a dive mid-floor settles only its cleared floors', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] });
  expect(dive).not.toBeNull();
  const beforeExp = Object.fromEntries(DIVE_MEMBERS.map(id => [id, progress.memberExp[id] ?? 0]));

  // No floor cleared yet: bringing it home pays nothing and leaves everyone ready.
  expect(withdrawGuildDive(progress, dive!)).toBe(true);
  expect(progress.dives).toHaveLength(0);
  expect(progress.money).toBe(0);
  expect(progress.materials).toBe(0);
  for (const id of DIVE_MEMBERS) expect(progress.memberExp[id]).toBe(beforeExp[id]);

  const second = createGuildDive(progress, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] });
  expect(second).not.toBeNull();
  const run = startGuildDiveBattle(progress, second!);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  finishGuildDiveFloor(progress, second!, run);
  expect(second!.depth).toBe(1);
  // The next floor has not been fought: withdrawing brings home the first floor's reward.
  expect(withdrawGuildDive(progress, second!)).toBe(true);
  expect(progress.dives).toHaveLength(0);
  expect(progress.money).toBe(DIVE_TUNE.moneyPerFloor);
  expect(progress.materials).toBe(DIVE_TUNE.materialsPerFloor);
  for (const id of DIVE_MEMBERS) {
    expect(progress.memberExp[id]).toBeGreaterThan(beforeExp[id]!);
    expect(readyMemberIds(progress)).toContain(id);
  }
  // A dive already home is not settled twice.
  expect(withdrawGuildDive(progress, second!)).toBe(false);
});

test('paying the materials revives a downed member', () => {
  const progress = allLeaguesConqueredGuild();
  progress.downed = ['cleric-1'];
  progress.materials = WIPE_TUNE.reviveMaterials - 1;
  expect(reviveMember(progress, 'cleric-1')).toBe(false);
  expect(progress.materials).toBe(WIPE_TUNE.reviveMaterials - 1);
  expect(progress.downed).toContain('cleric-1');
  expect(readyMemberIds(progress)).not.toContain('cleric-1');

  progress.materials = WIPE_TUNE.reviveMaterials;
  expect(reviveMember(progress, 'cleric-1')).toBe(true);
  expect(progress.materials).toBe(0);
  expect(progress.downed).toEqual([]);
  expect(readyMemberIds(progress)).toContain('cleric-1');
});

test('a wipe with no other member ready leaves the rescue to the league', () => {
  const progress = allLeaguesConqueredGuild();
  progress.roster = [...DIVE_MEMBERS];
  progress.arenaParty.members = [...DIVE_MEMBERS];
  const result = runGuildDive(progress, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] });
  expect(result).not.toBeNull();
  expect(result!.end).toBe('wipe');
  // The league brings the whole party home revived, so everyone can go out again.
  expect(progress.stranded).toEqual({});
  expect(progress.downed).toEqual([]);
  expect(readyMemberIds(progress)).toEqual(expect.arrayContaining([...DIVE_MEMBERS]));
});

test('a member out on a dive is left out of the arena party', () => {
  const progress = allLeaguesConqueredGuild();
  const member = deployedMembers(progress)[0]!;
  const before = deployedSlots(progress).length;
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 0, members: [member.id], retreat: [NEVER] });
  expect(dive).not.toBeNull();
  expect(progress.arenaParty.members).toContain(member.id);
  expect(deployedMembers(progress).map(item => item.id)).not.toContain(member.id);
  expect(deployedSlots(progress)).toHaveLength(before - 1);
  // The same member cannot be sent on a second dive while the first is out.
  expect(createGuildDive(progress, { dungeon: 'forest', seed: 1, members: [member.id], retreat: [NEVER] })).toBeNull();
});

test('a saved guild with nobody out keeps the empty party', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  progress.arenaParty.members = [];
  progress.arenaParty.seats = {};
  progress.stranded = {
    'swordsman-1': { dungeon: 'forest', floor: 2, left: WIPE_TUNE.lostAfter },
  };
  writeGuildProgress(progress);

  const loaded = loadGuildProgress();
  expect(loaded.arenaParty.members).toEqual([]);
  expect(deployedMembers(loaded)).toEqual([]);
});

test('the open dungeons, the dives, the experience and the materials are saved and read back', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  const member = deployedMembers(progress)[0]!;
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 7, members: [member.id], retreat: [NEVER] });
  expect(dive).not.toBeNull();
  progress.memberExp[member.id] = 12;
  progress.materials = 4;
  progress.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
  progress.downed = ['cleric-1'];
  progress.downedRest['cleric-1'] = 2;
  progress.rescueSeed = 12;
  writeGuildProgress(progress);

  const loaded = loadGuildProgress();
  expect(loaded.dungeons).toContain('forest');
  expect(loaded.materials).toBe(4);
  expect(loaded.memberExp[member.id]).toBe(12);
  expect(loaded.dives).toHaveLength(1);
  expect(loaded.dives[0]?.dungeon).toBe('forest');
  expect(loaded.dives[0]?.members.map(item => item.id)).toEqual([member.id]);
  expect(loaded.dives[0]?.rules[member.id]).toEqual(dive!.rules[member.id]);
  expect(deployedMembers(loaded).map(item => item.id)).not.toContain(member.id);
  expect(loaded.stranded['swordsman-2']).toEqual({ dungeon: 'forest', floor: 2, left: 3 });
  expect(loaded.downed).toEqual(['cleric-1']);
  expect(loaded.downedRest['cleric-1']).toBe(2);
  expect(loaded.rescueSeed).toBe(12);
  expect(store.has(ARENA_SAVE_KEY)).toBe(true);
});

// Clear every floor of the forest without fighting, for the boss reward tests.
function clearForest(progress: ReturnType<typeof allLeaguesConqueredGuild>) {
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 0, members: DIVE_MEMBERS, retreat: [NEVER] });
  expect(dive).not.toBeNull();
  while (!dive!.end) {
    const run = startGuildDiveBattle(progress, dive!);
    for (const enemy of run.enemies) {
      enemy.hp = 0;
      enemy.alive = false;
    }
    run.done = true;
    finishGuildDiveFloor(progress, dive!, run);
  }
  return dive;
}

test('the first forest clear records the forest lord and pays the first reward, and later clears pay less', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  const depths = DUNGEONS.forest.floors.length;
  const perFloorWeight = DIVE_TUNE.moneyPerFloor + DIVE_TUNE.materialsPerFloor * DIVE_TUNE.carryMaterialWeight;
  const carriedFloors = Math.floor(DIVE_TUNE.carryCapacity / perFloorWeight);
  const baseMoney = carriedFloors * DIVE_TUNE.moneyPerFloor;
  const baseMaterials = carriedFloors * DIVE_TUNE.materialsPerFloor;
  const reward = BOSSES.forestLord;

  const firstDive = clearForest(progress);
  expect(firstDive?.firstBoss).toBe('forestLord');
  expect(progress.bosses).toEqual(['forestLord']);
  expect(progress.money).toBe(baseMoney + reward.first.money);
  expect(progress.materials).toBe(baseMaterials + reward.first.materials);
  expect(progress.settledDives[0]?.money).toBe(baseMoney + reward.first.money);
  expect(progress.settledDives[0]?.materials).toBe(baseMaterials + reward.first.materials);
  expect(progress.dungeonWear.forest).toBe(depths);
  writeGuildProgress(progress);
  expect(loadGuildProgress().bosses).toEqual(['forestLord']);

  const afterFirstMoney = progress.money;
  const afterFirstMaterials = progress.materials;
  // Leave the wear aside here: this test reads the boss's repeat reward.
  progress.dungeonWear.forest = 0;
  const laterDive = clearForest(progress);
  expect(laterDive?.firstBoss).toBeUndefined();
  expect(progress.bosses).toEqual(['forestLord']);
  expect(progress.money).toBe(afterFirstMoney + baseMoney + reward.repeat.money);
  expect(progress.materials).toBe(afterFirstMaterials + baseMaterials + reward.repeat.materials);
  expect(progress.settledDives[0]?.money).toBe(baseMoney + reward.repeat.money);
});
