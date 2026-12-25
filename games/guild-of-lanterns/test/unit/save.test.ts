import { expect, test } from 'vitest';
import { INITIAL_MEMBERS } from '../../src/data/roster.ts';
import { START_TUNE } from '../../src/data/guild.ts';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import { createGuildProgress, partyGroupCap, shopStock } from '../../src/logic/arena.ts';
import { defaultPageSave, readPageSaveVersion } from '../../src/logic/save/page.ts';
import {
  ARENA_SAVE_BASE_VERSION,
  ARENA_SAVE_VERSION,
  guildSaveShape,
  readGuildSave,
  readGuildSaveVersion,
  type RawGuildSave,
} from '../../src/logic/save/guild.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import {
  defaultFallbacks,
  defaultRules,
  loadPageSave,
  parseGambitRule,
  SAVE_KEY,
  SAVE_VERSION,
  writePageSave,
} from '../../src/ui/save.ts';
import saveV19Raw from '../fixtures/save-v19.json?raw';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  },
});

test('the page save is written under its key with the current version', () => {
  store.clear();
  writePageSave({
    v: SAVE_VERSION,
    dungeon: 'arena',
    encounter: 'field',
    level: 2,
    rules: defaultRules(),
    fallbacks: defaultFallbacks(),
    retreat: { when: { kind: 'never' } },
    settings: { sfx: 0.5, bgm: 0.3, muted: false },
    speed: 2,
  });
  expect(SAVE_KEY).toBe('guild-of-lanterns/gambit-page');
  const saved = JSON.parse(store.get(SAVE_KEY) ?? '{}') as { v?: number; level?: number; dungeon?: string };
  expect(saved.v).toBe(SAVE_VERSION);
  expect(saved.level).toBe(2);
  expect(saved.dungeon).toBe('arena');
});

test('the page save keeps the chosen playback speed, and an older or broken one starts at 1x', () => {
  store.clear();
  expect(defaultPageSave().speed).toBe(1);
  writePageSave({ ...defaultPageSave(), speed: 2 });
  expect(loadPageSave().speed).toBe(2);
  const withoutSpeed = { ...defaultPageSave() } as Record<string, unknown>;
  delete withoutSpeed.speed;
  expect(readPageSaveVersion(defaultPageSave(), withoutSpeed, SAVE_VERSION).speed).toBe(1);
  expect(readPageSaveVersion(defaultPageSave(), { ...defaultPageSave(), speed: 3 }, SAVE_VERSION).speed).toBe(1);
});

test('a rule with an action that does not fit its condition is not read', () => {
  expect(parseGambitRule({ when: { kind: 'allyHpBelow', pct: 30 }, then: 'heavyBlow' }, 'swordsman')).toBe(null);
  expect(parseGambitRule({ when: { kind: 'allyHpBelow', pct: 30 }, then: 'coverFront' }, 'swordsman')).toEqual({
    when: { kind: 'allyHpBelow', pct: 30 },
    then: 'coverFront',
  });
});

test('a rule from the older shape is not read', () => {
  expect(parseGambitRule({ when: { kind: 'enemyExists' }, then: 'attackNearest' }, 'swordsman')).toBe(null);
  expect(parseGambitRule({ when: { kind: 'flyingExists' }, then: 'attackFlying' }, 'archer')).toBe(null);
});

test('a save with the older rules opens with the starting rules', () => {
  store.clear();
  store.set(
    SAVE_KEY,
    JSON.stringify({
      v: 1,
      dungeon: 'single',
      encounter: 'field',
      level: 1,
      rules: [
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
        [
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
          { when: { kind: 'enemyExists' }, then: 'attackNearest' },
        ],
      ],
    }),
  );
  const loaded = loadPageSave();
  expect(loaded.rules).toEqual(defaultRules());
});

test('the page save is kept when the version goes up one, and a missing step starts over', () => {
  const saved = {
    ...defaultPageSave(),
    dungeon: 'single' as const,
    level: 3,
    settings: { sfx: 0.5, bgm: 0.3, muted: true },
  };
  let ran = 0;
  const loaded = readPageSaveVersion(saved, saved, SAVE_VERSION + 1, {
    [SAVE_VERSION]: raw => {
      ran++;
      return raw;
    },
  });
  expect(ran).toBe(1);
  expect(loaded.dungeon).toBe('single');
  expect(loaded.level).toBe(3);
  expect(loaded.settings).toEqual({ sfx: 0.5, bgm: 0.3, muted: true });
  expect(readPageSaveVersion(saved, saved, SAVE_VERSION + 1, {})).toEqual(defaultPageSave());
});

test('a version 19 save keeps its members, experience, money and materials with every face in the original colour', () => {
  const saved = JSON.parse(saveV19Raw) as {
    members: Record<string, { name: string; face: string }>;
    memberExp: Record<string, number>;
    money: number;
    materials: number;
    conquered: string[];
    roster: string[];
    diveParties: unknown[];
  };
  expect(ARENA_SAVE_VERSION).toBe(34);
  const loaded = readGuildSave(saved as RawGuildSave, saved as RawGuildSave);
  expect(loaded.roster).toEqual(saved.roster);
  for (const [id, member] of Object.entries(saved.members)) {
    const after = loaded.members[id]!;
    expect(after.name, id).toBe(member.name);
    expect(after.face, id).toBe(member.face);
    expect(after.faceColor, id).toBe('original');
  }
  expect(loaded.scouts.every(scout => scout.faceColor === 'original')).toBe(true);
  expect(loaded.memberExp).toEqual(saved.memberExp);
  expect(loaded.money).toBe(saved.money);
  expect(loaded.materials).toBe(saved.materials);
  expect(loaded.conquered).toEqual(saved.conquered);
  expect(loaded.diveParties).toEqual(saved.diveParties);
  // Version 20 → 21 starts every dungeon quiet, 21 → 22 counts the forest lord for a guild already in the horde,
  // and 25 → 26 folds the defeated boss's floors and the omens' cleared floor into the depth record.
  expect(loaded.dungeonWear).toEqual({ forest: 0, cave: 0, catacomb: 0 });
  expect(loaded.bosses).toEqual(['forestLord']);
  expect(loaded.warRoomStage).toBe(0);
  expect(loaded).not.toHaveProperty('dungeonCleared');
  expect(loaded.dungeonRecords).toEqual({
    forest: { deepest: 5, clears: 0 },
    cave: { deepest: 0, clears: 0 },
    catacomb: { deepest: 0, clears: 0 },
  });
});

test('a version 23 save starts every dungeon record at floor 0 and no clear', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const v23 = { ...saved, v: 23, dungeonRecords: undefined };
  const loaded = readGuildSave(v23, v23);
  expect(loaded.dungeonRecords).toEqual({
    forest: { deepest: 0, clears: 0 },
    cave: { deepest: 0, clears: 0 },
    catacomb: { deepest: 0, clears: 0 },
  });
});

test('a version 26 save keeps the deeper of the record and the cleared floor, and drops dungeonCleared', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const v26 = {
    ...saved,
    v: 26,
    dungeonRecords: {
      forest: { deepest: 2, clears: 3 },
      cave: { deepest: 5, clears: 1 },
      catacomb: { deepest: 0, clears: 0 },
    },
    dungeonCleared: { forest: 4, cave: 3, catacomb: 2 },
  };
  const loaded = readGuildSave(v26, v26);
  expect(loaded.dungeonRecords).toEqual({
    forest: { deepest: 4, clears: 3 },
    cave: { deepest: 5, clears: 1 },
    catacomb: { deepest: 2, clears: 0 },
  });
  expect(loaded).not.toHaveProperty('dungeonCleared');
});

test('a save at the current version still runs the step for the next version once', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const current = { ...saved, v: ARENA_SAVE_VERSION };
  let ran = 0;
  const loaded = readGuildSaveVersion(current, current, ARENA_SAVE_VERSION + 1, {
    [ARENA_SAVE_VERSION]: raw => {
      ran++;
      return raw;
    },
  });
  expect(ran).toBe(1);
  expect(loaded.roster).toEqual(saved.roster);
  expect(loaded.memberExp).toEqual(saved.memberExp);
  expect(loaded.money).toBe(saved.money);
  expect(loaded.materials).toBe(saved.materials);
  expect(loaded.conquered).toEqual(saved.conquered);
  expect(loaded.diveParties).toEqual(saved.diveParties);
});

test('a version 22 save keeps the parties the training hall opened as war room stages', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const withHall = { ...saved, v: 22, trainingStage: 2, warRoomStage: undefined };
  const loaded = readGuildSave(withHall, withHall);
  expect(loaded.trainingStage).toBe(2);
  expect(loaded.warRoomStage).toBe(2);
  expect(partyGroupCap(loaded)).toBe(4);

  const noHall = { ...saved, v: 22, trainingStage: 0, warRoomStage: undefined };
  expect(readGuildSave(noHall, noHall).warRoomStage).toBe(0);
});

test('a version 26 save starts without a receptionist loss line, and the current save keeps one', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const old = { ...saved, v: 26, homeLossFact: 'old line' };
  expect(readGuildSave(old, old).homeLossFact).toBeNull();

  const current = {
    ...saved,
    v: ARENA_SAVE_VERSION,
    homeLossFact: '後列の魔法使いが最初に倒れた',
  };
  expect(readGuildSave(current, current).homeLossFact).toBe('後列の魔法使いが最初に倒れた');
});

test('an older save that already won a horde match counts the forest lord as defeated', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const progressed = { ...saved, v: 21, cleared: 4, bosses: [] };
  const loaded = readGuildSave(progressed, progressed);
  expect(loaded.bosses).toEqual(['forestLord']);

  const waiting = { ...saved, v: 21, cleared: 3, bosses: [] };
  expect(readGuildSave(waiting, waiting).bosses).toEqual([]);
});

test('a save before the base version or without its step starts from the beginning', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  store.clear();
  store.set('guild-of-lanterns/arena', JSON.stringify({ ...saved, v: ARENA_SAVE_BASE_VERSION - 1 }));
  const old = loadGuildProgress();
  expect(old.cleared).toBe(0);
  expect(old.roster).toEqual(INITIAL_MEMBERS);
  expect(old.money).toBe(START_TUNE.money);
  expect(readGuildSaveVersion(saved, saved, ARENA_SAVE_VERSION + 1, {})).toMatchObject({
    cleared: 0,
    roster: [...INITIAL_MEMBERS],
    money: START_TUNE.money,
  });
});

test('a version 29 save reads every member and scout with no aptitude and keeps its growth cap', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave & {
    members: Record<string, { growthCap: number }>;
    scouts: { growthCap: number }[];
  };
  const old = { ...saved, v: 29 };
  const loaded = readGuildSave(old, old);
  const zero = { hp: 0, atk: 0, def: 0, speed: 0 };
  for (const [id, member] of Object.entries(saved.members)) {
    expect(loaded.members[id]!.growthCap, id).toBe(member.growthCap);
    expect(loaded.members[id]!.aptitude, id).toEqual(zero);
  }
  expect(loaded.scouts.map(scout => scout.growthCap)).toEqual(saved.scouts.map(scout => scout.growthCap));
  for (const scout of loaded.scouts) expect(scout.aptitude).toEqual(zero);
});

test('the current save keeps the aptitude of its members and scout candidates', () => {
  const progress = createGuildProgress({ seed: 4021 });
  const candidate = progress.scouts[0]!;
  expect(Object.values(candidate.aptitude ?? {}).some(value => value !== 0)).toBe(true);
  const shape = guildSaveShape(progress);
  const loaded = readGuildSave(shape, shape);
  expect(loaded.scouts.map(scout => scout.aptitude)).toEqual(progress.scouts.map(scout => scout.aptitude));
  expect(loaded.scouts.map(scout => scout.price)).toEqual(progress.scouts.map(scout => scout.price));
  for (const id of INITIAL_MEMBERS) expect(loaded.members[id]!.aptitude).toEqual(progress.members[id]!.aptitude);
});

test('a version 30 save keeps its teachers and apprentices and starts every inheritance empty', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const old = {
    ...saved,
    v: 30,
    trainingStage: 1,
    teachers: ['swordsman-1'],
    apprentices: { 'swordsman-1': 'archer-1' },
  };
  const loaded = readGuildSave(old, old);
  expect(loaded.teachers).toEqual(['swordsman-1']);
  expect(loaded.apprentices).toEqual({ 'swordsman-1': 'archer-1' });
  expect(loaded.inheritances).toEqual({});
  expect(loaded.inheritanceTaught).toEqual({});
  for (const member of Object.values(loaded.members)) expect(member.inheritance).toBeUndefined();
});

test('the current save keeps a member’s inheritance and the progress a teacher is passing on', () => {
  const progress = createGuildProgress({ seed: 4021 });
  const member = progress.members['archer-1']!;
  member.inheritance = {
    ability: { hp: 3, atk: 3, def: 3, speed: 3 },
    skill: 'aimedShot',
    condition: 'lowestHpEnemy',
  };
  progress.trainingStage = 1;
  progress.teachers = ['swordsman-1'];
  progress.apprentices = { 'swordsman-1': 'archer-1' };
  progress.inheritances = { 'swordsman-1': { kind: 'ability', stage: 2, rounds: 4 } };
  progress.inheritanceTaught = { 'swordsman-1': 1 };
  const shape = guildSaveShape(progress);
  const loaded = readGuildSave(shape, shape);
  expect(loaded.members['archer-1']!.inheritance).toEqual(member.inheritance);
  expect(loaded.inheritances).toEqual(progress.inheritances);
  expect(loaded.inheritanceTaught).toEqual(progress.inheritanceTaught);
});

test('a version 32 save reads every item in store and every candidate at the desk as already seen', () => {
  const saved = JSON.parse(saveV19Raw) as RawGuildSave;
  const old = { ...saved, v: 32 };
  const loaded = readGuildSave(old, old);
  expect(loaded.seenShop).toEqual(shopStock(loaded).map(item => item.id));
  expect(loaded.seenScouts).toEqual(loaded.scouts.map(candidate => candidate.id));
});

test('the current save keeps the shop items and scout candidates the guild has seen', () => {
  const progress = createGuildProgress({ seed: 4021 });
  const seenShop = shopStock(progress)
    .slice(0, 2)
    .map(item => item.id);
  const seenScouts = [progress.scouts[0]!.id];
  progress.seenShop = seenShop;
  progress.seenScouts = seenScouts;
  const shape = guildSaveShape(progress);
  const loaded = readGuildSave(shape, shape);
  expect(loaded.seenShop).toEqual(seenShop);
  expect(loaded.seenScouts).toEqual(seenScouts);
});

test('a broken guild save starts from the beginning without throwing', () => {
  store.clear();
  store.set('guild-of-lanterns/arena', '{"v": 19, "cleared": ');
  const loaded = loadGuildProgress();
  expect(loaded.cleared).toBe(0);
  expect(loaded.roster).toEqual(INITIAL_MEMBERS);
  expect(loaded.money).toBe(START_TUNE.money);
});

test('missing or wrong guild save fields take their defaults', () => {
  const broken = {
    v: ARENA_SAVE_VERSION,
    cleared: 'x',
    bosses: 'x',
    roster: 3,
    arenaParty: 'x',
    rules: 'x',
    fallbacks: 'x',
    fresh: 'x',
    dungeonRecords: 'x',
    dives: 'x',
    settledDives: 'x',
    diveParties: 'x',
    stranded: 'x',
    downed: ['swordsman-1'],
    downedRest: { 'swordsman-1': 'x' },
    rescueSeed: 'x',
    memberExp: 'x',
    money: 'x',
    materials: 'x',
    guildSeed: 'x',
    members: 'x',
    scouts: 'x',
    scoutSeed: 'x',
    departed: 'x',
    retired: 'x',
    barracksStage: 'x',
    warRoomStage: 'x',
    trainingStage: 'x',
    teachers: 'x',
    apprentices: 'x',
    trainingOpen: 'x',
    trainingNoticeSeen: 'x',
    introClosed: 'x',
    clearSeen: 'x',
    homeLossFact: 3,
  } as RawGuildSave;
  const loaded = readGuildSave(broken, broken);
  expect(loaded.cleared).toBe(0);
  expect(loaded.conquered).toEqual([]);
  expect(loaded.bosses).toEqual([]);
  expect(loaded.roster).toEqual(INITIAL_MEMBERS);
  expect(loaded.fresh).toEqual([]);
  expect(loaded.downedRest['swordsman-1']).toBe(WIPE_TUNE.restAfter);
  expect(loaded.rescueSeed).toBe(WIPE_TUNE.rescueSeed);
  expect(loaded.money).toBe(START_TUNE.money);
  expect(loaded.materials).toBe(0);
  expect(loaded.trainingOpen).toBe(false);
  expect(loaded.clearSeen).toBe(false);
  expect(loaded.homeLossFact).toBeNull();
  expect(loaded.warRoomStage).toBe(0);
  expect(loaded.dungeonWear).toEqual({ forest: 0, cave: 0, catacomb: 0 });
  expect(loaded.dungeonRecords).toEqual({
    forest: { deepest: 0, clears: 0 },
    cave: { deepest: 0, clears: 0 },
    catacomb: { deepest: 0, clears: 0 },
  });
  expect(loaded).not.toHaveProperty('dungeonCleared');
});
