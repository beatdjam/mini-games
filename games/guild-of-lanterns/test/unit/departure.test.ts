import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { freshGuild, noviceConqueredGuild } from '../fixtures.ts';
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
  expect(model.members.map(member => member.id)).toEqual(['swordsman-1', 'swordsman-2', 'archer-1', 'mage-1']);
  expect(model.members.map(member => member.picked)).toEqual([true, false, true, true]);
  expect(model.full).toBe(true);
});

test('a member who is stranded cannot be picked', () => {
  const arena = freshGuild();
  arena.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 1 };
  expect(departureModel(arena, [], t('guild.diveParty')).members.map(member => member.id)).not.toContain('swordsman-2');
  expect(chooseDepartureMember(arena, freshChoice(), 'swordsman-2', null)).toBeNull();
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
