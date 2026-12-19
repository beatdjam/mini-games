import { expect, test } from 'vitest';
import { DIVE_TUNE } from '../../src/data/dive.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { GUILD_TUNE, RESCUE_TUNE, SCOUT_TUNE, START_TUNE } from '../../src/data/guild.ts';
import { MEMBER_GROWTH_POOL } from '../../src/data/memberPool.ts';
import { ROSTER_ORDER } from '../../src/data/roster.ts';
import {
  deployedMembers,
  dismissMember,
  hireScout,
  memberAtPersonalCap,
  memberDef,
  memberLevel,
  readyMemberIds,
  requestRescue,
  rescueCost,
  rescueRequests,
  retireMember,
  rosterCap,
  scoutCandidates,
  scoutLevelRange,
  scoutPrice,
} from '../../src/logic/arena.ts';
import { createGuildDive, runGuildDive } from '../../src/logic/guildDive.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { allLeaguesConqueredGuild, freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';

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

test('a seed builds the same three candidates, inside the level, growth and price ranges', () => {
  const first = scoutCandidates(7, 0);
  expect(first).toHaveLength(SCOUT_TUNE.candidates);
  expect(scoutCandidates(7, 0)).toEqual(first);
  expect(scoutCandidates(8, 0)).not.toEqual(first);

  for (let conquered = 0; conquered < GROWTH_TUNE.guildLevelCap.length; conquered++) {
    const range = scoutLevelRange(conquered);
    for (const candidate of scoutCandidates(11, conquered)) {
      expect(candidate.level).toBeGreaterThanOrEqual(range.low);
      expect(candidate.level).toBeLessThanOrEqual(range.high);
      expect(candidate.growthCap).toBeGreaterThan(candidate.level);
      expect(candidate.growthCap).toBeLessThanOrEqual(MEMBER_GROWTH_POOL.capMax);
      expect(candidate.price).toBe(scoutPrice(candidate.level, candidate.growthCap, candidate.aptitude));
      expect(candidate.price).toBeGreaterThanOrEqual(
        scoutPrice(range.low, range.low + 1) - SCOUT_TUNE.price.perAptitude * 20,
      );
      expect(candidate.price).toBeLessThanOrEqual(
        scoutPrice(range.high, MEMBER_GROWTH_POOL.capMax) + SCOUT_TUNE.price.perAptitude * 20,
      );
      if (candidate.classKind === 'mage') {
        expect(candidate.elements).toHaveLength(SCOUT_TUNE.mageElements);
        expect(new Set(candidate.elements).size).toBe(SCOUT_TUNE.mageElements);
        for (const element of candidate.elements ?? []) expect(SCOUT_TUNE.elements).toContain(element);
      } else {
        expect(candidate.elements).toBeUndefined();
      }
    }
  }
});

test('hiring a scout pays its price and brings a member with its own pace, cap and class rules', () => {
  const progress = freshGuild();
  progress.money = 1000;
  const candidate = progress.scouts[0]!;

  expect(hireScout(progress, candidate.id)).toBe(true);
  expect(progress.money).toBe(1000 - candidate.price);
  expect(progress.roster).toContain(candidate.id);
  expect(progress.roster[progress.roster.length - 1]).toBe(candidate.id);
  expect(progress.scouts.map(item => item.id)).not.toContain(candidate.id);

  const member = memberDef(progress, candidate.id)!;
  expect(member.classKind).toBe(candidate.classKind);
  expect(member.name).toBe(candidate.name);
  expect(member.growthKind).toBe(candidate.growthKind);
  expect(member.growthCap).toBe(candidate.growthCap);
  expect(member.face).toMatch(/^scout-/);
  expect(memberLevel(progress, candidate.id)).toBe(candidate.level);
  expect(progress.memberExp[candidate.id]).toBe(experienceForLevel(candidate.level));
  expect(progress.rules[candidate.id]?.[0]).toEqual({ when: { kind: 'nearestEnemy' }, then: 'attack' });
  expect(progress.arenaParty.members).not.toContain(candidate.id);
  expect(progress.arenaParty.seats[candidate.id]).toBeUndefined();
});

test('a hire without the price is refused and keeps the candidate', () => {
  const progress = freshGuild();
  const candidate = progress.scouts[0]!;
  progress.money = candidate.price - 1;
  expect(hireScout(progress, candidate.id)).toBe(false);
  expect(progress.money).toBe(candidate.price - 1);
  expect(progress.roster).not.toContain(candidate.id);
  expect(progress.scouts).toContain(candidate);
});

test('the roster refuses a scout at its cap', () => {
  const progress = freshGuild();
  progress.money = 1000;
  progress.roster = [...ROSTER_ORDER];
  expect(rosterCap(progress)).toBe(GUILD_TUNE.rosterCap);
  expect(progress.roster.length).toBe(GUILD_TUNE.rosterCap);
  expect(hireScout(progress, progress.scouts[0]!.id)).toBe(false);
});

test('a dismissal keeps the last member, the member out on a dive and the stranded, and leaves someone deployed', () => {
  const last = freshGuild();
  last.roster = ['swordsman-1'];
  last.arenaParty.members = ['swordsman-1'];
  last.arenaParty.seats = { 'swordsman-1': 1 };
  expect(dismissMember(last, 'swordsman-1')).toBe(false);

  const onlyDeployed = freshGuild();
  onlyDeployed.roster = ['swordsman-1', 'archer-1'];
  onlyDeployed.arenaParty.members = ['swordsman-1'];
  onlyDeployed.arenaParty.seats = { 'swordsman-1': 1 };
  expect(dismissMember(onlyDeployed, 'swordsman-1')).toBe(false);

  const diving = noviceConqueredGuild();
  expect(
    createGuildDive(diving, { dungeon: 'forest', seed: 0, members: ['cleric-1'], retreat: [NEVER] }),
  ).not.toBeNull();
  expect(dismissMember(diving, 'cleric-1')).toBe(false);

  const stranded = noviceConqueredGuild();
  stranded.stranded['cleric-1'] = { dungeon: 'forest', floor: 2, left: 3 };
  expect(dismissMember(stranded, 'cleric-1')).toBe(false);
});

test('a dismissed member leaves the roster, its rules and its seat, and the save does not bring it back', () => {
  store.clear();
  const progress = noviceConqueredGuild();
  expect(progress.roster).toContain('cleric-1');

  expect(dismissMember(progress, 'cleric-1')).toBe(true);
  expect(progress.roster).not.toContain('cleric-1');
  expect(progress.rules['cleric-1']).toBeUndefined();
  expect(progress.memberExp['cleric-1']).toBeUndefined();
  expect(progress.arenaParty.seats['cleric-1']).toBeUndefined();
  expect(progress.departed).toContain('cleric-1');

  writeGuildProgress(progress);
  const loaded = loadGuildProgress();
  // The novice league would bring the cleric to a new save; the departed list keeps it out.
  expect(loaded.roster).not.toContain('cleric-1');
  expect(loaded.departed).toContain('cleric-1');
});

test('only a member at its own growth cap retires, and it keeps its place in the roster but leaves the party', () => {
  const fresh = freshGuild();
  expect(memberAtPersonalCap(fresh, 'swordsman-1')).toBe(false);
  expect(retireMember(fresh, 'swordsman-1')).toBe(false);

  store.clear();
  const progress = allLeaguesConqueredGuild();
  progress.arenaParty.members = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'];
  progress.memberExp['swordsman-1'] = experienceForLevel(GROWTH_TUNE.maxLevel);
  expect(memberAtPersonalCap(progress, 'swordsman-1')).toBe(true);

  expect(retireMember(progress, 'swordsman-1')).toBe(true);
  expect(progress.retired).toContain('swordsman-1');
  expect(progress.roster).toContain('swordsman-1');
  expect(progress.arenaParty.members).not.toContain('swordsman-1');
  expect(readyMemberIds(progress)).not.toContain('swordsman-1');
  expect(deployedMembers(progress).map(member => member.id)).not.toContain('swordsman-1');

  writeGuildProgress(progress);
  const loaded = loadGuildProgress();
  expect(loaded.retired).toContain('swordsman-1');
  expect(loaded.arenaParty.members).not.toContain('swordsman-1');
});

test('a returning dive turns the desk candidates over, and the save keeps the set and its seed', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  const before = progress.scouts.map(candidate => candidate.id);
  const result = runGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'],
    retreat: [NEVER, { when: { kind: 'reachedFloor', floor: 1 } }],
  });
  expect(result).not.toBeNull();
  expect(result!.end).toBe('return');
  expect(progress.scouts.map(candidate => candidate.id)).not.toEqual(before);
  expect(progress.money).toBe(result!.money);
  expect(progress.materials).toBe(result!.materials);
  expect(result!.money).toBe(DIVE_TUNE.moneyPerFloor);
  expect(result!.materials).toBe(DIVE_TUNE.materialsPerFloor);

  const seed = progress.scoutSeed;
  writeGuildProgress(progress);
  const loaded = loadGuildProgress();
  expect(loaded.money).toBe(progress.money);
  expect(loaded.materials).toBe(progress.materials);
  expect(loaded.scoutSeed).toBe(seed);
  expect(loaded.scouts).toEqual(progress.scouts);
});

test('a rescue request pays money to bring one stranded floor home downed', () => {
  const progress = noviceConqueredGuild();
  progress.stranded = {
    'swordsman-1': { dungeon: 'forest', floor: 3, left: 5 },
    'archer-1': { dungeon: 'forest', floor: 2, left: 5 },
    'mage-1': { dungeon: 'forest', floor: 3, left: 5 },
  };
  const requests = rescueRequests(progress);
  expect(requests).toHaveLength(2);
  const deep = requests.find(request => request.floor === 3)!;
  expect(deep.members.sort()).toEqual(['mage-1', 'swordsman-1']);
  expect(deep.cost).toBe(rescueCost('forest', 3, 2));
  expect(deep.cost).toBe(
    RESCUE_TUNE.base +
      RESCUE_TUNE.perDungeonLevel * DUNGEONS.forest.level +
      RESCUE_TUNE.perFloor * 3 +
      RESCUE_TUNE.perMember * 2,
  );
  expect(deep.cost).toBeGreaterThan(rescueCost('forest', 2, 1));

  expect(requestRescue(progress, 'forest', 3).rescued).toEqual([]);
  progress.money = deep.cost;
  progress.rescueSeed = 3;
  const outcome = requestRescue(progress, 'forest', 3);
  expect(outcome.rescued.sort()).toEqual(['mage-1', 'swordsman-1']);
  expect(outcome.downed.sort()).toEqual(['mage-1', 'swordsman-1']);
  expect(progress.money).toBe(0);
  expect(progress.stranded['swordsman-1']).toBeUndefined();
  expect(progress.stranded['mage-1']).toBeUndefined();
  expect(progress.downed).toEqual(expect.arrayContaining(['mage-1', 'swordsman-1']));
  expect(progress.stranded['archer-1']).toBeDefined();
  expect(readyMemberIds(progress)).not.toContain('swordsman-1');
});

test('a rescue request costs more for a deeper dungeon and a deeper floor', () => {
  const forestFirst = rescueCost('forest', 1, 1);
  expect(forestFirst).toBe(
    RESCUE_TUNE.base +
      RESCUE_TUNE.perDungeonLevel * DUNGEONS.forest.level +
      RESCUE_TUNE.perFloor +
      RESCUE_TUNE.perMember,
  );
  expect(rescueCost('forest', 2, 1)).toBeGreaterThan(forestFirst);
  expect(rescueCost('cave', 1, 1)).toBeGreaterThan(forestFirst);
  expect(rescueCost('catacomb', 1, 1)).toBeGreaterThan(rescueCost('cave', 1, 1));
});

test('a new guild holds money for one rescue from the forest’s first floor', () => {
  const progress = freshGuild();
  expect(progress.money).toBe(START_TUNE.money);
  for (const id of progress.roster) progress.stranded[id] = { dungeon: 'forest', floor: 1, left: 3 };
  const request = rescueRequests(progress)[0]!;
  expect(request.cost).toBe(rescueCost('forest', 1, progress.roster.length));
  expect(progress.money).toBeGreaterThanOrEqual(request.cost);
  expect(requestRescue(progress, 'forest', 1).rescued.sort()).toEqual([...progress.roster].sort());
});
