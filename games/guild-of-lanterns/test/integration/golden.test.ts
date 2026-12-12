// The golden replays: a few battles with fixed seeds, run without a page, and their results written into the tables
// below. A refactor of the battle, the arena or the dive has to keep these rows the same. The tables are provisional
// (仮): they pin today's rules, not a balanced target.
import { expect, test } from 'vitest';
import { GAMBITS, type LogicId } from '../../src/data/gambits.ts';
import type { EncounterId } from '../../src/data/types.ts';
import { battleResult, createBattle, stepBattle, type BattleOutcome, type BattleRun } from '../../src/logic/battle.ts';
import { deployedMembers, startArenaBattle } from '../../src/logic/arena.ts';
import {
  createGuildDive,
  finishGuildDiveFloor,
  guildDiveResult,
  startGuildDiveBattle,
} from '../../src/logic/guildDive.ts';
import type { DiveEnd } from '../../src/logic/dive.ts';
import { allLeaguesConqueredGuild, castingGuild, freshGuild, noviceConqueredGuild } from '../fixtures.ts';

// One battle's summary. The order is the action kinds in the order they happened, with ties written as one run
// (for example "attack×4 > enemyAttack×2"); it catches a change in the order the battle draws its random values.
interface BattleDigest {
  outcome: BattleOutcome;
  sec: number;
  allyHp: number;
  enemyHp: number;
  events: number;
  order: string;
}

// One dive's summary, with the same battle summary for each floor it fought.
interface DiveDigest {
  end: DiveEnd;
  depth: number;
  exp: number;
  money: number;
  hp: number;
  floors: BattleDigest[];
}

const TRIAL_RUNS = [
  { encounter: 'field', level: 1, logic: 'naive', seed: 0 },
  { encounter: 'mixed', level: 3, logic: 'jack', seed: 21 },
  { encounter: 'gale', level: 5, logic: 'elements', seed: 42 },
] as const satisfies readonly { encounter: EncounterId; level: number; logic: LogicId; seed: number }[];

const ARENA_RUNS = [
  { guild: 'fresh', index: 0, seed: 0 },
  { guild: 'novice', index: 3, seed: 7 },
  { guild: 'casting', index: 0, seed: 1 },
] as const;

const DIVE_RUNS = [
  { guild: 'novice', seed: 0, retreat: 'never' },
  { guild: 'all', seed: 5, retreat: 'hp' },
] as const;

// The rows the runs above end on. Filled from a run of this test; a change here means the rules moved.
const TRIAL_EXPECTED: BattleDigest[] = [
  {
    outcome: 'lose',
    sec: 24,
    allyHp: 0,
    enemyHp: 161,
    events: 56,
    order:
      'enemyAttack×2 > attack×3 > enemyAttack×4 > attack > enemyAttack×2 > attack×3 > enemyAttack×5 > attack×3 > enemyAttack×5 > attack×2 > enemyAttack×2 > attack×2 > enemyAttack×2 > attack > enemyAttack > pushFront×2 > enemyAttack > attack > enemyAttack×4 > attack > enemyAttack×3 > attack > enemyAttack×5',
  },
  {
    outcome: 'lose',
    sec: 36,
    allyHp: 0,
    enemyHp: 64,
    events: 85,
    order:
      'enemyAttack×2 > attack×2 > enemyAttack×2 > attack > casting > aoe > enemyAttack×2 > attack×2 > enemyAttack×3 > heal > attack > enemyAttack×2 > guard > attack > casting > enemyAttack×2 > attack > heal > enemyAttack×2 > guard > attack > enemyAttack×2 > aoe > attack > casting > enemyAttack×2 > attack > enemyAttack > heal > attack > enemyAttack×2 > attack > enemyAttack×2 > attack > enemyAttack×2 > attack > guard > enemyAttack×3 > attack > guard > enemyAttack > attack > enemyAttack×2 > pushFront×2 > attack > enemyAttack×4 > attack×2 > enemyAttack×2 > attack > enemyAttack×2 > attack > enemyAttack×5 > attack > enemyAttack×3',
  },
  {
    outcome: 'win',
    sec: 15,
    allyHp: 355,
    enemyHp: 0,
    events: 32,
    order:
      'attack×2 > enemyAttack×2 > attack > casting > fireAttack > enemyArea > attack×2 > enemyAttack > attack > casting > attack×2 > enemyArea > enemyAttack > attack > fireAttack > casting > attack×2 > enemyArea > attack > casting > attack×2 > fireAttack > attack > enemyArea > attack×2',
  },
];
const ARENA_EXPECTED: BattleDigest[] = [
  {
    outcome: 'win',
    sec: 12.9,
    allyHp: 253,
    enemyHp: 0,
    events: 18,
    order: 'attack×2 > enemyAttack×3 > attack×3 > enemyAttack×2 > attack×4 > enemyAttack > attack×3',
  },
  {
    outcome: 'win',
    sec: 17.2,
    allyHp: 271,
    enemyHp: 0,
    events: 41,
    order:
      'enemyAttack×4 > attack×2 > enemyAttack×2 > attack×2 > enemyAttack×3 > attack×2 > enemyAttack×2 > attack > enemyAttack×2 > attack×2 > enemyAttack×2 > attack×2 > pushFront×2 > attack > enemyAttack×2 > attack×3 > enemyAttack×2 > attack×2 > enemyAttack > attack×2',
  },
  {
    outcome: 'win',
    sec: 10,
    allyHp: 419,
    enemyHp: 0,
    events: 18,
    order: 'attack×3 > enemyAttack×3 > attack×4 > enemyAttack×2 > attack×6',
  },
];
const DIVE_EXPECTED: DiveDigest[] = [
  {
    end: 'wipe',
    depth: 3,
    exp: 0,
    money: 0,
    hp: 0,
    floors: [
      {
        outcome: 'win',
        sec: 16.2,
        allyHp: 425,
        enemyHp: 0,
        events: 35,
        order:
          'attack×2 > enemyAttack×2 > attack×4 > enemyAttack×3 > attack×3 > enemyAttack×2 > attack×2 > pushFront×2 > attack×2 > enemyAttack×2 > attack×4 > enemyAttack×2 > attack×3 > enemyAttack > attack',
      },
      {
        outcome: 'win',
        sec: 16.8,
        allyHp: 249,
        enemyHp: 0,
        events: 38,
        order:
          'attack×2 > enemyAttack×2 > attack > casting > attack > enemyArea > attack×2 > enemyAttack×2 > attack > casting > attack×2 > enemyArea > enemyAttack×2 > attack×2 > casting > attack > enemyAttack×2 > enemyArea > attack > pushFront×2 > attack×2 > enemyAttack×2 > attack×2 > enemyAttack > attack×2',
      },
      {
        outcome: 'win',
        sec: 15,
        allyHp: 179,
        enemyHp: 0,
        events: 29,
        order:
          'attack > enemyAttack×2 > attack > casting > attack > enemyArea > attack > enemyAttack×2 > attack > casting > attack > enemyArea > enemyAttack×2 > attack×2 > pushFront×2 > attack > enemyAttack×2 > attack×3 > enemyAttack > attack×2',
      },
      {
        outcome: 'lose',
        sec: 20,
        allyHp: 0,
        enemyHp: 330,
        events: 31,
        order:
          'attack×2 > enemyAttack×3 > pushFront×2 > attack > enemyAttack > attack > enemyAttack×3 > attack×2 > enemyAttack×3 > casting > attack > heal > enemyAttack×3 > casting > attack > heal > enemyAttack×2 > casting > enemyAttack',
      },
    ],
  },
  {
    end: 'return',
    depth: 4,
    exp: 40,
    money: 24,
    hp: 55,
    floors: [
      {
        outcome: 'win',
        sec: 15,
        allyHp: 460,
        enemyHp: 0,
        events: 32,
        order:
          'attack×2 > enemyAttack×2 > attack×4 > enemyAttack×3 > attack×3 > enemyAttack×2 > attack×4 > pushFront×2 > enemyAttack×2 > attack×4 > enemyAttack > attack×3',
      },
      {
        outcome: 'win',
        sec: 13.5,
        allyHp: 342,
        enemyHp: 0,
        events: 32,
        order:
          'attack×2 > enemyAttack×2 > attack > casting > attack > enemyArea > attack×2 > enemyAttack×2 > attack > casting > attack×2 > enemyArea > enemyAttack×2 > attack > pushFront×2 > attack×3 > enemyAttack×2 > attack×3 > enemyAttack > attack',
      },
      {
        outcome: 'win',
        sec: 13.5,
        allyHp: 253,
        enemyHp: 0,
        events: 28,
        order:
          'attack > enemyAttack×2 > attack > casting > attack > enemyArea > attack > enemyAttack×2 > attack > casting > attack > enemyArea > enemyAttack×2 > attack×2 > pushFront×2 > attack > enemyAttack×2 > attack×3 > enemyAttack > attack',
      },
      {
        outcome: 'win',
        sec: 37.8,
        allyHp: 38,
        enemyHp: 0,
        events: 47,
        order:
          'attack×2 > enemyAttack×3 > attack×2 > enemyAttack > attack > enemyAttack×2 > pushFront×2 > enemyAttack > attack×2 > enemyAttack×3 > attack > casting > attack > heal > attack > enemyAttack×3 > attack×2 > enemyAttack×2 > attack > enemyAttack×2 > attack > enemyAttack×2 > attack > casting > enemyAttack > heal > attack > pushFront > enemyAttack > attack > enemyAttack > attack',
      },
    ],
  },
];

test('the fixed-seed trial battles end the same way', () => {
  const actual = TRIAL_RUNS.map(row => {
    const run = createBattle({
      encounter: row.encounter,
      seed: row.seed,
      level: row.level,
      gambits: GAMBITS[row.logic],
    });
    return runToEnd(run);
  });
  expect(actual).toEqual(TRIAL_EXPECTED);
});

test('the fixed-seed arena matches end the same way', () => {
  const guilds = {
    fresh: freshGuild,
    novice: noviceConqueredGuild,
    casting: castingGuild,
  };
  const actual = ARENA_RUNS.map(row => {
    const progress = guilds[row.guild]();
    const run = startArenaBattle(progress, row.index, row.seed);
    return runToEnd(run);
  });
  expect(actual).toEqual(ARENA_EXPECTED);
});

test('the fixed-seed guild dives end the same way', () => {
  const guilds = {
    novice: noviceConqueredGuild,
    all: allLeaguesConqueredGuild,
  };
  const actual = DIVE_RUNS.map(row => {
    const progress = guilds[row.guild]();
    const members = deployedMembers(progress).map(member => member.id);
    const retreat =
      row.retreat === 'hp'
        ? ([{ when: { kind: 'allyHpBelow', pct: 50 } }] as const)
        : ([{ when: { kind: 'never' } }] as const);
    const dive = createGuildDive(progress, {
      dungeon: 'forest',
      seed: row.seed,
      members,
      retreat: [...retreat],
    });
    if (!dive) throw new Error(`the ${row.guild} guild has no open forest`);
    const floors: BattleDigest[] = [];
    while (!dive.end) {
      const run = startGuildDiveBattle(progress, dive);
      const tally = makeTally();
      while (!run.done) {
        stepBattle(run);
        recordStep(tally, run);
      }
      floors.push(digest(run, tally));
      finishGuildDiveFloor(progress, dive, run);
    }
    const result = guildDiveResult(progress, dive);
    return {
      end: result.end,
      depth: result.depth,
      exp: result.exp,
      money: result.money,
      hp: dive.members.reduce((sum, member) => sum + member.hp, 0),
      floors,
    };
  });
  expect(actual).toEqual(DIVE_EXPECTED);
});

function runToEnd(run: BattleRun): BattleDigest {
  const tally = makeTally();
  while (!run.done) {
    stepBattle(run);
    recordStep(tally, run);
  }
  return digest(run, tally);
}

interface Tally {
  events: number;
  runs: { action: string; count: number }[];
}

function makeTally(): Tally {
  return { events: 0, runs: [] };
}

// The battle clears its events at the start of every step, so each step is read before the next one.
function recordStep(tally: Tally, run: BattleRun): void {
  for (const event of run.events) {
    tally.events++;
    const last = tally.runs[tally.runs.length - 1];
    if (last && last.action === event.action) last.count++;
    else tally.runs.push({ action: event.action, count: 1 });
  }
}

function digest(run: BattleRun, tally: Tally): BattleDigest {
  const result = battleResult(run);
  return {
    outcome: result.outcome,
    sec: Math.round(result.sec * 10) / 10,
    allyHp: sumHp(run.allies),
    enemyHp: sumHp(run.enemies),
    events: tally.events,
    order: tally.runs.map(run => (run.count === 1 ? run.action : `${run.action}×${run.count}`)).join(' > '),
  };
}

function sumHp(actors: readonly { hp: number }[]): number {
  return actors.reduce((sum, actor) => sum + actor.hp, 0);
}
