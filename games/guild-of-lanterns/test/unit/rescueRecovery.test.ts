import { expect, test } from 'vitest';
import { WIPE_TUNE } from '../../src/data/dive.ts';
import {
  endDownedWait,
  readyMemberIds,
  rescueStranded,
  reviveMember,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

// The share of one rescued member who comes home safe when it waited `left` of its lost count.
function safeShare(left: number): number {
  const seeds = 200;
  let safe = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const progress = allLeaguesConqueredGuild();
    progress.rescueSeed = seed;
    progress.stranded['swordsman-1'] = { dungeon: 'forest', floor: 1, left };
    const outcome = rescueStranded(progress, 'forest', 1);
    if (outcome.safe.includes('swordsman-1')) safe++;
  }
  return safe / seeds;
}

test('a member rescued sooner comes home safe more often', () => {
  const early = safeShare(WIPE_TUNE.lostAfter);
  const late = safeShare(1);
  expect(early).toBeGreaterThan(0.6);
  expect(late).toBeLessThan(0.2);
  expect(early).toBeGreaterThan(late + 0.4);
});

test('a rescue lists each member it brought home as safe or downed', () => {
  const progress = allLeaguesConqueredGuild();
  progress.rescueSeed = 3;
  progress.stranded['swordsman-1'] = { dungeon: 'forest', floor: 1, left: WIPE_TUNE.lostAfter };
  const outcome = rescueStranded(progress, 'forest', 1);
  expect(outcome.rescued).toEqual(['swordsman-1']);
  expect(outcome.downed).toEqual(['swordsman-1']);
  expect(progress.downed).toContain('swordsman-1');
  expect(progress.downedRest['swordsman-1']).toBe(WIPE_TUNE.restAfter);
});

test('a downed member comes back after resting through the table’s dives or matches', () => {
  const progress: GuildProgress = allLeaguesConqueredGuild();
  progress.downed = ['cleric-1'];
  progress.downedRest['cleric-1'] = WIPE_TUNE.restAfter;
  for (let ended = 1; ended < WIPE_TUNE.restAfter; ended++) {
    endDownedWait(progress);
    expect(progress.downed).toContain('cleric-1');
    expect(progress.downedRest['cleric-1']).toBe(WIPE_TUNE.restAfter - ended);
  }
  endDownedWait(progress);
  expect(progress.downed).not.toContain('cleric-1');
  expect(progress.downedRest['cleric-1']).toBeUndefined();
  expect(readyMemberIds(progress)).toContain('cleric-1');
});

test('paying the materials brings a downed member back at once', () => {
  const progress = allLeaguesConqueredGuild();
  progress.downed = ['cleric-1'];
  progress.downedRest['cleric-1'] = WIPE_TUNE.restAfter;
  progress.materials = WIPE_TUNE.reviveMaterials;
  expect(reviveMember(progress, 'cleric-1')).toBe(true);
  expect(progress.downed).not.toContain('cleric-1');
  expect(progress.downedRest['cleric-1']).toBeUndefined();
  expect(readyMemberIds(progress)).toContain('cleric-1');
});
