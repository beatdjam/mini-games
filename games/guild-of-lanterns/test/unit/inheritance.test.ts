import { expect, test } from 'vitest';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { INHERITANCE_TUNE } from '../../src/data/guild.ts';
import { memberConditionKinds, memberMasteryActions } from '../../src/data/roster.ts';
import {
  appointTeacher,
  buildFacility,
  finishArenaMatch,
  memberActions,
  memberDef,
  memberLevel,
  memberPersonalCapOf,
  memberRank,
  startArenaBattle,
  startInheritance,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import { guildParts } from '../../src/logic/arena.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { memberStats } from '../../src/logic/memberStats.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';

// A guild that can build the training hall and has every member at its personal cap.
function richGuild(): GuildProgress {
  const progress = allLeaguesConqueredGuild();
  progress.money = 10000;
  progress.materials = 10000;
  for (const id of progress.roster) progress.memberExp[id] = experienceForLevel(GROWTH_TUNE.maxLevel);
  for (const member of Object.values(progress.members)) member.growthCap = 30;
  for (const id of progress.roster) progress.memberExp[id] = experienceForLevel(GROWTH_TUNE.maxLevel);
  return progress;
}

// A battle whose enemies are already down, for the match end that teaches an apprentice.
function win(progress: GuildProgress, index: number): void {
  const run = startArenaBattle(progress, index, 1);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  finishArenaMatch(progress, index, run);
}

function train(progress: GuildProgress, rounds: number): void {
  for (let at = 0; at < rounds; at++) win(progress, 0);
}

function hallGuild(teachers = 1): GuildProgress {
  const progress = richGuild();
  for (let at = 0; at < teachers; at++) expect(buildFacility(progress, 'training')).toBe(true);
  return progress;
}

test('every kind completes after 5 rounds × 3 stages and passes to the apprentice', () => {
  expect(INHERITANCE_TUNE.roundsPerStage).toBe(5);
  expect(INHERITANCE_TUNE.stages).toBe(3);

  // Ability: the teacher's personal cap times the table's share, on all four stats.
  const abilityGuild = hallGuild();
  expect(appointTeacher(abilityGuild, 'swordsman-1')).toBe(true);
  expect(startInheritance(abilityGuild, 'swordsman-1', 'archer-1', 'ability')).toBe(true);
  expect(abilityGuild.apprentices['swordsman-1']).toBe('archer-1');
  expect(memberDef(abilityGuild, 'archer-1')?.inheritance).toBeUndefined();
  train(abilityGuild, 5);
  expect(abilityGuild.inheritances['swordsman-1']?.stage).toBe(1);
  train(abilityGuild, 5);
  expect(abilityGuild.inheritances['swordsman-1']?.stage).toBe(2);
  expect(memberDef(abilityGuild, 'archer-1')?.inheritance).toBeUndefined();
  train(abilityGuild, 5);
  expect(abilityGuild.apprentices['swordsman-1']).toBeUndefined();
  expect(abilityGuild.inheritances['swordsman-1']).toBeUndefined();
  const ability = memberDef(abilityGuild, 'archer-1')?.inheritance?.ability;
  const expectedPct = (30 * INHERITANCE_TUNE.ability.pctOfCap) / 100;
  for (const stat of INHERITANCE_TUNE.ability.stats) expect(ability?.[stat]).toBeCloseTo(expectedPct);

  // The inherited ability adds to the stats but is not part of the equipment cap.
  const plain = memberStats('archer', 10, 1, undefined, 'normal', { atk: 30 });
  const inherited = memberStats('archer', 10, 1, undefined, 'normal', { atk: 30 }, undefined, {
    atk: expectedPct,
  });
  expect(inherited.atk).toBeCloseTo(plain.atk * (1 + expectedPct / 100));

  // Skill: a mastery skill of the teacher becomes available before its rank.
  const skillGuild = hallGuild();
  expect(appointTeacher(skillGuild, 'archer-1')).toBe(true);
  expect(startInheritance(skillGuild, 'archer-1', 'archer-2', 'skill', 'aimedShot')).toBe(true);
  train(skillGuild, 15);
  const learner = memberDef(skillGuild, 'archer-2')!;
  expect(learner.inheritance?.skill).toBe('aimedShot');
  expect(memberMasteryActions(learner, 1)).toContain('aimedShot');
  expect(memberActions(guildParts(skillGuild), learner, 1)).toContain('aimedShot');

  // Condition: the teacher's character condition joins the apprentice's usable conditions.
  const conditionGuild = hallGuild();
  expect(appointTeacher(conditionGuild, 'swordsman-1')).toBe(true);
  expect(startInheritance(conditionGuild, 'swordsman-1', 'mage-1', 'condition')).toBe(true);
  train(conditionGuild, 15);
  const receiver = memberDef(conditionGuild, 'mage-1')!;
  expect(receiver.inheritance?.condition).toBe('lowestHpEnemy');
  expect(memberConditionKinds(receiver)).toContain('lowestHpEnemy');
  expect(memberConditionKinds(receiver)).toContain('frontAlly');
});

test('a teacher teaches at most two apprentices and an apprentice receives at most two inheritances of different kinds', () => {
  expect(INHERITANCE_TUNE.teacherApprentices).toBe(2);
  expect(INHERITANCE_TUNE.apprenticeInheritances).toBe(2);

  const progress = hallGuild(3);
  expect(appointTeacher(progress, 'swordsman-1')).toBe(true);
  expect(appointTeacher(progress, 'archer-1')).toBe(true);
  expect(appointTeacher(progress, 'mage-1')).toBe(true);

  // One teacher, two apprentices in turn, the third refused.
  expect(startInheritance(progress, 'swordsman-1', 'archer-2', 'ability')).toBe(true);
  expect(startInheritance(progress, 'swordsman-1', 'archer-2', 'skill')).toBe(false);
  expect(startInheritance(progress, 'swordsman-1', 'mage-2', 'ability')).toBe(false);
  train(progress, 15);
  expect(startInheritance(progress, 'swordsman-1', 'mage-2', 'condition')).toBe(true);
  train(progress, 15);
  expect(startInheritance(progress, 'swordsman-1', 'swordsman-2', 'ability')).toBe(false);

  // One apprentice, two kinds, then the third kind refused; the same kind twice is refused too.
  expect(startInheritance(progress, 'archer-1', 'archer-2', 'ability')).toBe(false);
  expect(startInheritance(progress, 'mage-1', 'archer-2', 'skill')).toBe(true);
  train(progress, 15);
  expect(startInheritance(progress, 'mage-1', 'archer-2', 'condition')).toBe(false);
  expect(startInheritance(progress, 'mage-1', 'archer-2', 'skill')).toBe(false);
});

test('the second generation receives half the ability, and the personal cap stops at 33', () => {
  const progress = hallGuild(3);
  expect(appointTeacher(progress, 'swordsman-1')).toBe(true);
  expect(startInheritance(progress, 'swordsman-1', 'archer-1', 'ability')).toBe(true);
  train(progress, 15);
  const first = memberDef(progress, 'archer-1')!;
  const firstPct = first.inheritance?.ability?.atk ?? 0;
  expect(firstPct).toBeCloseTo((30 * INHERITANCE_TUNE.ability.pctOfCap) / 100);
  expect(first.growthCap).toBe(31);

  // The raised apprentice becomes the next teacher.
  progress.retired.push('archer-1');
  expect(appointTeacher(progress, 'archer-1')).toBe(true);
  expect(startInheritance(progress, 'archer-1', 'mage-1', 'ability')).toBe(true);
  train(progress, 15);
  const second = memberDef(progress, 'mage-1')!;
  expect(second.inheritance?.ability?.atk).toBeCloseTo(
    ((memberPersonalCapOf(progress, 'archer-1') * INHERITANCE_TUNE.ability.pctOfCap) / 100) * 0.5,
  );
  expect(second.growthCap).toBe(32);

  progress.retired.push('mage-1');
  expect(appointTeacher(progress, 'mage-1')).toBe(true);
  memberDef(progress, 'swordsman-2')!.growthCap = 33;
  expect(startInheritance(progress, 'mage-1', 'swordsman-2', 'condition')).toBe(true);
  train(progress, 15);
  expect(memberDef(progress, 'swordsman-2')?.growthCap).toBe(33);
});

test('an apprentice gains experience while the inheritance advances, and a skill pick must be the teacher’s', () => {
  const progress = hallGuild();
  expect(appointTeacher(progress, 'archer-1')).toBe(true);
  expect(startInheritance(progress, 'archer-1', 'archer-2', 'skill', 'heavyBlow')).toBe(false);
  expect(startInheritance(progress, 'archer-1', 'archer-2', 'skill', 'aimedShot')).toBe(true);
  progress.memberExp['archer-2'] = experienceForLevel(10);
  const before = progress.memberExp['archer-2'] ?? 0;
  train(progress, 1);
  expect(progress.memberExp['archer-2']).toBeGreaterThan(before);
  expect(progress.inheritances['archer-1']).toEqual({ kind: 'skill', pick: 'aimedShot', stage: 0, rounds: 1 });
  expect(memberLevel(progress, 'archer-1')).toBe(30);
  expect(memberRank(progress, 'archer-1')).toBeGreaterThan(1);
});
