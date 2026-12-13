// The encounter comparison: every gambit over many seeds for each encounter and level, the curves of the levels, the
// cause of the cliff, and the tables the tuning ticket asks for. It is a development script: no page, no drawing.
import { ENCOUNTER_IDS } from '../../data/encounters.ts';
import { GAMBITS, LOGIC_IDS, type LogicId } from '../../data/gambits.ts';
import { BATTLE_RULES, type BattleRules } from '../../data/rules.ts';
import type { ClassTune } from '../../data/tune.ts';
import type { EncounterId } from '../../data/types.ts';
import { runBattle } from '../../logic/battle.ts';
import { pct, toCheckMarkdown, type TargetCheck } from './common.ts';

// The number of seeds each cell runs. Every cell uses the same seeds, so the difference between two cells is not
// noise from another set of runs.
export const COMPARE_SEEDS = 300;

// The levels the level curves run.
export const LEVELS = [1, 2, 3, 4, 5] as const;

// The damage spread of 2437, kept so the tables can show the cliff it made. The current values are BATTLE_RULES.
const BEFORE_RULES: BattleRules = {
  ...BATTLE_RULES,
  tune: { ...BATTLE_RULES.tune, damageVarianceMin: 0.75, damageVarianceMax: 1.25 },
};

// The wide spread of 2435 and 2436, which made the level curve a slope but also let luck decide a whole battle.
const WIDE_RULES: BattleRules = {
  ...BATTLE_RULES,
  tune: { ...BATTLE_RULES.tune, damageVarianceMin: 0, damageVarianceMax: 2.3 },
};

// One value changed at a time from the 2437 values, so the table can show which one carried the cliff.
function causeVariants(): { label: string; rules: BattleRules }[] {
  return [
    { label: '傷の振れ幅 0.75〜1.25', rules: BEFORE_RULES },
    {
      label: '傷の振れ幅 0.5〜1.5',
      rules: { ...BEFORE_RULES, tune: { ...BEFORE_RULES.tune, damageVarianceMin: 0.5, damageVarianceMax: 1.5 } },
    },
    { label: '傷の振れ幅 0〜2.3', rules: WIDE_RULES },
    { label: '傷の振れ幅 0.85〜1.15（採用）', rules: BATTLE_RULES },
    { label: '1レベルの伸び 半分', rules: { ...BEFORE_RULES, classTune: halfGrowth() } },
    { label: 'HP 1.5倍', rules: { ...BEFORE_RULES, classes: scaleClasses(BEFORE_RULES, 'hp', 1.5) } },
    {
      label: '攻撃 0.75倍',
      rules: {
        ...BEFORE_RULES,
        classes: scaleClasses(BEFORE_RULES, 'atk', 0.75),
        enemies: scaleEnemyAtk(BEFORE_RULES, 0.75),
      },
    },
  ];
}

function halfGrowth(): ClassTune {
  const g = BATTLE_RULES.classTune;
  const half = (kind: keyof ClassTune): ClassTune[keyof ClassTune] => {
    const row = g[kind];
    return {
      hp: row.hp / 2,
      atk: row.atk / 2,
      def: row.def / 2,
      speed: row.speed / 2,
      mp: row.mp / 2,
      spirit: row.spirit / 2,
      reach: row.reach,
      frontPenalty: row.frontPenalty,
    };
  };
  return {
    swordsman: half('swordsman'),
    archer: half('archer'),
    mage: half('mage'),
    cleric: half('cleric'),
  };
}

function scaleClasses(rules: BattleRules, key: 'hp' | 'atk', mul: number): BattleRules['classes'] {
  const c = rules.classes;
  return {
    swordsman: { ...c.swordsman, [key]: c.swordsman[key] * mul },
    archer: { ...c.archer, [key]: c.archer[key] * mul },
    mage: { ...c.mage, [key]: c.mage[key] * mul },
    cleric: { ...c.cleric, [key]: c.cleric[key] * mul },
  };
}

function scaleEnemyAtk(rules: BattleRules, mul: number): BattleRules['enemies'] {
  return Object.fromEntries(
    Object.entries(rules.enemies).map(([kind, enemy]) => [kind, { ...enemy, atk: enemy.atk * mul }]),
  ) as BattleRules['enemies'];
}

export interface Cell {
  winRate: number; // %
  avgHp: number; // the party's average remaining HP (% of its full HP)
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

export interface CauseReport {
  markdown: string;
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
    '同じ勝率の組が並んだときは、平均の残り HP が多い組を一番強い組として扱う。',
    '',
    '## 傷の振れ幅だけ 2437 の値（会心は今の値）',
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

// The cause table: one value changed at a time from the 2437 values. The naive curve and its largest jump show which
// value the cliff came from.
export function buildCauseReport(): CauseReport {
  const started = Date.now();
  const variants = causeVariants().map(variant => ({ ...variant, report: compare(variant.rules) }));
  const elapsedMs = Date.now() - started;
  const rows = [
    '| 変えた値 | 遭遇 | Lv1 | Lv2 | Lv3 | Lv4 | Lv5 | 一番大きい跳び | 一番強い組 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const variant of variants) {
    for (const encounter of ENCOUNTER_IDS) {
      rows.push(causeRow(variant.label, encounter, variant.report));
    }
  }
  const summary = [
    '',
    '| 変えた値 | 一番強い組の数 | ロジック差 > レベル差の遭遇 | 何も考えない Lv5 の最低 |',
    '| --- | --- | --- | --- |',
    ...variants.map(variant => {
      const bestCount = new Set(ENCOUNTER_IDS.map(encounter => variant.report.best[encounter])).size;
      const logicWins = countLogicWins(variant.report.runs, variant.report.best);
      const low = Math.min(...ENCOUNTER_IDS.map(encounter => variant.report.runs[encounter].naive[4].winRate));
      return `| ${variant.label} | ${bestCount}組 | ${logicWins} / ${ENCOUNTER_IDS.length} 遭遇 | ${pct(low)} |`;
    }),
  ];
  const markdown = [
    '# Guild of Lanterns: 崖の原因を1つずつ変えて測る',
    '',
    `遭遇ごとに ${COMPARE_SEEDS} の種。各セルは何も考えない組の勝率と、隣り合うレベルの一番大きい跳び。`,
    '',
    ...rows,
    ...summary,
    '',
  ].join('\n');
  return { markdown, elapsedMs, battles: variants.reduce((sum, variant) => sum + variant.report.battles, 0) };
}

function causeRow(label: string, encounter: EncounterId, report: TuneReport): string {
  const cells = report.runs[encounter].naive.map(cell => pct(cell.winRate));
  const jump = maxJump(report.runs[encounter].naive);
  return `| ${label} | ${encounter} | ${cells.join(' | ')} | Lv${LEVELS[jump.from]}→Lv${LEVELS[jump.to]} ${jump.jump.toFixed(1)}pt | ${report.best[encounter]} |`;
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
  let bestCell = runs.naive[0];
  for (const logic of LOGIC_IDS) {
    const cell = runs[logic][0];
    // A tie in win rate goes to the set that keeps more HP: the same wins with more left is the stronger set.
    if (cell.winRate > bestCell.winRate || (cell.winRate === bestCell.winRate && cell.avgHp > bestCell.avgHp)) {
      best = logic;
      bestCell = cell;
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

  const steep: string[] = [];
  for (const encounter of ENCOUNTER_IDS) {
    const jump = maxJump(runs[encounter].naive).jump;
    if (jump >= 40) steep.push(`${encounter}（${jump.toFixed(1)}pt）`);
  }
  checks.push({
    label: '何も考えない組の1レベルの跳びが全遭遇で40pt未満',
    passed: steep.length === 0,
    detail: steep.length === 0 ? 'すべての遭遇で届いた' : `40pt 以上: ${steep.join('、')}`,
  });

  const logicWins = countLogicWins(runs, best);
  checks.push({
    label: 'ロジックの差がレベルの差（Lv3 − Lv1）より大きい遭遇が半分以上',
    passed: logicWins.length >= ENCOUNTER_IDS.length / 2,
    detail: `${logicWins.length} / ${ENCOUNTER_IDS.length} 遭遇${logicWins.length ? `（${logicWins.join('、')}）` : ''}`,
  });

  const elementEncounters: readonly EncounterId[] = ['gale', 'crypt'];
  const missingElement = elementEncounters.filter(encounter => best[encounter] !== 'elements');
  checks.push({
    label: '属性を合わせた組が、属性の合う遭遇で一番強い',
    passed: missingElement.length === 0,
    detail: missingElement.length === 0 ? 'すべての属性の遭遇で届いた' : `届かない: ${missingElement.join('、')}`,
  });
  return checks;
}

function countLogicWins(runs: TuneReport['runs'], best: TuneReport['best']): EncounterId[] {
  const wins: EncounterId[] = [];
  for (const encounter of ENCOUNTER_IDS) {
    const logicDelta = runs[encounter][best[encounter]][0].winRate - runs[encounter].naive[0].winRate;
    const levelDelta = runs[encounter].naive[2].winRate - runs[encounter].naive[0].winRate;
    if (logicDelta > levelDelta) wins.push(encounter);
  }
  return wins;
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
  const jump = maxJump(report.runs[encounter][logic]);
  return `| ${encounter} | ${label} | Lv${LEVELS[jump.from]}→Lv${LEVELS[jump.to]} ${jump.jump.toFixed(1)}pt |`;
}
interface Jump {
  jump: number;
  from: number;
  to: number;
}

function maxJump(cells: readonly Cell[]): Jump {
  let to = 1;
  let jump = Math.abs(cells[1].winRate - cells[0].winRate);
  for (let i = 2; i < cells.length; i++) {
    const next = Math.abs(cells[i].winRate - cells[i - 1].winRate);
    if (next > jump) {
      jump = next;
      to = i;
    }
  }
  return { jump, from: to - 1, to };
}
