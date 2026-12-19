import { expect, test } from 'vitest';
import { FACE_POOL, MEMBER_GROWTH_POOL, faceArtId } from '../../src/data/memberPool.ts';
import {
  INITIAL_MEMBERS,
  ORIGINAL_FACE_COLOR,
  ROSTER,
  ROSTER_ORDER,
  memberMasteryActions,
  type GuildMember,
} from '../../src/data/roster.ts';
import { arenaParts, createGuildProgress, memberDef } from '../../src/logic/arena.ts';
import { emptyTaken, guildMembers, takenFor } from '../../src/logic/guild/memberPool.ts';
import { memberActions } from '../../src/logic/guild/party.ts';
import { scoutCandidates, scoutMember } from '../../src/logic/guild/scout.ts';
import { guildSaveShape, readGuildSave } from '../../src/logic/save/guild.ts';

test('the same guild seed draws the same people, and another seed another guild', () => {
  const first = guildMembers(1213);
  expect(guildMembers(1213)).toEqual(first);
  expect(guildMembers(1214)).not.toEqual(first);
  for (const id of ROSTER_ORDER) {
    expect(first[id]?.id).toBe(id);
    expect(first[id]?.classKind).toBe(guildMembers(1213)[id]?.classKind);
  }
});

test('the growth cap draw spreads from 18 to 33 across many seeds', () => {
  const caps = new Set<number>();
  for (let seed = 1; seed <= 200; seed++) {
    for (const member of Object.values(guildMembers(seed))) caps.add(member.growthCap);
  }
  expect(Math.min(...caps)).toBe(MEMBER_GROWTH_POOL.capMin);
  expect(Math.max(...caps)).toBe(MEMBER_GROWTH_POOL.capMax);
  expect(caps.size).toBeGreaterThan(8);
});

test('the eight slots have no aptitude and a scout draws a one- or two-stat lean repeatably', () => {
  const zero = { hp: 0, atk: 0, def: 0, speed: 0 };
  for (const seed of [1, 17, 9101]) {
    for (const member of Object.values(guildMembers(seed))) expect(member.aptitude, member.id).toEqual(zero);
  }
  const values = new Set<number>();
  const counts = new Set<number>();
  for (let seed = 1; seed <= 60; seed++) {
    const taken = takenFor(guildMembers(seed));
    const contents = scoutCandidates(seed, 0, taken);
    expect(scoutCandidates(seed, 0, taken).map(candidate => candidate.aptitude)).toEqual(
      contents.map(candidate => candidate.aptitude),
    );
    for (const candidate of contents) {
      const aptitude = candidate.aptitude!;
      expect(aptitude).toBeTruthy();
      const nonzero = Object.values(aptitude).filter(value => value !== 0);
      expect(nonzero.length).toBeGreaterThanOrEqual(MEMBER_GROWTH_POOL.aptitude.minStats);
      expect(nonzero.length).toBeLessThanOrEqual(MEMBER_GROWTH_POOL.aptitude.maxStats);
      expect(Object.values(aptitude).every(value => value === 0 || Math.abs(value) <= 10)).toBe(true);
      for (const value of nonzero) values.add(value);
      counts.add(nonzero.length);
    }
  }
  expect(values.has(10)).toBe(true);
  expect(values.has(-10)).toBe(true);
  expect([...counts].sort()).toEqual([1, 2]);
});

test('a guild carries one of each name and face while the pool lasts', () => {
  for (const seed of [1, 2, 77, 9101]) {
    const members = guildMembers(seed);
    const names = Object.values(members).map(member => member.name);
    const faces = Object.values(members).map(member => member.face);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(faces).size).toBe(faces.length);
  }
});

test('the draw picks a colour from the face table, and the colour names the art file', () => {
  const faces = new Map(
    Object.values(FACE_POOL)
      .flat()
      .map(face => [face.id, face]),
  );
  const colors = new Set<string>();
  for (const seed of [1, 2, 77, 9101]) {
    const members = guildMembers(seed);
    for (const member of Object.values(members)) {
      const face = faces.get(member.face);
      expect(face, member.id).toBeTruthy();
      expect(face!.colors, member.id).toHaveLength(4);
      expect(face!.colors[0]).toBe(ORIGINAL_FACE_COLOR);
      expect(face!.colors).toContain(member.faceColor);
      colors.add(member.faceColor);
      if (member.faceColor !== ORIGINAL_FACE_COLOR) {
        expect(faceArtId(member.face, member.faceColor)).toBe(`${member.face}-${member.faceColor}`);
      } else {
        expect(faceArtId(member.face, member.faceColor)).toBe(member.face);
      }
    }
  }
  expect(colors.size).toBeGreaterThan(1);
});

test('the first four keep the classes the guild starts with', () => {
  const members = guildMembers(55);
  const classes = INITIAL_MEMBERS.map(id => members[id]!.classKind);
  expect(classes.filter(kind => kind === 'swordsman')).toHaveLength(2);
  expect(classes).toContain('archer');
  expect(classes).toContain('mage');
  expect(
    INITIAL_MEMBERS.every(id => members[id]?.row === (members[id]!.classKind === 'swordsman' ? 'front' : 'back')),
  ).toBe(true);
});

test('a new guild draws its members from its seed', () => {
  const progress = createGuildProgress({ seed: 8800 });
  for (const id of INITIAL_MEMBERS) expect(memberDef(progress, id)).toBeTruthy();
  expect(progress.guildSeed).toBe(8800);
  const again = createGuildProgress({ seed: 8800 });
  expect(again.members).toEqual(progress.members);
});

test('the desk draws the same candidates from a seed, apart from the guild names and each other', () => {
  const members = guildMembers(31);
  const taken = takenFor(members);
  const first = scoutCandidates(17, 0, taken);
  expect(scoutCandidates(17, 0, taken)).toEqual(first);
  expect(scoutCandidates(18, 0, taken)).not.toEqual(first);
  const names = [...taken.names, ...first.map(candidate => candidate.name)];
  expect(new Set(names).size).toBe(names.length);
  const faces = [...taken.faces, ...first.map(candidate => candidate.face)];
  expect(new Set(faces).size).toBe(faces.length);
  for (const candidate of first) {
    expect(candidate.face).toMatch(/^(scout-)?(swordsman|archer|mage|cleric)-\d+$/);
    expect(candidate.condition).toBeTruthy();
    const member = scoutMember(candidate);
    expect(member.name).toBe(candidate.name);
    expect(member.face).toBe(candidate.face);
    expect(member.faceColor).toBe(candidate.faceColor);
    expect(member.growthKind).toBe(candidate.growthKind);
    expect(member.growthCap).toBe(candidate.growthCap);
    expect(member.condition).toBe(candidate.condition);
  }
});

test('a guild that names members to avoid gets no second of a name', () => {
  const taken = { names: ['member.name.lisa'], faces: [] as string[] };
  const look = scoutCandidates(5, 0, taken)[0]!;
  expect(look.name).not.toBe('member.name.lisa');
  expect(emptyTaken()).toEqual({ names: [], faces: [] });
});

test('scouts of every class have the same number of skills at rank 1 as the class’s starting slot', () => {
  const taken = takenFor(guildMembers(31));
  const starting: Record<string, GuildMember> = {
    swordsman: ROSTER['swordsman-1']!,
    archer: ROSTER['archer-1']!,
    mage: ROSTER['mage-1']!,
    cleric: ROSTER['cleric-1']!,
  };
  const parts = arenaParts(0);
  const seen = new Set<string>();
  for (const seed of [9, 16]) {
    for (const candidate of scoutCandidates(seed, 0, taken)) {
      const member = scoutMember(candidate);
      const base = starting[candidate.classKind]!;
      expect(memberMasteryActions(member, 1), candidate.classKind).toHaveLength(memberMasteryActions(base, 1).length);
      expect(memberMasteryActions(member, 1).length, candidate.classKind).toBeGreaterThan(0);
      seen.add(candidate.classKind);
    }
  }
  expect([...seen].sort()).toEqual(['archer', 'cleric', 'mage', 'swordsman']);
  const cautiousBlade = scoutMember(scoutCandidates(17, 0, taken).find(item => item.classKind === 'swordsman')!);
  expect(memberMasteryActions(cautiousBlade, 1)).toContain('heavyBlow');
  expect(memberActions(parts, cautiousBlade, 1)).not.toContain('heavyBlow');
});

test('a save keeps the drawn face, name, temperament, growth and condition', () => {
  const progress = createGuildProgress({ seed: 4021 });
  const candidate = progress.scouts[0]!;
  progress.members[candidate.id] = scoutMember(candidate);
  progress.roster.push(candidate.id);
  const shape = guildSaveShape(progress);
  const loaded = readGuildSave(shape, shape);
  expect(loaded.guildSeed).toBe(4021);
  for (const id of [...INITIAL_MEMBERS, candidate.id]) {
    const before = progress.members[id]!;
    const after = loaded.members[id]!;
    expect(after.name, id).toBe(before.name);
    expect(after.face, id).toBe(before.face);
    expect(after.faceColor, id).toBe(before.faceColor);
    expect(after.temperament, id).toBe(before.temperament);
    expect(after.growthKind, id).toBe(before.growthKind);
    expect(after.growthCap, id).toBe(before.growthCap);
    expect(after.condition, id).toBe(before.condition);
    expect(memberMasteryActions(after, 1), id).toEqual(memberMasteryActions(before, 1));
  }
});

test('an older save’s hired scout without a mastery table gets its class’s table when read', () => {
  const progress = createGuildProgress({ seed: 16 });
  progress.scouts = scoutCandidates(16, 0, takenFor(progress.members));
  const candidate = progress.scouts.find(item => item.classKind === 'cleric')!;
  progress.members[candidate.id] = scoutMember(candidate);
  progress.roster.push(candidate.id);
  const shape = guildSaveShape(progress);
  const saved = JSON.parse(JSON.stringify(shape)) as { members: Record<string, Record<string, unknown>> };
  delete saved.members[candidate.id]!.mastery;
  const loaded = readGuildSave(saved as typeof shape, saved as typeof shape);
  const member = loaded.members[candidate.id]!;
  expect(memberMasteryActions(member, 1)).toEqual(memberMasteryActions(ROSTER['cleric-1']!, 1));
  expect(memberActions(arenaParts(0), member, 1)).toEqual(expect.arrayContaining(['heal', 'prayer']));
});
