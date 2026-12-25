import { ORIGINAL_FACE_COLOR } from '../../src/data/roster.ts';
import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import {
  hireScout,
  memberPersonalCapOf,
  normalizeFormation,
  retireMember,
  rosterCap,
  setDiveParty,
} from '../../src/logic/arena.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { conquestsUntilRank } from '../../src/logic/mastery.ts';
import { createGuildDive } from '../../src/logic/guildDive.ts';
import { describeAction } from '../../src/ui/describe.ts';
import { guildTabBadges } from '../../src/ui/screens/guild.ts';
import { allLeaguesConqueredGuild, freshGuild } from '../fixtures.ts';
import { rosterCardFlags, rosterCardModel, rosterDetailModel, rosterModel } from '../../src/ui/screens/roster.ts';

test('the roster lists every member in the guild order with the arena party marked', () => {
  const model = rosterModel(freshGuild());
  expect(model.cards.map(card => card.id)).toEqual(['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1']);
  expect(model.cards.filter(card => card.marks.some(mark => mark.kind === 'arena')).map(card => card.id)).toEqual([
    'swordsman-1',
    'archer-1',
    'mage-1',
  ]);
  expect(model.cards.find(card => card.id === 'swordsman-2')!.marks).toEqual([]);
});

test('a stranded or downed member keeps its mark beside the arena party one', () => {
  const arena = freshGuild();
  arena.stranded['swordsman-1'] = { dungeon: 'forest', floor: 3, left: 2 };
  arena.downed.push('archer-1');
  const model = rosterModel(arena);
  const stranded = model.cards.find(card => card.id === 'swordsman-1')!;
  expect(stranded.marks.map(mark => mark.kind)).toEqual(['arena', 'stranded']);
  expect(stranded.marks[1]!.text).toContain(t('dungeon.forest'));
  const downed = model.cards.find(card => card.id === 'archer-1')!;
  expect(downed.marks.map(mark => mark.kind)).toEqual(['arena', 'downed']);
});

test('a member in a dive party wears the party name beside the arena party mark', () => {
  const arena = freshGuild();
  setDiveParty(arena, { destination: 'forest', members: ['swordsman-1'] });
  expect(rosterCardModel(arena, 'swordsman-1').marks).toEqual([
    { kind: 'arena', text: t('guild.arenaParty') },
    { kind: 'diveParty', text: t('guild.divePartyName', { n: 1 }) },
  ]);
  expect(rosterCardModel(arena, 'swordsman-2').marks).toEqual([]);
});

test('a teacher, an apprentice and a retired member wear their own marks', () => {
  const arena = freshGuild();
  arena.teachers = ['mage-1'];
  arena.apprentices = { 'mage-1': 'swordsman-2' };
  arena.retired = ['archer-1'];
  normalizeFormation(arena);
  expect(rosterCardModel(arena, 'mage-1').marks.map(mark => mark.kind)).toEqual(['teacher']);
  expect(rosterCardModel(arena, 'swordsman-2').marks.map(mark => mark.kind)).toEqual(['apprentice']);
  expect(rosterCardModel(arena, 'archer-1').marks.map(mark => mark.kind)).toEqual(['retired']);
});

test('a downed card carries the revive button, its material cost and the rest left', () => {
  const arena = freshGuild();
  arena.downed.push('swordsman-2');
  const card = rosterCardModel(arena, 'swordsman-2');
  expect(card.marks.map(mark => mark.kind)).toEqual(['downed']);
  expect(card.revive).toEqual({
    label: t('guild.revive', { n: WIPE_TUNE.reviveMaterials }),
    disabled: true,
    reason: t('reason.materialsShort', { n: WIPE_TUNE.reviveMaterials }),
  });
});

test('a card carries the dismiss button, and retirement waits for the personal cap', () => {
  const card = rosterCardModel(freshGuild(), 'swordsman-2');
  expect(card.dismiss).toEqual({ label: t('guild.dismiss'), disabled: false, reason: null });
  expect(card.retire).toBeNull();
});

test('the last member and a stranded member cannot be dismissed', () => {
  const last = freshGuild();
  last.roster = ['swordsman-1'];
  last.arenaParty.members = ['swordsman-1'];
  expect(rosterCardModel(last, 'swordsman-1').dismiss.disabled).toBe(true);
  const stranded = freshGuild();
  stranded.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };
  expect(rosterCardModel(stranded, 'swordsman-2').dismiss.disabled).toBe(true);
});

test('the last member the guild can send has both buttons closed, with the reason beside them', () => {
  const progress = allLeaguesConqueredGuild();
  const last = 'swordsman-1';
  progress.memberExp[last] = experienceForLevel(GROWTH_TUNE.maxLevel);
  for (const id of progress.roster) {
    if (id !== last) progress.stranded[id] = { dungeon: 'forest', floor: 1, left: 3 };
  }
  const card = rosterCardModel(progress, last);
  expect(card.dismiss).toMatchObject({ disabled: true, reason: t('reason.dismissLastToSend') });
  expect(card.retire).toMatchObject({ disabled: true, reason: t('reason.retireLastToSend') });
  expect(rosterCardFlags(progress, last).canRetire).toBe(false);

  delete progress.stranded['swordsman-2'];
  expect(rosterCardModel(progress, last).dismiss.disabled).toBe(false);
  expect(rosterCardModel(progress, last).retire?.disabled).toBe(false);
});

test('a member at its own cap offers retirement, and a retired member only stays on the roster', () => {
  const arena = allLeaguesConqueredGuild();
  arena.memberExp['swordsman-2'] = experienceForLevel(memberPersonalCapOf(arena, 'swordsman-2'));
  expect(rosterCardModel(arena, 'swordsman-2').retire).toEqual({
    label: t('guild.retire'),
    disabled: false,
    reason: null,
  });
  expect(retireMember(arena, 'swordsman-2')).toBe(true);
  const card = rosterCardModel(arena, 'swordsman-2');
  expect(card.marks.map(mark => mark.kind)).toContain('retired');
  expect(card.retire).toBeNull();
});

test('a scout the desk hired joins the roster list', () => {
  const arena = freshGuild();
  arena.money = 500;
  const id = arena.scouts[0]!.id;
  expect(hireScout(arena, id)).toBe(true);
  const model = rosterModel(arena);
  expect(model.cards.map(card => card.id)).toContain(id);
});

test('a card carries the level against its cap and marks the member at its own cap', () => {
  const fresh = rosterCardModel(freshGuild(), 'swordsman-1');
  expect(fresh.level).toBe(5);
  expect(fresh.cap).toBe(5);
  expect(fresh.atPersonalCap).toBe(false);
  const arena = allLeaguesConqueredGuild();
  arena.memberExp['swordsman-2'] = experienceForLevel(memberPersonalCapOf(arena, 'swordsman-2'));
  const capped = rosterCardModel(arena, 'swordsman-2');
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
  expect(detail.aptitude).toEqual([]);
  expect(detail.personalCapBelowGuild).toBe(false);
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

test('the detail model turns non-zero aptitude leans into marks and flags a personal cap below the guild cap', () => {
  const arena = allLeaguesConqueredGuild();
  arena.members['swordsman-1'] = {
    ...arena.members['swordsman-1']!,
    aptitude: { hp: 0, atk: 10, def: 0, speed: -5 },
    growthCap: 18,
  };
  const detail = rosterDetailModel(arena, 'swordsman-1', null, 0)!;
  expect(detail.aptitude).toEqual([
    { stat: 'atk', text: `${t('guild.stat.atk')} ▲`, hint: '+10%', direction: 'up' },
    { stat: 'speed', text: `${t('guild.stat.speed')} ▼`, hint: '-5%', direction: 'down' },
  ]);
  expect(detail.personalCapBelowGuild).toBe(true);
  expect(rosterDetailModel(arena, 'archer-1', null, 0)!.personalCapBelowGuild).toBe(false);

  const candidate = arena.scouts[0]!;
  arena.scouts = [
    {
      ...candidate,
      level: 10,
      growthCap: 18,
      aptitude: { hp: 5, atk: 0, def: 0, speed: -10 },
    },
  ];
  const scout = rosterDetailModel(arena, candidate.id, null, 0)!;
  expect(scout.aptitude).toEqual([
    { stat: 'hp', text: `${t('guild.stat.hp')} ▲`, hint: '+5%', direction: 'up' },
    { stat: 'speed', text: `${t('guild.stat.speed')} ▼`, hint: '-10%', direction: 'down' },
  ]);
  expect(scout.personalCapBelowGuild).toBe(true);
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

test('a scout waiting at the desk has the same detail before hiring, with a hire button and no experience band', () => {
  const arena = freshGuild();
  arena.money = 500;
  arena.scouts = [
    {
      id: 'scout-test',
      name: 'member.swordsman-1',
      face: 'swordsman-1',
      faceColor: ORIGINAL_FACE_COLOR,
      classKind: 'swordsman',
      temperament: 'brave',
      level: 4,
      growthKind: 'early',
      growthCap: 12,
      condition: 'lowestHpEnemy',
      price: 100,
    },
  ];
  const detail = rosterDetailModel(arena, 'scout-test', null, 0)!;
  expect(detail.preHire).toBe(true);
  expect(detail.name).toBe(t('member.swordsman-1'));
  expect(detail.face).toBe('swordsman-1');
  expect(detail.level).toBe(4);
  expect(detail.cap).toBe(5);
  expect(detail.personalCap).toBe(12);
  expect(detail.growth).toBe('early');
  expect(detail.growthName).toBe(t('growth.early'));
  expect(detail.stats.map(stat => stat.key)).toEqual(['hp', 'atk', 'def', 'speed', 'spirit']);
  expect(detail.skills.map(skill => skill.action)).toEqual(['heavyBlow']);
  expect(detail.conditions.map(condition => condition.kind)).toContain('lowestHpEnemy');
  expect(detail.future.map(skill => [skill.rank, skill.conquests])).toEqual([
    [2, 1],
    [3, 2],
    [4, 3],
  ]);
  expect(detail.hire).toEqual({ label: t('guild.scoutHire'), disabled: false, reason: null, freeNote: null });
  const chosen = rosterDetailModel(arena, 'scout-test', 'heavyBlow', 0)!;
  expect(chosen.effect).toBe(describeAction('heavyBlow'));
  // A hired member carries the ordinary detail instead, and the desk no longer opens the candidate.
  expect(hireScout(arena, 'scout-test')).toBe(true);
  expect(rosterDetailModel(arena, 'scout-test', null, 0)?.preHire).toBe(false);
  expect(rosterDetailModel(arena, 'scout-test', null, 0)?.hire).toBeNull();
});

test('a scout detail names why it cannot hire when the guild is short of money or roster places', () => {
  const poor = freshGuild();
  poor.money = 0;
  const candidate = poor.scouts[0]!;
  const poorDetail = rosterDetailModel(poor, candidate.id, null, 0)!;
  expect(poorDetail.hire).toEqual({
    label: t('guild.scoutHire'),
    disabled: true,
    reason: t('reason.moneyShort', { n: candidate.price }),
    freeNote: null,
  });
  const full = freshGuild();
  full.money = 500;
  full.roster = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  expect(rosterDetailModel(full, full.scouts[0]!.id, null, 0)!.hire).toEqual({
    label: t('guild.scoutHire'),
    disabled: true,
    reason: t('reason.rosterFull', { have: 8, cap: rosterCap(full) }),
    freeNote: null,
  });
});

test('a card marks a usable warehouse item and retirement, and the marks follow the tab badge', () => {
  const arena = freshGuild();
  arena.warehouse = ['ironSword'];
  expect(rosterCardFlags(arena, 'swordsman-1')).toEqual({ canEquip: true, canRetire: false });
  expect(rosterCardFlags(arena, 'archer-1')).toEqual({ canEquip: false, canRetire: false });
  const swordCard = rosterCardModel(arena, 'swordsman-1');
  expect(swordCard.marks.find(mark => mark.kind === 'equipReady')?.text).toBe(t('guild.equipReady'));
  expect(rosterCardModel(arena, 'swordsman-2').marks.map(mark => mark.kind)).toContain('equipReady');
  expect(rosterCardModel(arena, 'archer-1').marks.map(mark => mark.kind)).not.toContain('equipReady');
  const marked = (): number =>
    rosterModel(arena).cards.filter(card =>
      card.marks.some(mark => mark.kind === 'equipReady' || mark.kind === 'retireReady'),
    ).length;
  expect(marked()).toBe(2);
  expect(guildTabBadges(arena).roster).toBe(marked());

  // Armor fits every class, and a member who can both equip and retire is still one marked card.
  arena.warehouse = ['leatherArmor'];
  expect(marked()).toBe(arena.roster.length);
  expect(guildTabBadges(arena).roster).toBe(marked());

  const capped = allLeaguesConqueredGuild();
  capped.memberExp['swordsman-2'] = experienceForLevel(memberPersonalCapOf(capped, 'swordsman-2'));
  capped.warehouse = ['ironSword'];
  const both = rosterCardModel(capped, 'swordsman-2');
  expect(both.retire).not.toBeNull();
  expect(both.marks.find(mark => mark.kind === 'retireReady')?.text).toBe(t('guild.retireReady'));
  expect(both.marks.map(mark => mark.kind)).toEqual(expect.arrayContaining(['equipReady', 'retireReady']));
  expect(guildTabBadges(capped).roster).toBe(
    rosterModel(capped).cards.filter(card =>
      card.marks.some(mark => mark.kind === 'equipReady' || mark.kind === 'retireReady'),
    ).length,
  );

  // A diving member cannot retire yet, so neither the badge nor the card counts them as ready to retire.
  const diving = allLeaguesConqueredGuild();
  diving.memberExp['swordsman-2'] = experienceForLevel(memberPersonalCapOf(diving, 'swordsman-2'));
  expect(
    createGuildDive(diving, {
      dungeon: 'forest',
      seed: 1,
      members: ['swordsman-2'],
      retreat: [{ when: { kind: 'never' } }],
    }),
  ).not.toBeNull();
  expect(rosterCardFlags(diving, 'swordsman-2')).toEqual({ canEquip: false, canRetire: false });
  expect(rosterCardModel(diving, 'swordsman-2').marks.map(mark => mark.kind)).not.toContain('retireReady');
  expect(guildTabBadges(diving).roster).toBe(0);
});

test('the conquests still needed for a rank fall as leagues are conquered', () => {
  expect(conquestsUntilRank(0, 1)).toBe(0);
  expect(conquestsUntilRank(0, 2)).toBe(1);
  expect(conquestsUntilRank(1, 2)).toBe(0);
  expect(conquestsUntilRank(1, 4)).toBe(2);
});
