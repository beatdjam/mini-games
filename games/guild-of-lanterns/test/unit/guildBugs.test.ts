// The smallest steps that once broke the guild, one test for each. A test marked `test.fails` holds a bug that is still
// there; drop the mark together with the fix.
import { expect, test } from 'vitest';
import '../../src/i18n/ja.ts';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import type { GambitRule, RetreatRule } from '../../src/data/gambits.ts';
import { SEATS } from '../../src/data/roster.ts';
import type { PartySlot } from '../../src/data/types.ts';
import {
  createGuildProgress,
  dismissMember,
  finishArenaMatch,
  leagueRescue,
  partySeats,
  readyMemberIds,
  retireMember,
  startArenaBattle,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { createBattle, stepBattle, type BattleRun } from '../../src/logic/battle.ts';
import type { GuildDive } from '../../src/logic/dive.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  launchGuildDives,
  startGuildDiveBattle,
  withdrawGuildDive,
} from '../../src/logic/guildDive.ts';
import { guildSaveShape, readGuildSave, type RawGuildSave } from '../../src/logic/save/guild.ts';
import { memberNameById } from '../../src/ui/members.ts';
import { guildDiveResultModel } from '../../src/ui/screens/result.ts';
import { allLeaguesConqueredGuild, noviceConqueredGuild } from '../fixtures.ts';

const NEVER: RetreatRule = { when: { kind: 'never' } };
const ATTACK: GambitRule = { when: { kind: 'nearestEnemy' }, then: 'attack' };
const STEP_BACK: GambitRule = { when: { kind: 'alwaysSelf' }, then: 'moveBack' };

function fell(run: BattleRun, side: 'allies' | 'enemies'): void {
  for (const actor of run[side]) {
    actor.hp = 0;
    actor.alive = false;
  }
  run.done = true;
}

function endFloor(progress: GuildProgress, dive: GuildDive, side: 'allies' | 'enemies') {
  const run = startGuildDiveBattle(progress, dive);
  fell(run, side);
  return finishGuildDiveFloor(progress, dive, run);
}

function reload(progress: GuildProgress): GuildProgress {
  const saved = JSON.parse(JSON.stringify(guildSaveShape(progress))) as RawGuildSave;
  return readGuildSave(saved, saved);
}

// A battle whose first swordsman has stepped back to the second row, and whose other front ally then falls.
function steppedBack(party: readonly PartySlot[]): BattleRun {
  const run = createBattle({
    enemies: [{ kind: 'golem', row: 'front' }],
    seed: 1,
    level: 5,
    party,
    partyGambits: party.map((_, at) => [at === 0 ? STEP_BACK : ATTACK]),
  });
  while (run.allies[0]!.row === 'front' && !run.done) stepBattle(run);
  expect(run.allies[0]!.row).toBe('back');
  run.allies[1]!.hp = 0;
  run.allies[1]!.alive = false;
  stepBattle(run);
  return run;
}

test('an ally that stepped back keeps its front seat when the front row falls', () => {
  const run = steppedBack([
    { classKind: 'swordsman', row: 'front', seat: 1 },
    { classKind: 'swordsman', row: 'front', seat: 2 },
  ]);
  expect(run.allies[0]!.row).toBe('front');
  expect(run.allies[0]!.seat).toBe(1);
});

test('an ally pushed forward does not take the seat of a living ally', () => {
  const run = steppedBack([
    { classKind: 'swordsman', row: 'front', seat: 1 },
    { classKind: 'swordsman', row: 'front', seat: 2 },
    { classKind: 'archer', row: 'back', seat: 4 },
  ]);
  const living = run.allies.filter(ally => ally.alive).map(ally => ally.seat);
  expect(living.every(seat => SEATS.includes(seat!))).toBe(true);
  expect(new Set(living).size).toBe(living.length);
});

test('a dismissed league member does not come back with a later win', () => {
  const progress = noviceConqueredGuild();
  expect(dismissMember(progress, 'cleric-1')).toBe(true);
  const run = startArenaBattle(progress, 0, 1);
  fell(run, 'enemies');
  const settle = finishArenaMatch(progress, 0, run);
  expect(settle.won).toBe(true);
  expect(settle.recruited).toEqual([]);
  expect(progress.roster).not.toContain('cleric-1');
});

test('the last member the guild can send is neither dismissed nor retired', () => {
  const progress = allLeaguesConqueredGuild();
  const last = 'swordsman-1';
  progress.memberExp[last] = experienceForLevel(GROWTH_TUNE.maxLevel);
  for (const id of progress.roster) {
    if (id !== last) progress.stranded[id] = { dungeon: 'forest', floor: 1, left: 3 };
  }
  expect(leagueRescue(progress)).toBeNull();
  expect(dismissMember(progress, last)).toBe(false);
  expect(retireMember(progress, last)).toBe(false);
  expect(readyMemberIds(progress)).toEqual([last]);

  // One more member at hand is enough to let it go.
  delete progress.stranded['swordsman-2'];
  expect(retireMember(progress, last)).toBe(true);
});

test('a party whose first members come home never sends more than its seats', () => {
  const progress = allLeaguesConqueredGuild();
  const seats = partySeats(progress.cleared);
  const first = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'];
  const second = ['swordsman-2', 'archer-2', 'mage-2', 'swordsman-3'];
  expect(first).toHaveLength(seats);
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 1, members: first, retreat: [NEVER] })!;
  endFloor(progress, dive, 'allies');

  // The second group goes out as the same remembered party and brings the first one home.
  const rescue = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 2,
    members: second,
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
    partyId: dive.partyId!,
  })!;
  // After a long wait most of them come home downed, so they keep their place in the party's list.
  for (const id of first) progress.stranded[id]!.left = 1;
  expect(endFloor(progress, rescue, 'enemies').end).toBe('return');
  expect(progress.downed.length).toBeGreaterThan(0);
  progress.downed = [];
  progress.downedRest = {};
  expect(readyMemberIds(progress)).toHaveLength(8);

  const party = progress.diveParties[0]!;
  expect(party.members).toEqual(expect.arrayContaining(second));
  expect(party.members).toHaveLength(seats);
  expect(launchGuildDives(progress)[0]?.members).toHaveLength(seats);
});

test('the mage MP retreat counts a fallen mage as none', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 1,
    members: ['swordsman-1', 'mage-1'],
    retreat: [{ when: { kind: 'mageMpBelow', pct: 30 } }],
  })!;
  const run = startGuildDiveBattle(progress, dive);
  const mage = run.allies.find(ally => ally.classKind === 'mage')!;
  expect(mage.mp).toBe(mage.maxMp);
  mage.hp = 0;
  mage.alive = false;
  fell(run, 'enemies');
  expect(finishGuildDiveFloor(progress, dive, run).end).toBe('return');
});

test('a dive shallower than another party of the same dungeon names no record', () => {
  const progress = allLeaguesConqueredGuild();
  const send = (id: string) =>
    createGuildDive(progress, { dungeon: 'forest', seed: 1, members: [id], retreat: [NEVER], partyId: `party-${id}` })!;
  const deep = send('swordsman-1');
  const shallow = send('swordsman-2');
  for (let floor = 0; floor < 3; floor++) endFloor(progress, deep, 'enemies');
  endFloor(progress, shallow, 'enemies');
  withdrawGuildDive(progress, deep);
  withdrawGuildDive(progress, shallow);
  expect(deep.depthRecord).toEqual({ before: 0, after: 3, cleared: false });
  expect(shallow.depthRecord).toBeUndefined();
});

test('a member who leaves is taken out of the remembered parties at once', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 1, members: ['cleric-1'], retreat: [NEVER] })!;
  withdrawGuildDive(progress, dive);
  expect(dismissMember(progress, 'cleric-1')).toBe(true);
  expect(progress.diveParties.flatMap(party => party.members)).not.toContain('cleric-1');
});

// The result frame reads the rescued members' names from the fixed slot names, not from the member the guild drew.
test.fails('the dive result names a rescued member by its own name', () => {
  const progress = createGuildProgress({ seed: 5 });
  progress.cleared = 3;
  progress.conquered = ['novice'];
  const rescued = 'swordsman-1';
  progress.stranded[rescued] = { dungeon: 'forest', floor: 1, left: WIPE_TUNE.lostAfter };
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 1, members: ['archer-1'], retreat: [NEVER] })!;
  endFloor(progress, dive, 'enemies');
  withdrawGuildDive(progress, dive);
  const model = guildDiveResultModel(progress, dive);
  expect(`${model.rescuedSafe}${model.rescuedDowned}`).toContain(memberNameById(progress, rescued));
});

// The dive keeps each member's rules but not its fixed last row, so a change at the guild reaches a dive already out.
test.fails('a dive already out keeps the last-row action it set out with', () => {
  const progress = allLeaguesConqueredGuild();
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 1, members: ['swordsman-1'], retreat: [NEVER] })!;
  progress.fallbacks['swordsman-1'] = 'guard';
  expect(startGuildDiveBattle(progress, dive).allies[0]!.fallbackAction).toBe('attack');
});

// The save drops the members a dive brought home, so their rest already runs down when that same dive ends.
test.fails('a member rescued before a reload rests as long as one rescued without it', () => {
  const progress = allLeaguesConqueredGuild();
  progress.stranded['mage-1'] = { dungeon: 'forest', floor: 1, left: 1 };
  createGuildDive(progress, { dungeon: 'forest', seed: 1, members: ['swordsman-1'], retreat: [NEVER] });
  endFloor(progress, progress.dives[0]!, 'enemies');
  expect(progress.downedRest['mage-1']).toBe(WIPE_TUNE.restAfter);
  const loaded = reload(progress);
  withdrawGuildDive(loaded, loaded.dives[0]!);
  expect(loaded.downedRest['mage-1']).toBe(WIPE_TUNE.restAfter);
});
