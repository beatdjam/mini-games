import { expect, test } from 'vitest';
import { pct, t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { ARENA_MATCHES, type ArenaPart } from '../../src/data/arena.ts';
import { BOSSES } from '../../src/data/bosses.ts';
import { LEAGUES } from '../../src/data/leagues.ts';
import { MASTERY_TUNE } from '../../src/data/tune.ts';
import type { BattleResult } from '../../src/logic/battle.ts';
import { rescueCost, startArenaBattle } from '../../src/logic/arena.ts';
import { createGuildDive, settleGuildDive } from '../../src/logic/guildDive.ts';
import { experienceForLevel, guildLevelCap } from '../../src/logic/growth.ts';
import type { DiveFloor, DiveResult } from '../../src/logic/dive.ts';
import { finishArenaMatch } from '../../src/logic/arena.ts';
import { battleResult } from '../../src/logic/battle.ts';
import {
  noviceLastMatchGuild,
  freshGuild,
  hordeConqueredGuild,
  hordeLastMatchGuild,
  noviceConqueredBeforeBossGuild,
  noviceConqueredGuild,
} from '../fixtures.ts';
import { diveFloorRows, diveResultModel, guildDiveResultModel } from '../../src/ui/result/diveModel.ts';
import { arenaResultModel, battleResultModel, type ArenaResultInput } from '../../src/ui/result/battleModel.ts';
import { rewardModel } from '../../src/ui/result/rewardModel.ts';
import { resultReportModel } from '../../src/ui/result/reportModel.ts';
import { arenaActionsModel } from '../../src/ui/result/nextModel.ts';

const winResult: BattleResult = {
  outcome: 'win',
  sec: 12.34,
  steps: 617,
  allyHpRatio: 0.5,
  enemyHpRatio: 0,
  firstFallen: null,
  unusedRules: [],
  remainingEnemies: [],
  flyingBlocked: false,
};

// A battle whose enemies are all down, as the arena settles a win.
function wonRun(progress: ReturnType<typeof freshGuild>, index: number) {
  const run = startArenaBattle(progress, index, 1);
  for (const enemy of run.enemies) {
    enemy.hp = 0;
    enemy.alive = false;
  }
  run.done = true;
  return run;
}

function floor(n: number, hpRatio: number): DiveFloor {
  return {
    floor: n,
    encounter: 'sky',
    outcome: 'win',
    hpRatio,
    allyHp: [],
    retreat: null,
    end: null,
    firstFallen: null,
    unusedRules: [],
  };
}

test('the battle result names the outcome, the encounter, the time and both sides’ HP', () => {
  const model = battleResultModel(winResult, 'field');
  expect(model.headline).toEqual({ text: t('result.win'), tone: 'win' });
  expect(model.match).toBe(t('encounter.field'));
  expect(model.facts).toEqual([t('result.time', { sec: '12.3' }), t('result.hp', { ally: pct(0.5), enemy: pct(0) })]);
});

test('a won match shows each member’s experience band and the money it gained, and a replay shows no money', () => {
  const progress = freshGuild();
  const run = wonRun(progress, 0);
  const settle = finishArenaMatch(progress, 0, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: ARENA_MATCHES[1] ?? null,
    opponentCount: 3,
  });
  expect(model.gains).not.toBeNull();
  expect(model.gains!.exp.map(row => row.id)).toEqual(progress.arenaParty.members);
  expect(model.gains!.exp.map(row => row.level)).toEqual(progress.arenaParty.members.map(() => t('guild.capReached')));
  expect(model.gains!.exp.every(row => row.capped)).toBe(true);
  expect(model.gains!.money).toBe(t('result.moneyGain', { n: settle.moneyGained }));
  expect(model.gains!.materials).toBeNull();

  const replayRun = wonRun(progress, 0);
  const replay = finishArenaMatch(progress, 0, replayRun);
  const replayModel = arenaResultModel({
    arena: progress,
    result: battleResult(replayRun),
    settle: replay,
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: ARENA_MATCHES[1] ?? null,
    opponentCount: 3,
  });
  expect(replayModel.gains).not.toBeNull();
  expect(replayModel.gains!.money).toBeNull();
});

test('a won match shows the money before and after and the remaining goal reduced by one match', () => {
  const progress = freshGuild();
  const before = progress.money;
  const run = wonRun(progress, 0);
  const settle = finishArenaMatch(progress, 0, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: ARENA_MATCHES[1] ?? null,
    opponentCount: 3,
  });
  expect(model.progress.money).toBe(t('result.moneyChange', { before, after: before + settle.moneyGained }));
  expect(model.progress.goal).toBe(t('result.goalLeagueMove', { league: t('league.novice'), before: 3, after: 2 }));
});

test('a won match that conquers the novice league moves the next goal to the forest lord gate', () => {
  const progress = noviceLastMatchGuild();
  const run = wonRun(progress, 2);
  const settle = finishArenaMatch(progress, 2, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[2] ?? null,
    nextMatch: null,
    opponentCount: 4,
  });
  expect(model.progress.goal).toBe(
    t('result.goalMove', {
      before: t('home.goalLeague', { league: t('league.novice'), n: 1 }),
      after: t('home.goalBossGate', { boss: t('enemy.forestLord'), league: t('league.horde.short') }),
    }),
  );
});

test('a lost match shows the money unchanged and the next goal unchanged', () => {
  const progress = freshGuild();
  const run = startArenaBattle(progress, 0, 1);
  for (const ally of run.allies) {
    ally.hp = 0;
    ally.alive = false;
  }
  run.done = true;
  const settle = finishArenaMatch(progress, 0, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: null,
    opponentCount: 3,
  });
  expect(settle.won).toBe(false);
  expect(model.progress.money).toBe(t('result.moneyChange', { before: progress.money, after: progress.money }));
  expect(model.progress.goal).toBe(
    t('result.goalUnchanged', { goal: t('home.goalLeague', { league: t('league.novice'), n: 3 }) }),
  );
});

test('a guild dive result shows the money before and after the dive reward', () => {
  const progress = noviceConqueredGuild();
  progress.money = 50;
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members: progress.arenaParty.members.slice(0, 3),
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'clear';
  dive!.depth = 2;
  dive!.exp = 60;
  dive!.money = 12;
  dive!.materials = 4;
  settleGuildDive(progress, dive!);
  const model = guildDiveResultModel(progress, dive!);
  expect(progress.money).toBe(62);
  expect(model.progress.money).toBe(t('result.moneyChange', { before: 50, after: 62 }));
});

test('the win result names a level raised and shows materials only when they increased', () => {
  const progress = noviceConqueredGuild();
  const run = wonRun(progress, 3);
  const settle = finishArenaMatch(progress, 3, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle: {
      ...settle,
      moneyGained: 0,
      materialsGained: 3,
      expChanges: [{ id: 'swordsman-1', before: experienceForLevel(5), after: experienceForLevel(6) }],
    },
    match: ARENA_MATCHES[3] ?? null,
    nextMatch: ARENA_MATCHES[4] ?? null,
    opponentCount: 6,
  });
  expect(model.gains!.exp).toHaveLength(1);
  expect(model.gains!.exp[0]?.level).toBe(t('guild.levelUp', { before: 5, after: 6 }));
  expect(model.gains!.exp[0]?.capped).toBe(false);
  expect(model.gains!.exp[0]?.gained).toBe(experienceForLevel(6) - experienceForLevel(5));
  expect(model.gains!.money).toBeNull();
  expect(model.gains!.materials).toBe(t('result.materialsGain', { n: 3 }));
});

test('a won match also shows an apprentice whose lesson added experience', () => {
  const progress = hordeConqueredGuild();
  progress.teachers = ['cleric-1'];
  progress.apprentices = { 'cleric-1': 'archer-2' };
  const before = progress.memberExp['archer-2'] ?? 0;
  const run = wonRun(progress, 3);
  const settle = finishArenaMatch(progress, 3, run);
  const change = settle.expChanges.find(item => item.id === 'archer-2');
  expect(change).toBeDefined();
  expect(change!.after).toBeGreaterThan(before);

  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[3] ?? null,
    nextMatch: null,
    opponentCount: 6,
  });
  const row = model.gains!.exp.find(item => item.id === 'archer-2');
  expect(row).toBeDefined();
  expect(row!.gained).toBe(change!.after - before);
  expect(row!.afterRatio).toBeGreaterThan(row!.beforeRatio);
});

test('a lost match shows the first fallen ally and each row that never moved, and points Rebuild at the first member', () => {
  const progress = freshGuild();
  const run = wonRun(progress, 0);
  const settle = finishArenaMatch(progress, 0, run);
  const lose: BattleResult = {
    ...winResult,
    outcome: 'lose',
    allyHpRatio: 0,
    enemyHpRatio: 0.4,
    firstFallen: { id: 'mage-2', row: 'back', at: 3 },
    unusedRules: [
      { id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] },
      { id: 'cleric-0', rules: [{ row: 2, text: 'いちばん近い敵 → 攻撃' }] },
    ],
    remainingEnemies: [{ kind: 'harpy', count: 2, traits: ['flying'] }],
  };
  const model = arenaResultModel({
    arena: progress,
    result: lose,
    settle: { ...settle, won: false, advanced: false, moneyGained: 0 },
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: null,
    opponentCount: 3,
  });
  expect(model.report).toEqual({
    firstFallen: t('result.firstFallen', { className: t('class.mage'), row: t('row.back') }),
    remainingEnemies: t('result.remainingEnemies', {
      enemies: t('result.remainingEnemyTraits', {
        name: t('enemy.harpy'),
        n: 2,
        traits: t('trait.flying'),
      }),
    }),
    unusedRules: [
      t('result.unusedRule', { className: t('class.archer'), row: 1 }),
      t('result.unusedRule', { className: t('class.cleric'), row: 2 }),
    ],
    unusedMemberIndex: 1,
  });
  expect(model.report?.remainingEnemies).toBe('残った敵: 鳥 2体（飛ぶ）');
  expect(resultReportModel({ firstFallen: null, unusedRules: [] })).toBeNull();
  expect(
    resultReportModel({
      firstFallen: { id: 'scout-1-2', row: 'front', at: 1 },
      unusedRules: [{ id: 'scout-1-2', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
    }),
  ).toEqual({
    firstFallen: t('result.firstFallenPlain', { row: t('row.front') }),
    remainingEnemies: null,
    unusedRules: [t('result.unusedRulePlain', { row: 1 })],
    unusedMemberIndex: null,
  });
});

test('a lost match shows no gain rows', () => {
  const progress = freshGuild();
  const run = wonRun(progress, 0);
  const settle = finishArenaMatch(progress, 0, run);
  const lose: BattleResult = { ...winResult, outcome: 'lose', allyHpRatio: 0, enemyHpRatio: 0.4 };
  const model = arenaResultModel({
    arena: progress,
    result: lose,
    settle: { ...settle, won: false, advanced: false, moneyGained: 0 },
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: null,
    opponentCount: 3,
  });
  expect(model.gains).toBeNull();
});

test('a won league match leads on to the next match without a replay note', () => {
  const progress = freshGuild();
  const run = wonRun(progress, 0);
  const result = battleResult(run);
  const settle = finishArenaMatch(progress, 0, run);
  const input: ArenaResultInput = {
    arena: progress,
    result,
    settle,
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: ARENA_MATCHES[1] ?? null,
    opponentCount: 3,
  };
  const model = arenaResultModel(input);
  expect(model.headline).toEqual({ text: t('result.win'), tone: 'win' });
  expect(model.match).toBe(t('arena.match.yard'));
  expect(model.facts).toContain(t('arena.nextMatch', { match: t('arena.match.sky') }));
  expect(model.conquest).toBeNull();
  expect(model.reward).toBeNull();
  expect(settle.advanced).toBe(true);
  expect(model.notes).toEqual([]);
  expect(model.actions).toEqual({ visible: ['glAgain', 'glNext'], primary: 'glNext' });
  expect(model.next).toEqual({ kind: 'home', label: t('result.goHome'), target: { kind: 'home' } });
  expect(model.trial).toBeNull();
  expect(model.jingle).toBe('win');
});

test('winning a match a second time says it is a replay, and a match without a reward adds no reward line', () => {
  const progress = freshGuild();
  finishArenaMatch(progress, 0, wonRun(progress, 0));
  const run = wonRun(progress, 0);
  const settle = finishArenaMatch(progress, 0, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: ARENA_MATCHES[1] ?? null,
    opponentCount: 3,
  });
  expect(settle.won).toBe(true);
  expect(settle.advanced).toBe(false);
  expect(model.notes).toEqual([t('arena.replayWon')]);
  expect(model.reward).toBeNull();
});

test('a replay of a match that carries a reward also says the reward was taken', () => {
  const progress = hordeConqueredGuild();
  const run = wonRun(progress, 3);
  const settle = finishArenaMatch(progress, 3, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[3] ?? null,
    nextMatch: ARENA_MATCHES[7] ?? null,
    opponentCount: 6,
  });
  expect(settle.advanced).toBe(false);
  expect(model.notes).toEqual([t('arena.replayWon'), t('arena.replayRewardTaken')]);
});

test('the conquest names the member, the seat and each skill the new rank opened', () => {
  const progress = noviceLastMatchGuild();
  const run = wonRun(progress, 2);
  const settle = finishArenaMatch(progress, 2, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[2] ?? null,
    nextMatch: ARENA_MATCHES[3] ?? null,
    opponentCount: 4,
  });
  expect(settle.conquered.map(league => league.id)).toEqual(['novice']);
  expect(model.conquest).not.toBeNull();
  expect(model.conquest!.title).toBe(t('guild.conquest.title'));
  expect(model.conquest!.members.map(member => member.name)).toContain(t('member.cleric-1'));
  expect(model.conquest!.seats).toBe(t('guild.conquest.seats', { n: 1 }));
  expect(model.conquest!.capLine).toBe(t('guild.capRise', { before: 5, after: 10 }));
  // The stat gain all get is one line, and the learned skills share one line, with the member's name before each skill.
  expect(model.conquest!.unlockLines).toHaveLength(2);
  expect(model.conquest!.unlockLines[0]).toBe(
    `${t('guild.conquest.all')}: ${t('guild.conquest.stat', { pct: Math.round(MASTERY_TUNE.statPerRank * 100) })}`,
  );
  expect(model.conquest!.unlockLines[1]).toBe(
    t('guild.conquest.newSkills', {
      list: [
        [t('member.swordsman-1'), t('action.trip')],
        [t('member.swordsman-2'), t('action.trip')],
        [t('member.archer-1'), t('action.doubleShot')],
        [t('member.mage-1'), t('action.waterAttack')],
        [t('member.cleric-1'), t('action.purify')],
      ]
        .map(([name, action]) => t('guild.conquest.learned', { name, action }))
        .join(t('guild.conquest.skillSep')),
    }),
  );
  expect(model.notes).toContain(t('guild.conqueredLine', { league: t('league.novice') }));
  expect(model.actions).toEqual({ visible: ['glGuildReturn'], primary: 'glGuildReturn' });
  // The conquest sends the second button to the dungeons, without choosing one for the guild.
  expect(model.next).toEqual({
    kind: 'dungeons',
    label: t('result.goDungeons'),
    target: { kind: 'dungeons' },
  });
  expect(model.jingle).toBe('conquest');
});

test('a conquest that raises every member’s slots and stats shows those gains in one all line', () => {
  const progress = hordeLastMatchGuild();
  const run = wonRun(progress, 6);
  const settle = finishArenaMatch(progress, 6, run);
  const model = arenaResultModel({
    arena: progress,
    result: battleResult(run),
    settle,
    match: ARENA_MATCHES[6] ?? null,
    nextMatch: ARENA_MATCHES[7] ?? null,
    opponentCount: 4,
  });
  expect(settle.conquered.map(league => league.id)).toEqual(['horde']);
  expect(model.conquest).not.toBeNull();
  const lines = model.conquest!.unlockLines;
  expect(lines).toHaveLength(2);
  expect(lines[0]).toBe(
    t('guild.conquest.unlock', {
      name: t('guild.conquest.all'),
      text: [
        t('guild.conquest.slotsGain', { n: 1 }),
        t('guild.conquest.stat', { pct: Math.round(MASTERY_TUNE.statPerRank * 100) }),
      ].join(t('guild.conquest.sep')),
    }),
  );
  expect(lines[1]).toContain(t('guild.conquest.newSkills', { list: '' }));
  expect(lines.some(line => line.startsWith(`${t('member.swordsman-1')}:`))).toBe(false);
});

test('a loss makes Rebuild the main button and leaves the next match out', () => {
  const lose: BattleResult = { ...winResult, outcome: 'lose', allyHpRatio: 0, enemyHpRatio: 0.4 };
  const progress = freshGuild();
  const run = wonRun(progress, 0);
  const settle = finishArenaMatch(progress, 0, run);
  const model = arenaResultModel({
    arena: progress,
    result: lose,
    settle: { ...settle, won: false, advanced: false },
    match: ARENA_MATCHES[0] ?? null,
    nextMatch: null,
    opponentCount: 3,
  });
  expect(model.notes).toEqual([t('arena.loseHint')]);
  expect(model.actions).toEqual({ visible: ['glAgain', 'glRebuild'], primary: 'glRebuild' });
  expect(model.trial).toBe(t('arena.trialRate'));
  expect(model.jingle).toBe('lose');
});

test('the action model shows the guild after a conquest even when a match is open', () => {
  const progress = freshGuild();
  const run = wonRun(progress, 0);
  const settle = { ...finishArenaMatch(progress, 0, run), conquered: [LEAGUES[0]!] };
  expect(arenaActionsModel(settle, true)).toEqual({ visible: ['glGuildReturn'], primary: 'glGuildReturn' });
});

test('the reward rows name each part, what it does and one rule that uses it', () => {
  const parts = ARENA_MATCHES[3]?.reward ?? [];
  const model = rewardModel(parts, 6);
  expect(model.title).toBe(t('arena.reveal.title'));
  expect(model.parts.map(part => part.kind)).toEqual([t('arena.partKind.slots'), t('arena.partKind.seats')]);
  expect(model.parts.map(part => part.name)).toEqual([t('arena.part.slot', { n: 3 }), t('arena.part.seat', { n: 1 })]);
  expect(model.parts.map(part => part.description)).toEqual([null, null]);
  expect(model.parts[0]?.example).toBe(
    t('arena.reveal.example', {
      className: t('class.archer'),
      when: t('condition.flyingEnemy'),
      then: t('action.attack'),
    }),
  );
  expect(model.parts.map(part => part.index)).toEqual([0, 1]);
});

test('a condition part’s row also says what the condition does', () => {
  const part: ArenaPart = {
    kind: 'condition',
    condition: 'flyingEnemy',
    example: { classKind: 'archer', condition: 'flyingEnemy', action: 'attack' },
  };
  const model = rewardModel([part], 4);
  expect(model.parts[0]?.kind).toBe(t('arena.partKind.condition'));
  expect(model.parts[0]?.name).toBe(t('condition.flyingEnemy'));
  expect(model.parts[0]?.description).toBeTruthy();
});

test('a floor row keeps its label, its HP number and a bar held between 0 and 100%', () => {
  const rows = diveFloorRows([floor(1, 0.5), floor(2, 1.2)]);
  expect(rows[0]).toEqual({ label: t('dive.floorRow', { n: 1, name: t('encounter.sky') }), hp: '50%', width: '50%' });
  expect(rows[1]?.hp).toBe('120%');
  expect(rows[1]?.width).toBe('100%');
});

test('the trial dive’s result shows the depth and reward, and Again leads on', () => {
  const result: DiveResult = {
    end: 'clear',
    depth: 3,
    exp: 30,
    money: 12,
    materials: 4,
    hpRatio: 0.5,
    floors: [floor(1, 0.8), floor(2, 0.5)],
    unusedRules: [],
  };
  const model = diveResultModel(result, 'forest');
  expect(model.headline).toEqual({ text: t('dive.end.clear'), tone: 'win' });
  expect(model.match).toBe(t('dungeon.forest'));
  expect(model.facts).toEqual([t('dive.depth', { n: 3 }), t('dive.reward', { exp: 30, money: 12 })]);
  expect(model.floorsTitle).toBe(t('dive.floorsTitle'));
  expect(model.floors).toHaveLength(2);
  expect(model.actions).toEqual({ visible: ['glAgain', 'glRebuild'], primary: 'glAgain' });
  expect(model.jingle).toBe('win');
});

test('the dive result names the level a member raised to and the cap word at the top', () => {
  const progress = noviceConqueredGuild();
  const ids = progress.arenaParty.members.slice(0, 3);
  const dive = createGuildDive(progress, { dungeon: 'forest', seed: 7, members: ids, retreat: [] });
  expect(dive).not.toBeNull();
  dive!.end = 'clear';
  dive!.depth = 1;
  dive!.exp = 10;
  dive!.money = 6;
  progress.memberExp[ids[0]!] = experienceForLevel(6);
  progress.memberExp[ids[1]!] = experienceForLevel(10);
  progress.memberExp[ids[2]!] = experienceForLevel(6);
  dive!.levelsBefore = { [ids[0]!]: 5, [ids[1]!]: 10, [ids[2]!]: 6 };
  dive!.expShares = { [ids[0]!]: 10, [ids[1]!]: 0, [ids[2]!]: 10 };
  const model = guildDiveResultModel(progress, dive!);
  expect(model.expShares.map(share => share.level)).toEqual([
    t('guild.levelUp', { before: 5, after: 6 }),
    t('guild.capReached'),
    null,
  ]);
  expect(model.expShares[1]?.capped).toBe(true);
});

test('the guild dive pays each member the same experience and names the stranded floor after a wipe', () => {
  const progress = noviceConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members: progress.arenaParty.members.slice(0, 3),
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'clear';
  dive!.depth = 2;
  dive!.exp = 90;
  dive!.money = 12;
  dive!.materials = 4;
  dive!.records = [floor(1, 0.8), floor(2, 0.4)];
  dive!.expShares = Object.fromEntries(dive!.members.map(member => [member.id, 30]));
  const model = guildDiveResultModel(progress, dive!);
  expect(model.facts).toEqual([t('dive.depth', { n: 2 }), t('dive.money', { n: 12 }), t('dive.materials', { n: 4 })]);
  expect(model.expTitle).toBe(t('dive.expTitle'));
  expect(model.expShares.map(share => share.exp)).toEqual([30, 30, 30]);
  expect(model.expShares.map(share => share.name)).toEqual(dive!.members.map(member => `${t(`member.${member.id}`)} `));
  expect(model.stranded).toBeNull();
  expect(model.actions).toEqual({ visible: ['glGuildReturn'], primary: 'glGuildReturn' });
  // Members still below the cap and no wipe: the second button is the plain way home.
  expect(model.next).toEqual({ kind: 'home', label: t('result.goHome'), target: { kind: 'home' } });

  dive!.end = 'wipe';
  dive!.floorIndex = 1;
  dive!.exp = 0;
  dive!.expShares = {};
  dive!.money = 0;
  dive!.materials = 0;
  const wiped = guildDiveResultModel(progress, dive!);
  expect(wiped.expTitle).toBeNull();
  expect(wiped.stranded).toBe(
    t('dive.strandedNote', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 2 }),
    }),
  );
  expect(wiped.actions).toEqual({ visible: ['glGuildReturn'], primary: 'glGuildReturn' });
});

test('a wiped dive result shows the first fallen ally of the wipe floor and the rows unused on every floor', () => {
  const progress = noviceConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members: progress.arenaParty.members.slice(0, 3),
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'wipe';
  dive!.records = [
    {
      ...floor(1, 0),
      outcome: 'lose',
      end: 'wipe',
      firstFallen: { id: 'mage-1', row: 'back', at: 4 },
      unusedRules: [{ id: 'archer-1', rules: [{ row: 1, text: '飛んでいる敵 → 攻撃' }] }],
    },
  ];
  const model = guildDiveResultModel(progress, dive!);
  expect(model.report).toEqual({
    firstFallen: t('result.firstFallen', { className: t('class.mage'), row: t('row.back') }),
    remainingEnemies: null,
    unusedRules: [t('result.unusedRule', { className: t('class.archer'), row: 1 })],
    unusedMemberIndex: 1,
  });

  const trial = diveResultModel(
    {
      end: 'wipe',
      depth: 0,
      exp: 0,
      money: 0,
      materials: 0,
      hpRatio: 0,
      floors: [
        {
          ...floor(1, 0),
          outcome: 'lose',
          end: 'wipe',
          firstFallen: { id: 'archer-2', row: 'front', at: 2 },
          unusedRules: [],
        },
      ],
      unusedRules: [],
    },
    'forest',
  );
  expect(trial.report?.firstFallen).toBe(
    t('result.firstFallen', { className: t('class.archer'), row: t('row.front') }),
  );
  expect(trial.report?.unusedRules).toEqual([]);
});

test('a guild dive result shows the first boss defeat and its first reward when the dive records one', () => {
  const progress = noviceConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members: progress.arenaParty.members.slice(0, 3),
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'clear';
  dive!.depth = 5;
  expect(guildDiveResultModel(progress, dive!).boss).toBeNull();

  dive!.firstBoss = 'forestLord';
  const model = guildDiveResultModel(progress, dive!);
  expect(model.boss).toEqual({
    title: t('boss.defeated', { name: t('enemy.forestLord') }),
    reward: t('boss.firstReward', {
      money: BOSSES.forestLord.first.money,
      materials: BOSSES.forestLord.first.materials,
    }),
    unlock: t('boss.leagueUnlocked', { league: t('league.horde') }),
  });
});

test('a guild dive with everyone at the cap at a boss gate leads on to the forest departure', () => {
  const progress = noviceConqueredBeforeBossGuild();
  const cap = guildLevelCap(progress.conquered.length);
  for (const id of progress.arenaParty.members) progress.memberExp[id] = experienceForLevel(cap);
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members: progress.arenaParty.members.slice(0, 3),
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'clear';
  dive!.depth = 1;
  const model = guildDiveResultModel(progress, dive!);
  expect(model.next).toEqual({
    kind: 'match',
    label: t('home.goDungeon', { dungeon: t('dungeon.forest') }),
    target: { kind: 'dungeon', dungeon: 'forest' },
  });
});

test('a guild dive with everyone at the cap leads on to the next match', () => {
  const progress = noviceConqueredGuild();
  const cap = guildLevelCap(progress.conquered.length);
  for (const id of progress.arenaParty.members) progress.memberExp[id] = experienceForLevel(cap);
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members: progress.arenaParty.members.slice(0, 3),
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'clear';
  dive!.depth = 1;
  const model = guildDiveResultModel(progress, dive!);
  // The next match is the first match of the league the novice conquest opened.
  expect(model.next).toEqual({
    kind: 'match',
    label: t('battle.next'),
    target: { kind: 'match', league: 'horde', match: 3 },
  });
});

test('a wiped guild dive sends the second button to the rescue', () => {
  const progress = noviceConqueredGuild();
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members: progress.arenaParty.members.slice(0, 3),
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'wipe';
  dive!.floorIndex = 1;
  for (const member of dive!.members) progress.stranded[member.id] = { dungeon: 'forest', floor: 2, left: 2 };
  const model = guildDiveResultModel(progress, dive!);
  expect(model.next).toMatchObject({
    kind: 'rescue',
    label: t('guild.rescueOrderGo', { n: rescueCost('forest', 2, 3) }),
    target: { kind: 'reception' },
  });
  expect(model.next.actions).toEqual([
    {
      kind: 'rescueSelf',
      label: t('guild.rescueSelfGo'),
      target: { kind: 'dungeon', dungeon: 'forest', rescueFloor: 2 },
      disabled: false,
      reason: null,
    },
    {
      kind: 'rescue',
      label: t('guild.rescueOrderGo', { n: rescueCost('forest', 2, 3) }),
      target: { kind: 'reception' },
      disabled: false,
      reason: null,
    },
  ]);
});

test('a wiped guild dive with nobody left to send cannot go by itself, and says why', () => {
  const progress = noviceConqueredGuild();
  const members = ['swordsman-1', 'archer-1', 'mage-1'];
  progress.roster = members;
  progress.arenaParty.members = members;
  const dive = createGuildDive(progress, {
    dungeon: 'forest',
    seed: 7,
    members,
    retreat: [],
  });
  expect(dive).not.toBeNull();
  dive!.end = 'wipe';
  dive!.floorIndex = 1;
  for (const member of dive!.members) progress.stranded[member.id] = { dungeon: 'forest', floor: 2, left: 2 };
  const model = guildDiveResultModel(progress, dive!);
  const self = model.next.actions!.find(action => action.kind === 'rescueSelf')!;
  expect(self.disabled).toBe(true);
  expect(self.reason).toBe(t('reason.noRescueMembers'));
  expect(model.next.disabled).toBe(false);
});
