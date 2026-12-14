import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import { hireScout, memberPersonalCapOf, normalizeFormation, retireMember } from '../../src/logic/arena.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { conquestsUntilRank } from '../../src/logic/mastery.ts';
import { describeAction } from '../../src/ui/describe.ts';
import { allLeaguesConqueredGuild, freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { rosterCardModel, rosterDetailModel, rosterModel } from '../../src/ui/screens/roster.ts';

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

test('a stranded or downed member keeps its seat and shows the mark there', () => {
  const arena = freshGuild();
  arena.stranded['swordsman-1'] = { dungeon: 'forest', floor: 3, left: 2 };
  arena.downed.push('archer-1');
  const model = rosterModel(arena);
  const front = model.rows[0]!.seats[0]!.card;
  expect(front?.id).toBe('swordsman-1');
  expect(front?.state).toBe('stranded');
  expect(front?.inParty).toBe(true);
  expect(front?.stateLine?.text).toContain(t('dungeon.forest'));
  const back = model.rows[1]!.seats[0]!.card;
  expect(back?.id).toBe('archer-1');
  expect(back?.state).toBe('downed');
  expect(back?.toggle.label).toBe(t('guild.undeploy'));
  expect(model.bench.map(card => card.id)).not.toContain('swordsman-1');
  expect(model.bench.map(card => card.id)).not.toContain('archer-1');
});

test('a chosen seat marks the seats it may take and the ones it may not', () => {
  const arena = freshGuild();
  const idle = rosterModel(arena);
  expect(idle.rows[0]!.seats.map(seat => seat.pick)).toEqual(['select', 'idle', 'idle']);
  expect(idle.rows[1]!.seats.map(seat => seat.pick)).toEqual(['select', 'select', 'idle']);
  // The only front member may step to another front seat or swap into the back, but may not leave the front empty.
  const chosen = rosterModel(arena, 1);
  expect(chosen.rows[0]!.seats.map(seat => [seat.selected, seat.pick])).toEqual([
    [true, 'own'],
    [false, 'open'],
    [false, 'open'],
  ]);
  expect(chosen.rows[1]!.seats.map(seat => [seat.selected, seat.pick])).toEqual([
    [false, 'open'],
    [false, 'open'],
    [false, 'blocked'],
  ]);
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

test('a bench card carries the dismiss button, and retirement waits for the personal cap', () => {
  const card = rosterCardModel(freshGuild(), 'swordsman-2', false);
  expect(card.dismiss).toEqual({ label: t('guild.dismiss'), disabled: false });
  expect(card.retire).toBeNull();
});

test('the last member and a stranded member cannot be dismissed', () => {
  const last = freshGuild();
  last.roster = ['swordsman-1'];
  last.party = ['swordsman-1'];
  expect(rosterCardModel(last, 'swordsman-1', true).dismiss.disabled).toBe(true);
  const stranded = freshGuild();
  stranded.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
  expect(rosterCardModel(stranded, 'swordsman-2', false).dismiss.disabled).toBe(true);
});

test('a member at its own cap offers retirement, and a retired member only stays on the roster', () => {
  const arena = allLeaguesConqueredGuild();
  arena.memberExp['swordsman-2'] = experienceForLevel(memberPersonalCapOf(arena, 'swordsman-2'));
  expect(rosterCardModel(arena, 'swordsman-2', false).retire).toEqual({
    label: t('guild.retire'),
    disabled: false,
  });
  expect(retireMember(arena, 'swordsman-2')).toBe(true);
  const card = rosterCardModel(arena, 'swordsman-2', false);
  expect(card.state).toBe('retired');
  expect(card.retire).toBeNull();
  expect(card.toggle).toEqual({ label: t('guild.retired'), disabled: true, primary: false });
  expect(card.stateLine).toEqual({ text: t('guild.retired'), downed: false });
});

test('a scout the desk hired joins the roster bench', () => {
  const arena = freshGuild();
  arena.money = 500;
  const id = arena.scouts[0]!.id;
  expect(hireScout(arena, id)).toBe(true);
  const model = rosterModel(arena);
  expect(model.bench.map(card => card.id)).toContain(id);
});

test('a card carries the level against its cap and marks the member at its own cap', () => {
  const fresh = rosterCardModel(freshGuild(), 'swordsman-1', true);
  expect(fresh.level).toBe(5);
  expect(fresh.cap).toBe(5);
  expect(fresh.atPersonalCap).toBe(false);
  const arena = allLeaguesConqueredGuild();
  arena.memberExp['swordsman-2'] = experienceForLevel(memberPersonalCapOf(arena, 'swordsman-2'));
  const capped = rosterCardModel(arena, 'swordsman-2', false);
  expect(capped.level).toBe(30);
  expect(capped.cap).toBe(30);
  expect(capped.atPersonalCap).toBe(true);
});

test('the detail model names the growth, both caps, the numbers, skills and conditions', () => {
  const detail = rosterDetailModel(freshGuild(), 'swordsman-1', null, 0)!;
  expect(detail.name).toBe(t('member.swordsman-1'));
  expect(detail.level).toBe(5);
  expect(detail.cap).toBe(5);
  expect(detail.personalCap).toBe(30);
  expect(detail.growth).toBe('early');
  expect(detail.growthName).toBe(t('growth.early'));
  expect(detail.expAtCap).toBe(true);
  expect(detail.stats.map(stat => stat.key)).toEqual(['hp', 'atk', 'def', 'speed', 'spirit']);
  expect(detail.skills.map(skill => skill.action)).toEqual(['heavyBlow']);
  expect(detail.effect).toBeNull();
  expect(detail.conditions.map(condition => condition.kind)).toContain('lowestHpEnemy');
  for (const condition of detail.conditions) {
    expect(condition.name).not.toBe('');
    expect(condition.hint).not.toBe('');
  }
  // The swordsman's next three ranks each open one skill; the guild still needs that many conquests.
  expect(detail.future.map(skill => [skill.rank, skill.conquests])).toEqual([
    [2, 1],
    [3, 2],
    [4, 3],
  ]);
  const chosen = rosterDetailModel(freshGuild(), 'swordsman-1', 'heavyBlow', 0)!;
  expect(chosen.effect).toBe(describeAction('heavyBlow'));
});

test('a scouted member keeps the Japanese name its candidate came with', () => {
  const arena = freshGuild();
  arena.money = 500;
  const candidate = arena.scouts[0]!;
  expect(hireScout(arena, candidate.id)).toBe(true);
  const detail = rosterDetailModel(arena, candidate.id, null, 0)!;
  expect(candidate.name.startsWith('member.name.')).toBe(true);
  expect(detail.name).toBe(t(candidate.name));
  expect(detail.name).not.toContain('member.name.');
});

test('the conquests still needed for a rank fall as leagues are conquered', () => {
  expect(conquestsUntilRank(0, 1)).toBe(0);
  expect(conquestsUntilRank(0, 2)).toBe(1);
  expect(conquestsUntilRank(1, 2)).toBe(0);
  expect(conquestsUntilRank(1, 4)).toBe(2);
});
