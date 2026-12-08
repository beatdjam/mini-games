// The comparison tool: runs every encounter over many seeds for each gambit and level, then writes the two tables the
// ticket asks for. It is a development script: no page, no drawing.
import { ENCOUNTER_IDS } from '../data/encounters.ts';
import { GAMBITS, LOGIC_IDS, type LogicId } from '../data/gambits.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import { BATTLE_TUNE, type ClassTune } from '../data/tune.ts';
import { runBattle } from '../logic/battle.ts';
import type { ClassDef, ClassKind, EncounterDef, EncounterId, EnemyDef, EnemyKind } from '../data/types.ts';

// The number of seeds each cell runs. Every cell uses the same seeds, so the difference between two cells is not
// noise from another set of runs.
export const COMPARE_SEEDS = 300;

// The levels the level curves run.
export const LEVELS = [1, 2, 3, 4, 5] as const;

// The values before this change (the 2430 ones), kept so the table can show both shapes. The current ones are
// BATTLE_RULES.
const BEFORE_CLASSES: Record<ClassKind, ClassDef> = {
  swordsman: { hp: 110, atk: 20, def: 6, speed: 12, mp: 0, attack: 'melee' },
  archer: { hp: 80, atk: 19, def: 4, speed: 11, mp: 0, attack: 'ranged' },
  mage: { hp: 70, atk: 24, def: 3, speed: 7, mp: 30, attack: 'magic' },
};

const BEFORE_ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { hp: 75, atk: 18, def: 5, speed: 9, attack: 'melee', traits: [] },
  wolf: { hp: 45, atk: 14, def: 3, speed: 13, attack: 'melee', traits: ['horde'] },
  harpy: { hp: 65, atk: 17, def: 4, speed: 12, attack: 'melee', traits: ['flying'] },
  shaman: { hp: 70, atk: 12, def: 4, speed: 8, attack: 'magic', traits: ['healer'] },
  golem: { hp: 190, atk: 26, def: 16, speed: 6, attack: 'melee', traits: ['tough'] },
  brute: { hp: 260, atk: 32, def: 9, speed: 7, attack: 'melee', traits: ['tough'] },
};

const BEFORE_ENCOUNTERS: Record<EncounterId, EncounterDef> = {
  field: {
    name: 'field',
    enemies: [
      { kind: 'grunt', row: 'front' },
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
      { kind: 'shaman', row: 'back' },
      { kind: 'wolf', row: 'front' },
      { kind: 'wolf', row: 'front' },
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

const BEFORE_CLASS_TUNE: ClassTune = {
  swordsman: { hp: 3, atk: 0.25, def: 0.1, speed: 0.05, mp: 2 },
  archer: { hp: 3, atk: 0.25, def: 0.1, speed: 0.05, mp: 2 },
  mage: { hp: 3, atk: 0.25, def: 0.1, speed: 0.05, mp: 2 },
};

const BEFORE_RULES: BattleRules = {
  tune: {
    ...BATTLE_TUNE,
    toughPhysicalMul: 0.25,
    toughMagicMul: 1,
    aoeMul: 0.65,
    healerHpRatio: 0.7,
    healRatio: 0.5,
    flyingAirSec: 1e9,
    flyingLandSec: 0,
  },
  classTune: BEFORE_CLASS_TUNE,
  classes: BEFORE_CLASSES,
  enemies: BEFORE_ENEMIES,
  encounters: BEFORE_ENCOUNTERS,
};

export interface Cell {
  winRate: number; // %
  avgHp: number; // the party's average remaining HP (% of its full HP)
}

export interface TargetCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface TuneReport {
  // [encounter][logic][level index]
  runs: Record<EncounterId, Record<LogicId, readonly Cell[]>>;
  best: Record<EncounterId, LogicId>;
  checks: TargetCheck[];
  battles: number;
}

export interface CompareReport {
  markdown: string;
  before: TuneReport;
  after: TuneReport;
  elapsedMs: number;
  battles: number;
}

export function compare(rules: BattleRules, seeds = COMPARE_SEEDS): TuneReport {
  const runs = {} as TuneReport['runs'];
  let battles = 0;
  for (const encounter of ENCOUNTER_IDS) {
    const perLogic = {} as Record<LogicId, Cell[]>;
    for (const logic of LOGIC_IDS) {
      const cells: Cell[] = [];
      for (const level of LEVELS) {
        cells.push(measure(encounter, level, logic, rules, seeds));
        battles += seeds;
      }
      perLogic[logic] = cells;
    }
    runs[encounter] = perLogic;
  }
  const best = {} as Record<EncounterId, LogicId>;
  for (const encounter of ENCOUNTER_IDS) {
    best[encounter] = bestLogic(runs[encounter]);
  }
  return { runs, best, checks: checkTargets(runs, best), battles };
}

export function buildReport(): CompareReport {
  const started = Date.now();
  const before = compare(BEFORE_RULES);
  const after = compare(BATTLE_RULES);
  const elapsedMs = Date.now() - started;
  const markdown = [
    '# Guild of Lanterns: ロジックの組 × 遭遇の総当たり',
    '',
    `遭遇ごとに ${COMPARE_SEEDS} の種で回した。各セルは「勝率 / 平均の残り HP」で、残り HP は味方の合計を満タンで割った値。`,
    '表1は Lv1、表2は Lv1〜Lv5 の勝率の曲線。表1の太字は、その遭遇で勝率が一番高い組。',
    '同じ勝率の組が並んだときは、組の並びの先頭を一番強い組として扱う。',
    '',
    '## 調整前（2430 の値）',
    '',
    '### 表1 組 × 遭遇（Lv1）',
    '',
    toTable1(before),
    '',
    '### 表2 レベルの効き',
    '',
    toTable2(before),
    '',
    toCheckMarkdown('調整前の狙いの確認', before.checks),
    '',
    '## 調整後',
    '',
    '### 表1 組 × 遭遇（Lv1）',
    '',
    toTable1(after),
    '',
    '### 表2 レベルの効き',
    '',
    toTable2(after),
    '',
    toCheckMarkdown('調整後の狙いの確認', after.checks),
    '',
  ].join('\n');
  return { markdown, before, after, elapsedMs, battles: before.battles + after.battles };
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

function bestLogic(runs: Record<LogicId, readonly Cell[]>): LogicId {
  let best: LogicId = 'naive';
  let bestRate = -1;
  for (const logic of LOGIC_IDS) {
    const rate = runs[logic][0].winRate;
    if (rate > bestRate) {
      bestRate = rate;
      best = logic;
    }
  }
  return best;
}

function checkTargets(runs: TuneReport['runs'], best: TuneReport['best']): TargetCheck[] {
  const checks: TargetCheck[] = [];
  const bestCount = new Set(ENCOUNTER_IDS.map(encounter => best[encounter])).size;
  checks.push({
    label: '一番強い組が3つ以上に分かれる',
    passed: bestCount >= 3,
    detail: `${bestCount}組`,
  });

  const weak: string[] = [];
  for (const logic of LOGIC_IDS) {
    const min = Math.min(...ENCOUNTER_IDS.map(encounter => runs[encounter][logic][0].winRate));
    if (min >= 60) weak.push(`${logic}（最低 ${pct(min)}）`);
  }
  checks.push({
    label: 'どの組も、どこかで勝率 60% を切る',
    passed: weak.length === 0,
    detail: weak.length === 0 ? 'すべての組が1つ以上' : `切らない組: ${weak.join('、')}`,
  });

  const naiveLow = ENCOUNTER_IDS.filter(encounter => runs[encounter].naive[4].winRate < 40);
  checks.push({
    label: '何も考えない組が Lv5 で全遭遇 40% 以上',
    passed: naiveLow.length === 0,
    detail:
      naiveLow.length === 0
        ? `最低 ${pct(Math.min(...ENCOUNTER_IDS.map(encounter => runs[encounter].naive[4].winRate)))}`
        : `40% 未満: ${naiveLow.join('、')}`,
  });

  const over95 = ENCOUNTER_IDS.filter(encounter => runs[encounter][best[encounter]][0].winRate > 95);
  checks.push({
    label: '一番強い組でも Lv1 で 95% 超えは半分以下',
    passed: over95.length <= ENCOUNTER_IDS.length / 2,
    detail: `${over95.length} / ${ENCOUNTER_IDS.length} 遭遇${over95.length ? `（${over95.join('、')}）` : ''}`,
  });

  const logicWins: EncounterId[] = [];
  for (const encounter of ENCOUNTER_IDS) {
    const logicDelta = runs[encounter][best[encounter]][0].winRate - runs[encounter].naive[0].winRate;
    const levelDelta = runs[encounter].naive[2].winRate - runs[encounter].naive[0].winRate;
    if (logicDelta > levelDelta) logicWins.push(encounter);
  }
  checks.push({
    label: 'ロジックの差がレベルの差（Lv3 − Lv1）より大きい遭遇が半分以上',
    passed: logicWins.length >= ENCOUNTER_IDS.length / 2,
    detail: `${logicWins.length} / ${ENCOUNTER_IDS.length} 遭遇${logicWins.length ? `（${logicWins.join('、')}）` : ''}`,
  });
  return checks;
}

function toTable1(report: TuneReport): string {
  const lines = [`| 遭遇 | ${LOGIC_IDS.join(' | ')} |`, `| --- | ${LOGIC_IDS.map(() => '---').join(' | ')} |`];
  for (const encounter of ENCOUNTER_IDS) {
    const best = report.best[encounter];
    const cells = LOGIC_IDS.map(logic => {
      const cell = report.runs[encounter][logic][0];
      const text = `${pct(cell.winRate)} / ${pct(cell.avgHp)}`;
      return logic === best ? `**${text}**` : text;
    });
    lines.push(`| ${encounter} | ${cells.join(' | ')} |`);
  }
  lines.push('');
  lines.push(`一番強い組: ${ENCOUNTER_IDS.map(encounter => `${encounter} = ${report.best[encounter]}`).join('、')}`);
  return lines.join('\n');
}

function toTable2(report: TuneReport): string {
  const lines = [
    `| 遭遇 | 組 | ${LEVELS.map(level => `Lv${level}`).join(' | ')} |`,
    `| --- | --- | ${LEVELS.map(() => '---').join(' | ')} |`,
  ];
  for (const encounter of ENCOUNTER_IDS) {
    lines.push(curveRow(report, encounter, 'naive', '何も考えない'));
    const best = report.best[encounter];
    lines.push(curveRow(report, encounter, best, `最強（${best}）`));
  }
  return lines.join('\n');
}

function curveRow(report: TuneReport, encounter: EncounterId, logic: LogicId, label: string): string {
  const cells = report.runs[encounter][logic].map(cell => pct(cell.winRate));
  return `| ${encounter} | ${label} | ${cells.join(' | ')} |`;
}

function toCheckMarkdown(title: string, checks: readonly TargetCheck[]): string {
  const lines = [`### ${title}`, '', '| 狙い | 結果 | 実際 |', '| --- | --- | --- |'];
  for (const check of checks) {
    lines.push(`| ${check.label} | ${check.passed ? '届いた' : '届かない'} | ${check.detail} |`);
  }
  return lines.join('\n');
}

const pct = (value: number): string => `${value.toFixed(1)}%`;
