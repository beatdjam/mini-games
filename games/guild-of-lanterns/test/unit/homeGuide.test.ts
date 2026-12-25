import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { homeCards, homeGuide } from '../../src/ui/screens/home.ts';
import {
  allLeaguesConqueredGuild,
  freshGuild,
  hordeConqueredGuild,
  noviceConqueredBeforeBossGuild,
} from '../fixtures.ts';

function activeDive() {
  return {
    dungeon: 'forest' as const,
    floorIndex: 2,
    seed: 0,
    members: [],
    rules: {},
    fallbacks: {},
    retreat: [{ when: { kind: 'never' as const } }],
    records: [],
    depth: 2,
    end: null,
    exp: 0,
    money: 0,
    materials: 0,
  };
}

test('a stranded group sends the receptionist to that dungeon floor and hides the matching rescue card', () => {
  const arena = hordeConqueredGuild();
  arena.stranded = { 'archer-2': { dungeon: 'forest', floor: 3, left: 2 } };
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('rescue');
  expect(guide.parent).toBe('dungeons');
  expect(guide.target).toEqual({ kind: 'dungeon', dungeon: 'forest', rescueFloor: 3 });
  expect(guide.text).toBe(
    t('home.guideRescue', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 3 }),
      n: 1,
    }),
  );
  expect(guide.label).toBe(t('home.guideRescueGo'));
  expect(homeCards(arena).some(card => card.kind === 'rescue')).toBe(false);
});

test('a dive still out comes before a loss and points at that dive', () => {
  const arena = hordeConqueredGuild();
  arena.homeLossFact = '飛ぶ敵が2体残った';
  arena.dives = [activeDive()];
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('dive');
  expect(guide.parent).toBe('dungeons');
  expect(guide.target).toEqual({ kind: 'dive', index: 0 });
  expect(guide.text).toBe(
    t('home.guideDive', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 3 }),
    }),
  );
  expect(guide.label).toBe(t('home.guideDiveGo'));
});

test('a loss names one reason and points at the lost match to fix the plan', () => {
  const arena = freshGuild();
  arena.homeLossFact = '飛ぶ敵が2体残った';
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('loss');
  expect(guide.parent).toBe('leagues');
  expect(guide.target).toEqual({ kind: 'match', league: 'novice', match: 0 });
  expect(guide.text).toContain('飛ぶ敵が2体残った');
  expect(guide.text).toContain(t('arena.match.yard'));
  expect(guide.label).toBe(t('home.guideLossGo'));
  expect(homeCards(arena).some(card => card.kind === 'match')).toBe(false);
});

test('a boss gate sends the receptionist to the boss dungeon and hides the boss-gate card', () => {
  const arena = noviceConqueredBeforeBossGuild();
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('boss');
  expect(guide.parent).toBe('dungeons');
  expect(guide.target).toEqual({ kind: 'dungeon', dungeon: 'forest' });
  expect(guide.text).toBe(t('home.guideBoss', { boss: t('enemy.forestLord'), dungeon: t('dungeon.forest') }));
  expect(guide.label).toBe(t('home.goDungeon', { dungeon: t('dungeon.forest') }));
  expect(homeCards(arena).some(card => card.kind === 'match')).toBe(false);
});

test('a retirable companion with a free teacher place sends the receptionist to the training hall', () => {
  const arena = allLeaguesConqueredGuild();
  arena.trainingStage = 1;
  const id = arena.roster[0]!;
  arena.memberExp[id] = experienceForLevel(GROWTH_TUNE.maxLevel);
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('training');
  expect(guide.parent).toBe('guild');
  expect(guide.target).toEqual({ kind: 'facilities' });
  expect(guide.text).toBe(t('home.guideTraining', { name: t(`member.${id}`) }));
  expect(guide.label).toBe(t('home.guideTrainingGo'));

  // When the only teacher place is taken, the training rule falls through to the records.
  arena.teachers = [arena.roster[1]!];
  expect(homeGuide(arena).kind).toBe('record');
});

test('a warehouse item fitting someone points at that person and opens the roster', () => {
  const arena = allLeaguesConqueredGuild();
  arena.warehouse = ['leatherArmor'];
  const id = arena.roster[0]!;
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('equip');
  expect(guide.parent).toBe('roster');
  expect(guide.target).toEqual({ kind: 'member', member: id });
  expect(guide.text).toBe(t('home.guideEquip', { item: t('equipment.name.leatherArmor'), name: t(`member.${id}`) }));
  expect(guide.label).toBe(t('home.guideEquipGo'));
});

test('an average below the lower of the enemy level and the cap sends the receptionist to a dungeon', () => {
  const arena = hordeConqueredGuild();
  for (const id of arena.roster) arena.memberExp[id] = experienceForLevel(13);
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('grow');
  expect(guide.parent).toBe('dungeons');
  expect(guide.target).toEqual({ kind: 'dungeon', dungeon: 'cave' });
  expect(guide.text).toContain(t('arena.match.crypt'));
  expect(guide.text).toContain('Lv14');
  expect(guide.text).toContain('Lv13');
  expect(guide.label).toBe(t('home.guideGrowGo'));
});

test('reaching the lower of the enemy level and the cap moves on to the next match', () => {
  const arena = hordeConqueredGuild();
  for (const id of arena.roster) arena.memberExp[id] = experienceForLevel(14);
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('nextMatch');
  expect(guide.parent).toBe('leagues');
  expect(guide.target).toEqual({ kind: 'match', league: 'crypt', match: 7 });
  expect(guide.text).toBe(t('home.guideNext', { match: t('arena.match.crypt') }));
  expect(guide.label).toBe(t('home.guideNextGo'));
});

test('a new guild is pointed at its first opponent and the matching card is hidden', () => {
  const arena = freshGuild();
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('nextMatch');
  expect(guide.parent).toBe('leagues');
  expect(guide.target).toEqual({ kind: 'match', league: 'novice', match: 0 });
  expect(guide.text).toBe(t('home.guideNext', { match: t('arena.match.yard') }));
  expect(guide.label).toBe(t('home.guideNextGo'));
  expect(homeCards(arena).map(card => card.kind)).toEqual(['member']);
});

test('a guild past every league aims past its deepest record', () => {
  const arena = allLeaguesConqueredGuild();
  arena.dungeonRecords.forest = { deepest: 5, clears: 1 };
  const guide = homeGuide(arena);
  expect(guide.kind).toBe('record');
  expect(guide.parent).toBe('dungeons');
  expect(guide.target).toEqual({ kind: 'dungeon', dungeon: 'forest' });
  expect(guide.text).toBe(t('home.guideRecord', { dungeon: t('dungeon.forest'), deepest: 5 }));
  expect(guide.label).toBe(t('home.guideRecordGo'));
});
