import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { LEAGUE_RESCUE_TUNE } from '../../src/data/dive.ts';
import { DUNGEONS } from '../../src/data/dungeons.ts';
import {
  buildFacility,
  endStrandedWait,
  hireScout,
  readyMemberIds,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { stepBattle } from '../../src/logic/battle.ts';
import type { GuildDive } from '../../src/logic/dive.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  startGuildDiveBattle,
  type GuildDiveOptions,
} from '../../src/logic/guildDive.ts';
import { loadGuildProgress, writeGuildProgress } from '../../src/ui/arenaSave.ts';
import { homeCards } from '../../src/ui/screens/home.ts';
import { guildDiveResultModel } from '../../src/ui/result/diveModel.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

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

// A fixed-seed forest wipe: these four fall on the first floor.
const WIPE_OPTIONS: GuildDiveOptions = {
  dungeon: 'forest',
  seed: 0,
  members: DIVE_MEMBERS,
  retreat: [NEVER],
};

// A party nobody can follow: a fifth member waits stranded in the cave, so the wipe leaves the guild without anyone to
// send.
function aloneGuild(money: number): GuildProgress {
  const progress = allLeaguesConqueredGuild();
  progress.roster = [...DIVE_MEMBERS, 'swordsman-2'];
  progress.arenaParty.members = [...DIVE_MEMBERS];
  progress.money = money;
  progress.stranded['swordsman-2'] = { dungeon: 'cave', floor: 2, left: 3 };
  return progress;
}

function runDiveToEnd(progress: GuildProgress, options: GuildDiveOptions): GuildDive {
  const dive = createGuildDive(progress, options);
  expect(dive).not.toBeNull();
  while (!dive!.end) {
    const run = startGuildDiveBattle(progress, dive!);
    while (!run.done) stepBattle(run);
    finishGuildDiveFloor(progress, dive!, run);
  }
  return dive!;
}

test('a wipe with nobody left to send brings every stranded member home ready and pays what the guild holds', () => {
  const progress = aloneGuild(100);
  const dive = runDiveToEnd(progress, WIPE_OPTIONS);
  expect(dive.end).toBe('wipe');

  const charge =
    DIVE_MEMBERS.length * DUNGEONS.forest.level * LEAGUE_RESCUE_TUNE.moneyPerMemberLevel +
    DUNGEONS.cave.level * LEAGUE_RESCUE_TUNE.moneyPerMemberLevel;
  expect(dive.leagueRescue).toMatchObject({ members: 5, cost: charge, debt: 0 });
  expect(progress.money).toBe(100 - charge);
  expect(progress.stranded).toEqual({});
  expect(progress.downed).toEqual([]);
  expect(readyMemberIds(progress)).toEqual(expect.arrayContaining([...DIVE_MEMBERS, 'swordsman-2']));
  const model = guildDiveResultModel(progress, dive);
  expect(model.rescue).toBe(t('dive.leagueRescue', { n: charge }));
  expect(model.stranded).toBeNull();
  if (dive.leagueRescue!.safe.length > 0) {
    const names = dive.leagueRescue!.safe.map(id => t(`member.${id}`)).join(t('list.sep'));
    expect(model.rescuedSafe).toBe(t('dive.rescuedSafe', { names }));
  }
  if (dive.leagueRescue!.downed.length > 0) {
    const names = dive.leagueRescue!.downed.map(id => t(`member.${id}`)).join(t('list.sep'));
    expect(model.rescuedDowned).toBe(t('dive.rescuedDowned', { names }));
  }
});

test('a rescued guild with no materials can send the next dive', () => {
  const progress = aloneGuild(100);
  runDiveToEnd(progress, WIPE_OPTIONS);
  progress.materials = 0;
  expect(createGuildDive(progress, WIPE_OPTIONS)).not.toBeNull();
});

test('a rescue the guild cannot pay for leaves the money below zero', () => {
  const progress = aloneGuild(10);
  const dive = runDiveToEnd(progress, WIPE_OPTIONS);
  expect(dive.leagueRescue?.debt).toBeGreaterThan(0);
  expect(progress.money).toBeLessThan(0);
  expect(progress.money).toBe(10 - dive.leagueRescue!.cost);
  const model = guildDiveResultModel(progress, dive);
  expect(model.rescue).toBe(t('dive.leagueRescueDebt', { n: dive.leagueRescue!.debt }));
});

test('a wipe leaves the party stranded while another member can still be sent', () => {
  const progress = allLeaguesConqueredGuild();
  expect(progress.money).toBe(0);
  const dive = runDiveToEnd(progress, WIPE_OPTIONS);
  expect(dive.end).toBe('wipe');
  expect(dive.leagueRescue).toBeUndefined();
  expect(progress.money).toBe(0);
  expect(progress.downed).toEqual([]);
  for (const id of DIVE_MEMBERS) expect(progress.stranded[id]).toBeDefined();
  expect(readyMemberIds(progress).length).toBeGreaterThan(0);
});

test('a guild in debt can hire no scout and build no facility', () => {
  const progress = allLeaguesConqueredGuild();
  progress.money = -5;
  expect(hireScout(progress, progress.scouts[0]!.id)).toBe(false);
  expect(buildFacility(progress, 'barracks')).toBe(false);
  progress.money = 0;
  progress.materials = 100;
  expect(buildFacility(progress, 'barracks')).toBe(false);
});

test('a first member is lost like the rest when its wait runs out', () => {
  const progress = allLeaguesConqueredGuild();
  progress.roster = ['swordsman-1', 'archer-1'];
  progress.stranded['swordsman-1'] = { dungeon: 'forest', floor: 2, left: 1 };
  endStrandedWait(progress);
  expect(progress.stranded['swordsman-1']).toBeUndefined();
  expect(progress.roster).not.toContain('swordsman-1');
  expect(progress.departed).toContain('swordsman-1');
  expect(progress.rules['swordsman-1']).toBeUndefined();
});

test('the home screen names a debt', () => {
  const progress = allLeaguesConqueredGuild();
  progress.money = -40;
  const debt = homeCards(progress).find(card => card.kind === 'debt');
  expect(debt).toBeDefined();
  expect(debt!.tag).toBe(t('home.debt'));
  expect(debt!.title).toBe('40');
  expect(debt!.target).toEqual({ kind: 'reception' });
});

test('the save keeps the debt below zero', () => {
  store.clear();
  const progress = allLeaguesConqueredGuild();
  progress.money = -30;
  writeGuildProgress(progress);
  expect(loadGuildProgress().money).toBe(-30);
});
