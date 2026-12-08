// The comparison tool: runs each encounter over many seeds for the three gambits and for the naive gambit at
// level +1 and +2, then writes the table the ticket asks for. It is a development script: no page, no drawing.
import { ENCOUNTER_IDS } from '../data/encounters.ts';
import { GAMBITS, type LogicId } from '../data/gambits.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import { BATTLE_TUNE } from '../data/tune.ts';
import { runBattle } from '../logic/battle.ts';
import type { ClassDef, ClassKind, EncounterDef, EncounterId, EnemyDef, EnemyKind } from '../data/types.ts';

// The number of seeds each cell runs. Every cell uses the same seeds, so the difference between two cells is not
// noise from another set of runs.
export const COMPARE_SEEDS = 300;

// The runs in one tune: the three gambits at the base level, then the naive one at level +1 and +2.
const RUNS_PER_ENCOUNTER = 5;
const TUNE_SETS = 2; // the values before the adjustment and the current ones

// The tables and values tried first (仮), kept so the table can show the adjustment. The current ones are
// BATTLE_RULES and BATTLE_TUNE.
const BEFORE_CLASSES: Record<ClassKind, ClassDef> = {
  swordsman: { hp: 130, atk: 18, def: 9, speed: 12, mp: 0, attack: 'melee' },
  archer: { hp: 95, atk: 17, def: 5, speed: 11, mp: 0, attack: 'ranged' },
  mage: { hp: 85, atk: 20, def: 4, speed: 7, mp: 28, attack: 'magic' },
};

const BEFORE_ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { hp: 55, atk: 10, def: 4, speed: 9, attack: 'melee', traits: [] },
  wolf: { hp: 30, atk: 7, def: 2, speed: 13, attack: 'melee', traits: ['horde'] },
  harpy: { hp: 45, atk: 9, def: 3, speed: 12, attack: 'melee', traits: ['flying'] },
  shaman: { hp: 50, atk: 8, def: 3, speed: 8, attack: 'magic', traits: ['healer'] },
  golem: { hp: 130, atk: 13, def: 14, speed: 6, attack: 'melee', traits: ['tough'] },
  brute: { hp: 170, atk: 15, def: 7, speed: 7, attack: 'melee', traits: ['tough'] },
};

const BEFORE_ENCOUNTERS: Record<EncounterId, EncounterDef> = {
  field: {
    name: 'field',
    enemies: [
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
    ],
  },
  sky: {
    name: 'sky',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
  },
  pack: {
    name: 'pack',
    enemies: [
      { kind: 'shaman', row: 'back' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
    ],
  },
  guard: {
    name: 'guard',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'grunt', row: 'front' },
      { kind: 'shaman', row: 'back' },
    ],
  },
  mixed: {
    name: 'mixed',
    enemies: [
      { kind: 'golem', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
      { kind: 'shaman', row: 'back' },
    ],
  },
  brute: {
    name: 'brute',
    enemies: [
      { kind: 'brute', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
      { kind: 'harpy', row: 'back' },
      { kind: 'harpy', row: 'back' },
    ],
  },
};

const BEFORE_RULES: BattleRules = {
  tune: {
    ...BATTLE_TUNE,
    levelHp: 8,
    levelAtk: 2,
    levelDef: 0.5,
    levelSpeed: 0.2,
    levelMp: 5,
    healerHpRatio: 0.6,
    healRatio: 0.35,
    damageVarianceMin: 0.9,
    damageVarianceMax: 1.1,
  },
  classes: BEFORE_CLASSES,
  enemies: BEFORE_ENEMIES,
  encounters: BEFORE_ENCOUNTERS,
};

export interface Cell {
  winRate: number; // %
  avgHp: number; // the party's average remaining HP (% of its full HP)
}

export interface EncounterComparison {
  encounter: EncounterId;
  level: number;
  naive: Cell;
  flying: Cell;
  smart: Cell;
  naivePlus1: Cell;
  naivePlus2: Cell;
  logicDelta: number; // smart's win rate minus naive's (points)
  level1Delta: number; // naive at level +1 minus naive at the base level (points)
  level2Delta: number;
}

export interface CompareReport {
  markdown: string;
  after: EncounterComparison[];
  elapsedMs: number;
  battles: number;
}

export function compare(rules: BattleRules, seeds = COMPARE_SEEDS): EncounterComparison[] {
  const rows: EncounterComparison[] = [];
  for (const encounter of ENCOUNTER_IDS) {
    const level = 1;
    const naive = measure(encounter, level, 'naive', rules, seeds);
    const flying = measure(encounter, level, 'flying', rules, seeds);
    const smart = measure(encounter, level, 'smart', rules, seeds);
    const naivePlus1 = measure(encounter, level + 1, 'naive', rules, seeds);
    const naivePlus2 = measure(encounter, level + 2, 'naive', rules, seeds);
    rows.push({
      encounter,
      level,
      naive,
      flying,
      smart,
      naivePlus1,
      naivePlus2,
      logicDelta: smart.winRate - naive.winRate,
      level1Delta: naivePlus1.winRate - naive.winRate,
      level2Delta: naivePlus2.winRate - naive.winRate,
    });
  }
  return rows;
}

export function buildReport(): CompareReport {
  const started = Date.now();
  const before = compare(BEFORE_RULES);
  const after = compare(BATTLE_RULES);
  const elapsedMs = Date.now() - started;
  const battles = ENCOUNTER_IDS.length * COMPARE_SEEDS * RUNS_PER_ENCOUNTER * TUNE_SETS;
  const markdown = [
    '# Guild of Lanterns: ロジックの差とレベルの差',
    '',
    `遭遇ごとに ${COMPARE_SEEDS} の種で回した。各セルは「勝率 / 平均の残り HP」で、残り HP は味方の合計を満タンで割った値。`,
    'ロジックの差は「smart − naive」、レベルの差は「naive のレベル +1 / +2 − naive」の勝率（ポイント）。',
    '',
    '## 調整前',
    '',
    toMarkdown(before),
    '',
    '## 調整後',
    '',
    toMarkdown(after),
    '',
  ].join('\n');
  return { markdown, after, elapsedMs, battles };
}

export function toMarkdown(rows: readonly EncounterComparison[]): string {
  const lines = [
    '| 遭遇 | naive | flying | smart | naive Lv+1 | naive Lv+2 | ロジック差 | レベル+1差 | レベル+2差 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const row of rows) {
    lines.push(
      `| ${row.encounter} | ${cell(row.naive)} | ${cell(row.flying)} | ${cell(row.smart)} | ${cell(row.naivePlus1)} | ${cell(row.naivePlus2)} | ${delta(row.logicDelta)} | ${delta(row.level1Delta)} | ${delta(row.level2Delta)} |`,
    );
  }
  return lines.join('\n');
}

function measure(encounter: EncounterId, level: number, logic: LogicId, rules: BattleRules, seeds: number): Cell {
  let wins = 0;
  let hp = 0;
  for (let seed = 0; seed < seeds; seed++) {
    const result = runBattle({ encounter, seed, level, gambits: GAMBITS[logic], rules });
    if (result.outcome === 'win') wins++;
    hp += result.allyHpRatio;
  }
  return { winRate: (wins / seeds) * 100, avgHp: (hp / seeds) * 100 };
}

const pct = (value: number): string => `${value.toFixed(1)}%`;
const cell = (value: Cell): string => `${pct(value.winRate)} / ${pct(value.avgHp)}`;
const delta = (value: number): string => `${value >= 0 ? '+' : ''}${value.toFixed(1)}pt`;
