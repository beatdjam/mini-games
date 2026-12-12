import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { archiveModel } from '../../src/ui/screens/archive.ts';

test('the archive groups the parts into conditions, actions and rule slots', () => {
  const model = archiveModel(freshGuild(), 0);
  expect(model.groups.map(group => group.title)).toEqual([
    t('arena.partKind.condition'),
    t('arena.partKind.action'),
    t('arena.partKind.slots'),
  ]);
  expect(model.groups[0]!.items.slice(0, 3).map(item => item.key)).toEqual([
    'condition:nearestEnemy',
    'condition:selfHpBelow',
    'condition:alwaysSelf',
  ]);
  expect(model.groups[1]!.items.map(item => item.key)).toEqual([
    'action:attack',
    'action:guard',
    'action:moveFront',
    'action:moveBack',
  ]);
});

test('a part every member holds stands for all of them', () => {
  const model = archiveModel(freshGuild(), 0);
  const nearest = model.groups[0]!.items.find(item => item.key === 'condition:nearestEnemy');
  expect(nearest!.holders).toEqual({
    all: true,
    ids: ['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1'],
  });
});

test('a part only some members hold lists their faces in the roster order', () => {
  const model = archiveModel(freshGuild(), 0);
  const targeting = model.groups[0]!.items.find(item => item.key === 'condition:enemyTargetingSelf');
  expect(targeting!.holders).toEqual({ all: false, ids: ['swordsman-1', 'swordsman-2'] });
  const back = model.groups[1]!.items.find(item => item.key === 'action:moveBack');
  expect(back!.holders).toEqual({ all: false, ids: ['swordsman-2', 'mage-1'] });
});

test('a new member brings its own condition to the archive', () => {
  const model = archiveModel(noviceConqueredGuild(), 0);
  const item = model.groups[0]!.items.find(entry => entry.key === 'condition:allyHpBelow');
  expect(item).toBeDefined();
  expect(item!.holders).toEqual({ all: false, ids: ['cleric-1'] });
});

test('the held rule slot comes first and the wider slots wait behind a lock', () => {
  const model = archiveModel(freshGuild(), 0);
  const slots = model.groups[2]!.items;
  expect(slots.map(item => item.key)).toEqual(['slots:2', 'slots:3', 'slots:4']);
  expect(slots.map(item => item.locked)).toEqual([false, true, true]);
  expect(slots[0]!.name).toBe(t('guild.archive.slot', { n: 2 }));
  expect(slots[0]!.holders).toBeNull();
  expect(slots[1]!.source).toBe(
    t('guild.archive.sourceConquest', { league: t('league.novice'), match: t('arena.match.swarm') }),
  );
});

test('a fresh part carries the new mark and a used one does not', () => {
  const arena = freshGuild();
  arena.fresh = ['condition:nearestEnemy'];
  const model = archiveModel(arena, 0);
  const fresh = model.groups[0]!.items.find(item => item.key === 'condition:nearestEnemy');
  const used = model.groups[0]!.items.find(item => item.key === 'condition:selfHpBelow');
  expect(fresh!.fresh).toBe(true);
  expect(used!.fresh).toBe(false);
});
