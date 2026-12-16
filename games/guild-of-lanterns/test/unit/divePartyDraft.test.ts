import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import type { RetreatRule } from '../../src/data/gambits.ts';
import { launchGuildDives } from '../../src/logic/guildDive.ts';
import { setDiveParty, syncDivePartyDraft } from '../../src/logic/arena.ts';
import { divePartyModels } from '../../src/ui/screens/dungeons.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

const NEVER: RetreatRule = { when: { kind: 'never' } };
const FIRST_FLOOR: RetreatRule = { when: { kind: 'reachedFloor', floor: 1 } };

test("the build screen's draft keeps the party's destination, members, seats and retreat rows", () => {
  const progress = allLeaguesConqueredGuild();
  const party = setDiveParty(progress, {
    destination: 'forest',
    members: ['swordsman-1', 'archer-1'],
    seats: { 'swordsman-1': 1, 'archer-1': 4 },
    retreat: [NEVER],
  });
  expect(party).not.toBeNull();

  syncDivePartyDraft(progress, party!.id, {
    destination: 'cave',
    picks: ['swordsman-2'],
    seats: { 'swordsman-2': 6 },
    retreat: [FIRST_FLOOR],
  });
  const saved = progress.diveParties.find(item => item.id === party!.id);
  expect(saved?.destination).toBe('cave');
  expect(saved?.members).toEqual(['swordsman-2']);
  expect(saved?.seats).toEqual({ 'swordsman-2': 6 });
  expect(saved?.retreat).toEqual([FIRST_FLOOR]);
});

test('a member who cannot go out stays in the party with its seat while the draft changes', () => {
  const progress = allLeaguesConqueredGuild();
  const party = setDiveParty(progress, {
    destination: 'forest',
    members: ['swordsman-1', 'archer-1'],
    seats: { 'swordsman-1': 1, 'archer-1': 4 },
    retreat: [NEVER],
  });
  expect(party).not.toBeNull();
  progress.stranded['archer-1'] = { dungeon: 'forest', floor: 1, left: 2 };

  syncDivePartyDraft(progress, party!.id, {
    destination: 'forest',
    picks: ['swordsman-1'],
    seats: { 'swordsman-1': 1 },
    retreat: [NEVER],
  });
  const saved = progress.diveParties.find(item => item.id === party!.id);
  expect(saved?.members).toEqual(['swordsman-1', 'archer-1']);
  expect(saved?.seats).toEqual({ 'swordsman-1': 1, 'archer-1': 4 });
});

test('a party with no members is marked empty and left out of a batch', () => {
  const progress = allLeaguesConqueredGuild();
  const empty = setDiveParty(progress, { destination: 'forest', members: [], retreat: [NEVER] });
  const full = setDiveParty(progress, { destination: 'cave', members: ['swordsman-1'], retreat: [NEVER] });
  expect(empty).not.toBeNull();
  expect(full).not.toBeNull();

  const models = divePartyModels(progress);
  expect(models.find(model => model.id === empty!.id)?.empty).toBe(true);
  expect(models.find(model => model.id === full!.id)?.empty).toBe(false);

  const dives = launchGuildDives(progress, { seeds: [1, 2] });
  expect(dives).toHaveLength(1);
  expect(dives[0]?.partyId).toBe(full!.id);
});
