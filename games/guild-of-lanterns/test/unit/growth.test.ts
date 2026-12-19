import { expect, test } from 'vitest';
import { ARENA_MATCHES } from '../../src/data/arena.ts';
import { DUNGEON_IDS, DUNGEONS } from '../../src/data/dungeons.ts';
import { ENEMIES } from '../../src/data/enemies.ts';
import { ARENA_MATCH_ENEMY_LEVELS, GROWTH_TUNE } from '../../src/data/growth.ts';
import { LEAGUES, leagueMatchIndexes } from '../../src/data/leagues.ts';
import { ROSTER } from '../../src/data/roster.ts';
import {
  arenaEnemyLevel,
  arenaEnemyLevelForMatch,
  finishArenaMatch,
  memberGrowthKind,
  memberLevel,
  startArenaBattle,
  type GuildProgress,
} from '../../src/logic/arena.ts';
import {
  clampExperience,
  enemyStats,
  experienceForLevel,
  experienceStep,
  growthWeight,
  guildLevelCap,
  levelForExperience,
  levelProgress,
  memberLevelCap,
} from '../../src/logic/growth.ts';
import { runGuildDive } from '../../src/logic/guildDive.ts';
import { memberStats } from '../../src/logic/memberStats.ts';
import { allLeaguesConqueredGuild, freshGuild } from '../fixtures.ts';

const NEVER = { when: { kind: 'never' } } as const;

// The battle's side of the test: every enemy is down and the run is over.
function win(progress: GuildProgress, index: number): ReturnType<typeof finishArenaMatch> {
  const run = startArenaBattle(progress, index, 1);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  return finishArenaMatch(progress, index, run);
}

test('the experience a level asks grows, and the level comes back from it', () => {
  expect(experienceForLevel(1)).toBe(0);
  expect(levelForExperience(0)).toBe(1);
  for (const level of [2, 3, 5, 10, 20, GROWTH_TUNE.maxLevel]) {
    const exp = experienceForLevel(level);
    expect(levelForExperience(exp)).toBe(level);
    expect(levelForExperience(exp - 1)).toBe(level - 1);
    expect(experienceStep(level)).toBeGreaterThan(experienceStep(level - 1));
  }
});

test('a member’s progress names the level it reached and what the next one asks', () => {
  const cap = 10;
  expect(levelProgress(experienceForLevel(4), cap)).toEqual({
    level: 4,
    cap,
    atCap: false,
    into: 0,
    need: experienceStep(4),
  });
  const part = levelProgress(experienceForLevel(4) + 5, cap);
  expect(part.level).toBe(4);
  expect(part.into).toBe(5);
  // A member at the top of its cap has no way further on.
  const top = levelProgress(experienceForLevel(cap), cap);
  expect(top.level).toBe(cap);
  expect(top.atCap).toBe(true);
  expect(levelProgress(experienceForLevel(cap) + 500, cap).into).toBe(top.need);
});

test('a conquered league raises the guild cap, and a member holds to it', () => {
  for (let conquered = 0; conquered < GROWTH_TUNE.guildLevelCap.length; conquered++) {
    expect(guildLevelCap(conquered)).toBe(GROWTH_TUNE.guildLevelCap[conquered]);
  }
  expect(guildLevelCap(GROWTH_TUNE.guildLevelCap.length + 3)).toBe(GROWTH_TUNE.maxLevel);
  // The first members start at the first cap, and the personal cap leaves them the deepest one.
  expect(memberLevelCap(0, 'swordsman-1')).toBe(GROWTH_TUNE.guildLevelCap[0]);
  expect(memberLevelCap(GROWTH_TUNE.guildLevelCap.length - 1, 'swordsman-1')).toBe(GROWTH_TUNE.maxLevel);
  // Experience at the deepest cap stays capped by the guild's own.
  const raised = clampExperience(experienceForLevel(GROWTH_TUNE.maxLevel), guildLevelCap(0));
  expect(levelForExperience(raised)).toBe(guildLevelCap(0));
});

test('each dungeon’s floors climb from two levels below it to one above', () => {
  for (const id of DUNGEON_IDS) {
    const dungeon = DUNGEONS[id];
    expect(dungeon.floorLevels).toHaveLength(dungeon.floors.length);
    expect(dungeon.floorLevels[0]).toBe(dungeon.level - 2);
    expect(dungeon.floorLevels[dungeon.floorLevels.length - 1]).toBe(dungeon.level + 1);
    for (let at = 1; at < dungeon.floorLevels.length; at++) {
      expect(dungeon.floorLevels[at]).toBeGreaterThanOrEqual(dungeon.floorLevels[at - 1]!);
    }
  }
  expect(DUNGEONS.forest.floorLevels).toEqual([3, 3, 4, 5, 6]);
});

test('a conquest raises the cap and brings its member at the cap before it', () => {
  const progress = freshGuild();
  expect(memberLevel(progress, 'swordsman-1')).toBe(guildLevelCap(0));

  for (const index of leagueMatchIndexes(LEAGUES[0]!)) win(progress, index);

  expect(progress.conquered).toEqual(['novice']);
  expect(guildLevelCap(progress.conquered.length)).toBe(10);
  // The member the conquest brought joins at the level the guild had before it.
  expect(progress.roster).toContain('cleric-1');
  expect(memberLevel(progress, 'cleric-1')).toBe(guildLevelCap(0));
  expect(memberLevel(progress, 'swordsman-1')).toBe(guildLevelCap(0));
});

test('an early member grows faster at low levels and a late one at high levels', () => {
  expect(growthWeight('early', 5)).toBeGreaterThan(growthWeight('normal', 5));
  expect(growthWeight('late', 5)).toBeLessThan(growthWeight('normal', 5));
  expect(growthWeight('early', 25)).toBeLessThan(growthWeight('normal', 25));
  expect(growthWeight('late', 25)).toBeGreaterThan(growthWeight('normal', 25));

  const early = memberStats('swordsman', 5, 1, undefined, 'early');
  const late = memberStats('swordsman', 5, 1, undefined, 'late');
  expect(early.maxHp).toBeGreaterThan(late.maxHp);
  expect(early.atk).toBeGreaterThan(late.atk);
  // The roster's own table carries a pace for every member.
  for (const member of Object.values(ROSTER)) expect(memberGrowthKind(member.id)).toBeTruthy();
});

test('at the deepest level a late member is ten percent above normal and an early one ten below', () => {
  const level = GROWTH_TUNE.maxLevel;
  for (const classKind of ['swordsman', 'archer', 'mage', 'cleric'] as const) {
    const normal = memberStats(classKind, level, 1, undefined, 'normal');
    const early = memberStats(classKind, level, 1, undefined, 'early');
    const late = memberStats(classKind, level, 1, undefined, 'late');
    for (const key of ['maxHp', 'atk', 'def', 'speed'] as const) {
      expect(late[key], `${classKind}.${key}`).toBeCloseTo(normal[key] * 1.1, 0);
      expect(early[key], `${classKind}.${key}`).toBeCloseTo(normal[key] * 0.9, 0);
    }
  }
});

test('a dive pays no experience to a member already at its cap', () => {
  const progress = allLeaguesConqueredGuild();
  const ids = ['swordsman-1', 'archer-1', 'mage-1', 'cleric-1'];
  const cap = memberLevelCap(progress.conquered.length, ids[0]!);
  for (const id of ids) progress.memberExp[id] = experienceForLevel(cap);
  const before = ids.map(id => progress.memberExp[id]);

  const result = runGuildDive(progress, {
    dungeon: 'forest',
    seed: 0,
    members: ids,
    retreat: [NEVER, { when: { kind: 'reachedFloor', floor: 1 } }],
  });

  expect(result).not.toBeNull();
  expect(result!.end).toBe('return');
  expect(result!.depth).toBe(1);
  expect(ids.map(id => progress.memberExp[id])).toEqual(before);
});

test('the arena sends each member at its own level and the enemies at the match level', () => {
  const progress = freshGuild();
  const index = 4; // the horde league's second match
  expect(ARENA_MATCHES[index]?.id).toBe('horde');
  expect(arenaEnemyLevel(index)).toBe(9);

  const run = startArenaBattle(progress, index, 1);
  const member = ROSTER['swordsman-1']!;
  expect(run.allies[0]?.maxHp).toBe(
    memberStats(member.classKind, memberLevel(progress, member.id), 1, undefined, memberGrowthKind(member.id)).maxHp,
  );

  const def = ENEMIES[run.enemies[0]!.enemyKind!];
  expect(run.enemies[0]?.maxHp).toBe(enemyStats(def, 9).hp);
  // The first match fights at the table's own level, which leaves its values as written.
  expect(arenaEnemyLevel(0)).toBe(3);
  expect(enemyStats(def, 3).hp).toBe(def.hp);
});

test('the tuned matches carry their own enemy levels and the opening matches stay as they were', () => {
  expect(ARENA_MATCH_ENEMY_LEVELS).toEqual({ cryptDeep: 17, last: 19, wornDown: 17, flood: 20 });
  for (const [id, level] of Object.entries(ARENA_MATCH_ENEMY_LEVELS)) {
    expect(arenaEnemyLevelForMatch(id)).toBe(level);
  }
  const opening = { yard: 3, sky: 4, healers: 5, swarm: 8, horde: 9 };
  for (const [id, level] of Object.entries(opening)) {
    expect(arenaEnemyLevelForMatch(id)).toBe(level);
  }
  expect(arenaEnemyLevelForMatch('gale')).toBe(10);
  expect(arenaEnemyLevelForMatch('stormDeep')).toBe(14);
  expect(arenaEnemyLevelForMatch('flood')).toBe(20);
});

test('the tuned gale and flood line-ups are in the arena table', () => {
  const lineup = (id: string): string[] =>
    (ARENA_MATCHES.find(match => match.id === id)?.enemies ?? []).map(enemy => `${enemy.kind}:${enemy.row}`);
  expect(lineup('gale')).toEqual(['revenant:front', 'storm:front', 'sniper:back', 'harpy:back']);
  expect(lineup('flood')).toEqual([
    'golem:front',
    'wolf:front',
    'wolf:front',
    'wolf:front',
    'shaman:back',
    'shaman:back',
    'shaman:back',
  ]);
});
