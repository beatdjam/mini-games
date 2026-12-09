// The comparison tool: runs every encounter over many seeds for each gambit and level, then writes the two tables the
// ticket asks for. It is a development script: no page, no drawing.
import { ENCOUNTER_IDS } from '../data/encounters.ts';
import { GAMBITS, LOGIC_IDS, type LogicId, type RetreatRule } from '../data/gambits.ts';
import { DIVE_TUNE } from '../data/dive.ts';
import { DUNGEONS } from '../data/dungeons.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import { BATTLE_TUNE, type ClassTune } from '../data/tune.ts';
import { runBattle } from '../logic/battle.ts';
import { runDive } from '../logic/dive.ts';
import type { ClassDef, ClassKind, DungeonId, EncounterDef, EncounterId, EnemyDef, EnemyKind } from '../data/types.ts';

// The number of seeds each cell runs. Every cell uses the same seeds, so the difference between two cells is not
// noise from another set of runs.
export const COMPARE_SEEDS = 300;

// The levels the level curves run.
export const LEVELS = [1, 2, 3, 4, 5] as const;

// The dive comparison: one dungeon, one level and the same seeds for every gambit and retreat choice.
export const DIVE_SEEDS = 300;
export const DIVE_LEVEL = 5;
export const DIVE_DUNGEON: DungeonId = 'forest';

// The gambits the dive table compares: no thought, and two of the answer sets.
export const DIVE_LOGIC_IDS: readonly LogicId[] = ['naive', 'jack', 'focus'];

// The retreat share the third choice looks at.
export const DIVE_RETREAT_HP_PCT = 50;

export interface RetreatChoice {
  id: string;
  label: string;
  rule: RetreatRule;
}

export const DIVE_RETREATS: readonly RetreatChoice[] = [
  { id: 'none', label: '何も無い', rule: { when: { kind: 'never' } } },
  { id: 'fell', label: '誰か倒れたら', rule: { when: { kind: 'allyFell' } } },
  { id: 'hp50', label: 'HP 50%', rule: { when: { kind: 'allyHpBelow', pct: DIVE_RETREAT_HP_PCT } } },
];

export interface DiveCell {
  returnRate: number; // %
  clearRate: number; // %
  wipeRate: number; // %
  avgDepth: number; // floors cleared
  avgExp: number; // experience carried home, with a wipe counting as 0
  avgMoney: number;
}

export interface DiveRow extends DiveCell {
  logic: LogicId;
  retreat: RetreatChoice;
}

export interface DiveReport {
  markdown: string;
  rows: DiveRow[];
  checks: TargetCheck[];
  elapsedMs: number;
  dives: number;
}

// The values before this change (the 2430 ones), kept so the table can show both shapes. The current ones are
// BATTLE_RULES.
const BEFORE_CLASSES: Record<ClassKind, ClassDef> = {
  swordsman: { hp: 110, atk: 20, def: 6, speed: 12, mp: 0, attack: 'melee' },
  archer: { hp: 80, atk: 19, def: 4, speed: 11, mp: 0, attack: 'ranged' },
  mage: { hp: 70, atk: 24, def: 3, speed: 7, mp: 30, attack: 'magic' },
};

const BEFORE_ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { hp: 75, atk: 18, def: 5, speed: 9, attack: 'melee', reach: 1, traits: [] },
  wolf: { hp: 45, atk: 14, def: 3, speed: 13, attack: 'melee', reach: 1, traits: ['horde'] },
  harpy: { hp: 65, atk: 17, def: 4, speed: 12, attack: 'melee', reach: 2, traits: ['flying'] },
  shaman: { hp: 70, atk: 12, def: 4, speed: 8, attack: 'magic', reach: 3, traits: ['healer'] },
  golem: { hp: 190, atk: 26, def: 16, speed: 6, attack: 'melee', reach: 1, traits: ['tough'] },
  brute: { hp: 260, atk: 32, def: 9, speed: 7, attack: 'melee', reach: 1, traits: ['tough'] },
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
  swordsman: { hp: 3, atk: 0.25, def: 0.1, speed: 0.05, mp: 2, reach: 1, frontPenalty: 1 },
  archer: { hp: 3, atk: 0.25, def: 0.1, speed: 0.05, mp: 2, reach: 3, frontPenalty: 0.7 },
  mage: { hp: 3, atk: 0.25, def: 0.1, speed: 0.05, mp: 2, reach: 3, frontPenalty: 1 },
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
    '### 表3 一番大きい1レベルの跳び',
    '',
    toJumpTable(before),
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
    '### 表3 一番大きい1レベルの跳び',
    '',
    toJumpTable(after),
    '',
    toCheckMarkdown('調整後の狙いの確認', after.checks),
    '',
  ].join('\n');
  return { markdown, before, after, elapsedMs, battles: before.battles + after.battles };
}

// The dive table: every gambit and retreat choice over the same seeds. A wipe carries nothing home, so the expected
// reward is the depth the party kept times the reward a floor is worth.
export function buildDiveReport(): DiveReport {
  const started = Date.now();
  const rows: DiveRow[] = [];
  for (const logic of DIVE_LOGIC_IDS) {
    for (const retreat of DIVE_RETREATS) {
      rows.push({ logic, retreat, ...measureDive(logic, retreat, DIVE_SEEDS) });
    }
  }
  const elapsedMs = Date.now() - started;
  const checks = checkDives(rows);
  const markdown = [
    '# Guild of Lanterns: 潜行の組 × 引き返す条件',
    '',
    `${DUNGEONS[DIVE_DUNGEON].floors.length} 階の森を Lv${DIVE_LEVEL}、同じ ${DIVE_SEEDS} の種で潜った。`,
    `1階あたりの値は経験値 ${DIVE_TUNE.expPerFloor}・お金 ${DIVE_TUNE.moneyPerFloor}。全滅は何も持ち帰らない。`,
    '各セルは「帰還 / 踏破 / 全滅」の割合と、抜けた階の平均、持ち帰った物の平均（期待値）。',
    '',
    '| 組 | 引き返す条件 | 帰還 | 踏破 | 全滅 | 平均の深さ | 平均の経験値 | 平均のお金 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(toDiveRow),
    '',
    '一番高い平均の経験値: ' +
      DIVE_LOGIC_IDS.map(logic => {
        const best = bestDive(rows, logic);
        return `${logic} = ${best.retreat.label}（${best.avgExp.toFixed(1)}）`;
      }).join('、'),
    '',
    toCheckMarkdown('潜行の狙いの確認', checks),
    '',
  ].join('\n');
  return { markdown, rows, checks, elapsedMs, dives: rows.length * DIVE_SEEDS };
}

function measureDive(logic: LogicId, retreat: RetreatChoice, seeds: number): DiveCell {
  let returned = 0;
  let cleared = 0;
  let wiped = 0;
  let depth = 0;
  let exp = 0;
  let money = 0;
  for (let seed = 0; seed < seeds; seed++) {
    const result = runDive({
      dungeon: DIVE_DUNGEON,
      seed,
      level: DIVE_LEVEL,
      gambits: GAMBITS[logic],
      retreat: retreat.rule,
    });
    if (result.end === 'return') returned++;
    else if (result.end === 'clear') cleared++;
    else wiped++;
    depth += result.depth;
    exp += result.exp;
    money += result.money;
  }
  return {
    returnRate: (returned / seeds) * 100,
    clearRate: (cleared / seeds) * 100,
    wipeRate: (wiped / seeds) * 100,
    avgDepth: depth / seeds,
    avgExp: exp / seeds,
    avgMoney: money / seeds,
  };
}

function toDiveRow(row: DiveRow): string {
  return `| ${row.logic} | ${row.retreat.label} | ${pct(row.returnRate)} | ${pct(row.clearRate)} | ${pct(row.wipeRate)} | ${row.avgDepth.toFixed(2)} | ${row.avgExp.toFixed(1)} | ${row.avgMoney.toFixed(1)} |`;
}

function bestDive(rows: readonly DiveRow[], logic: LogicId): DiveRow {
  let best = rowFor(rows, logic, DIVE_RETREATS[0].id);
  for (const row of rows) {
    if (row.logic !== logic) continue;
    if (row.avgExp > best.avgExp) best = row;
  }
  return best;
}

function checkDives(rows: readonly DiveRow[]): TargetCheck[] {
  const checks: TargetCheck[] = [];
  const greedy = DIVE_RETREATS[0].id;
  const cautious = DIVE_RETREATS[DIVE_RETREATS.length - 1].id;

  const shallow: string[] = [];
  for (const logic of DIVE_LOGIC_IDS) {
    const most = rowFor(rows, logic, greedy).avgDepth;
    const least = rowFor(rows, logic, cautious).avgDepth;
    if (most < least) shallow.push(`${logic}（${most.toFixed(2)} / ${least.toFixed(2)}）`);
  }
  checks.push({
    label: '引き返す条件が欲張りなほど深く行ける',
    passed: shallow.length === 0,
    detail: shallow.length === 0 ? 'すべての組で届いた' : `浅い: ${shallow.join('、')}`,
  });

  const peakAtGreedy: string[] = [];
  for (const logic of DIVE_LOGIC_IDS) {
    if (bestDive(rows, logic).retreat.id === greedy) peakAtGreedy.push(logic);
  }
  checks.push({
    label: '持ち帰る物の期待値が一番高いのは欲張りすぎない所',
    passed: peakAtGreedy.length === 0,
    detail: peakAtGreedy.length === 0 ? 'すべての組で届いた' : `欲張りが一番: ${peakAtGreedy.join('、')}`,
  });

  const wipeRises: string[] = [];
  for (const logic of DIVE_LOGIC_IDS) {
    const most = rowFor(rows, logic, greedy).wipeRate;
    const least = rowFor(rows, logic, cautious).wipeRate;
    if (most < least) wipeRises.push(`${logic}（${pct(most)} / ${pct(least)}）`);
  }
  checks.push({
    label: '欲張りなほど全滅が増える',
    passed: wipeRises.length === 0,
    detail: wipeRises.length === 0 ? 'すべての組で届いた' : `増えない: ${wipeRises.join('、')}`,
  });
  return checks;
}

function rowFor(rows: readonly DiveRow[], logic: LogicId, retreat: string): DiveRow {
  return rows.find(row => row.logic === logic && row.retreat.id === retreat)!;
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

// The cliff: the largest win-rate jump between two neighbouring levels. A smaller jump is a flatter curve.
function toJumpTable(report: TuneReport): string {
  const lines = [
    '| 遭遇 | 組 | 一番大きい跳び |',
    '| --- | --- | --- |',
    ...ENCOUNTER_IDS.flatMap(encounter => [
      jumpRow(report, encounter, 'naive', '何も考えない'),
      jumpRow(report, encounter, report.best[encounter], `最強（${report.best[encounter]}）`),
    ]),
  ];
  return lines.join('\n');
}

function jumpRow(report: TuneReport, encounter: EncounterId, logic: LogicId, label: string): string {
  const cells = report.runs[encounter][logic];
  let at = 1;
  let jump = Math.abs(cells[1].winRate - cells[0].winRate);
  for (let i = 2; i < cells.length; i++) {
    const next = Math.abs(cells[i].winRate - cells[i - 1].winRate);
    if (next > jump) {
      jump = next;
      at = i;
    }
  }
  return `| ${encounter} | ${label} | Lv${LEVELS[at - 1]}→Lv${LEVELS[at]} ${jump.toFixed(1)}pt |`;
}

function toCheckMarkdown(title: string, checks: readonly TargetCheck[]): string {
  const lines = [`### ${title}`, '', '| 狙い | 結果 | 実際 |', '| --- | --- | --- |'];
  for (const check of checks) {
    lines.push(`| ${check.label} | ${check.passed ? '届いた' : '届かない'} | ${check.detail} |`);
  }
  return lines.join('\n');
}

const pct = (value: number): string => `${value.toFixed(1)}%`;
