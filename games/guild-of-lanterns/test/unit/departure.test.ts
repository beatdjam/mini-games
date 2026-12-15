import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { setDiveParty } from '../../src/logic/arena.ts';
import { allLeaguesConqueredGuild, freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { diveRetreat } from '../../src/ui/app/state.ts';
import {
  chooseDepartureMember,
  departureModel,
  normalizeDepartureChoice,
  type DepartureChoice,
} from '../../src/ui/screens/departure.ts';

test('the departure starts with the row that turns back when an ally is down', () => {
  expect(diveRetreat()).toEqual([{ when: { kind: 'allyFell' } }]);
});

// The fresh guild's three seated members, as the departure opens.
function freshChoice(): DepartureChoice {
  return {
    picks: ['swordsman-1', 'archer-1', 'mage-1'],
    seats: { 'swordsman-1': 1, 'archer-1': 4, 'mage-1': 5 },
  };
}

test('the departure lists every member who can go out and marks the picked ones', () => {
  const model = departureModel(freshGuild(), freshChoice().picks, t('guild.diveParty'));
  expect(model.label).toBe(t('guild.diveParty'));
  expect(model.members.map(member => member.id)).toEqual(['swordsman-1', 'archer-1', 'mage-1', 'swordsman-2']);
  expect(model.members.map(member => member.picked)).toEqual([true, true, true, false]);
  expect(model.full).toBe(true);
});

test('a member who is stranded stays in the chips as an unavailable chip and cannot be picked', () => {
  const arena = freshGuild();
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 1 };
  const model = departureModel(arena, [], t('guild.diveParty'));
  const stranded = model.members.find(member => member.id === 'swordsman-2');
  expect(stranded?.available).toBe(false);
  expect(stranded?.kind).toBe('unavailable');
  expect(stranded?.marks).toContainEqual({ kind: 'stranded', text: t('guild.strandedShort') });
  expect(model.members[model.members.length - 1]?.id).toBe('swordsman-2');
  expect(chooseDepartureMember(arena, freshChoice(), 'swordsman-2', null)).toBeNull();
});

test('the chips put the party, free members, other-party members and unavailable members in that order with marks', () => {
  const arena = allLeaguesConqueredGuild();
  arena.arenaParty.members = ['swordsman-1'];
  setDiveParty(arena, { destination: 'forest', members: ['swordsman-2'] });
  setDiveParty(arena, { destination: 'cave', members: ['archer-1'] });
  arena.stranded['cleric-1'] = { dungeon: 'forest', floor: 2, left: 1 };
  const model = departureModel(arena, ['swordsman-1'], t('guild.arenaParty'), { arena: true, currentPartyId: null });
  expect(model.members.map(member => member.id)).toEqual([
    'swordsman-1',
    'mage-1',
    'archer-2',
    'mage-2',
    'swordsman-3',
    'swordsman-2',
    'archer-1',
    'cleric-1',
  ]);
  expect(model.members.map(member => member.kind)).toEqual([
    'picked',
    'free',
    'free',
    'free',
    'free',
    'other',
    'other',
    'unavailable',
  ]);
  expect(model.members.find(member => member.id === 'swordsman-2')?.marks).toEqual([
    { kind: 'party', text: t('guild.divePartyName', { n: 1 }) },
  ]);
  expect(model.members.find(member => member.id === 'archer-1')?.marks).toEqual([
    { kind: 'party', text: t('guild.divePartyName', { n: 2 }) },
  ]);
  expect(model.members.find(member => member.id === 'cleric-1')?.marks).toEqual([
    { kind: 'stranded', text: t('guild.strandedShort') },
  ]);
});

test('on a dive party build the chips mark the arena party in short words', () => {
  const arena = allLeaguesConqueredGuild();
  arena.arenaParty.members = ['swordsman-1'];
  const model = departureModel(arena, [], t('guild.diveParty'), { arena: false, currentPartyId: null });
  expect(model.members.find(member => member.id === 'swordsman-1')?.marks).toContainEqual({
    kind: 'arena',
    text: t('guild.arenaPartyShort'),
  });
  expect(model.members.find(member => member.id === 'swordsman-1')?.kind).toBe('other');
});

test('an empty seat takes a new member in its row', () => {
  const next = chooseDepartureMember(
    freshGuild(),
    { picks: ['swordsman-1'], seats: { 'swordsman-1': 1 } },
    'archer-1',
    'swordsman-1',
  );
  expect(next).toEqual({
    picks: ['swordsman-1', 'archer-1'],
    seats: { 'swordsman-1': 1, 'archer-1': 4 },
  });
});

test('a picked member leaves the party and its seat', () => {
  const next = chooseDepartureMember(freshGuild(), freshChoice(), 'archer-1', null);
  expect(next).toEqual({
    picks: ['swordsman-1', 'mage-1'],
    seats: { 'swordsman-1': 1, 'mage-1': 5 },
  });
});

test('a full party swaps the selected member for the picked one and keeps the seat', () => {
  const next = chooseDepartureMember(freshGuild(), freshChoice(), 'swordsman-2', 'swordsman-1');
  expect(next).toEqual({
    picks: ['swordsman-2', 'archer-1', 'mage-1'],
    seats: { 'swordsman-2': 1, 'archer-1': 4, 'mage-1': 5 },
  });
});

test('the front row keeps at least one member when every pick prefers the back', () => {
  const next = normalizeDepartureChoice(freshGuild(), ['archer-1', 'mage-1', 'cleric-1'], {});
  expect(next.seats).toEqual({ 'archer-1': 1, 'mage-1': 5, 'cleric-1': 6 });
  expect(next.picks).toEqual(['archer-1', 'mage-1', 'cleric-1']);
});

test('a party beyond its seats keeps only the members it can send', () => {
  const arena = noviceConqueredGuild();
  const next = normalizeDepartureChoice(arena, ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1', 'swordsman-2'], {});
  expect(next.picks.length).toBe(4);
  expect(next.picks).toContain('cleric-1');
  expect(next.picks).not.toContain('swordsman-2');
});
