import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import { normalizeFormation } from '../../src/logic/arena.ts';
import { freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { rosterCardModel, rosterModel } from '../../src/ui/screens/roster.ts';

test('the roster model puts the party in its seats and the rest on the bench', () => {
  const model = rosterModel(freshGuild());
  expect(model.rows.map(row => row.row)).toEqual(['front', 'back']);
  expect(model.rows.map(row => row.label)).toEqual([t('row.front'), t('row.back')]);
  expect(model.rows[0]!.seats.map(seat => seat.card?.id ?? null)).toEqual(['swordsman-1', null, null]);
  expect(model.rows[1]!.seats.map(seat => seat.card?.id ?? null)).toEqual(['archer-1', 'mage-1', null]);
  expect(
    model.rows
      .flatMap(row => row.seats)
      .filter(seat => seat.card)
      .map(seat => seat.card!.state),
  ).toEqual(['deployed', 'deployed', 'deployed']);
  expect(model.bench.map(card => card.id)).toEqual(['swordsman-2']);
  expect(model.bench[0]!.state).toBe('bench');
});

test('the fourth seat fills the front row first', () => {
  const model = rosterModel(noviceConqueredGuild());
  expect(model.rows[0]!.seats.map(seat => seat.card?.id ?? null)).toEqual(['swordsman-1', 'swordsman-2', null]);
  expect(model.rows[1]!.seats.map(seat => seat.card?.id ?? null)).toEqual(['archer-1', 'mage-1', null]);
  expect(model.bench.map(card => card.id)).toEqual(['cleric-1']);
});

test('a full party dims the bench and shows the seat limit', () => {
  const card = rosterCardModel(freshGuild(), 'swordsman-2', false);
  expect(card.dimmed).toBe(true);
  expect(card.toggle).toEqual({ label: t('guild.deploy'), disabled: true, primary: false });
  expect(card.fullReason).toBe(t('guild.rosterFull', { max: 3 }));
  expect(card.stateLine).toBeNull();
});

test('a free seat turns the bench card bright with a main button', () => {
  const arena = freshGuild();
  arena.party = ['swordsman-1', 'archer-1'];
  normalizeFormation(arena);
  const card = rosterCardModel(arena, 'swordsman-2', false);
  expect(card.dimmed).toBe(false);
  expect(card.toggle).toEqual({ label: t('guild.deploy'), disabled: false, primary: true });
  expect(card.fullReason).toBeNull();
});

test('a deployed card offers the way back to the bench', () => {
  const card = rosterCardModel(freshGuild(), 'swordsman-1', true);
  expect(card.state).toBe('deployed');
  expect(card.toggle).toEqual({ label: t('guild.undeploy'), disabled: false, primary: false });
  expect(card.revive).toBeNull();
});

test('a stranded card holds its dungeon, floor and remaining waits', () => {
  const arena = freshGuild();
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 3, left: 2 };
  const card = rosterCardModel(arena, 'swordsman-2', false);
  expect(card.state).toBe('stranded');
  expect(card.stateLine).toEqual({
    text: t('guild.stranded', { dungeon: t('dungeon.forest'), floor: 3, left: 2 }),
    downed: false,
  });
  expect(card.toggle).toEqual({ label: t('guild.strandedShort'), disabled: true, primary: false });
  expect(card.revive).toBeNull();
});

test('a downed card carries the revive button and its material cost', () => {
  const arena = freshGuild();
  arena.downed.push('swordsman-2');
  const card = rosterCardModel(arena, 'swordsman-2', false);
  expect(card.state).toBe('downed');
  expect(card.stateLine).toEqual({ text: t('guild.downed'), downed: true });
  expect(card.toggle).toEqual({ label: t('guild.downed'), disabled: true, primary: false });
  expect(card.revive).toEqual({
    label: t('guild.revive', { n: WIPE_TUNE.reviveMaterials }),
    disabled: true,
  });
});
