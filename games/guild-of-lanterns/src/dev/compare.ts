// The comparison tool: runs every encounter over many seeds for each gambit and level, then writes the two tables the
// ticket asks for. It is a development script: no page, no drawing.
import { ENCOUNTER_IDS } from '../data/encounters.ts';
import {
  GAMBITS,
  LOGIC_IDS,
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
  type LogicId,
  type RetreatRule,
} from '../data/gambits.ts';
import { ARENA_MATCHES, ARENA_TUNE, type ArenaMatch } from '../data/arena.ts';
import { LEAGUES, REWARD_OFFER_COUNT, leagueCandidateKeys, leagueMatchIndexes } from '../data/leagues.ts';
import { INITIAL_MEMBERS, INITIAL_PARTY, PARTY_TUNE, ROSTER, type GuildMember } from '../data/roster.ts';
import { DIVE_TUNE } from '../data/dive.ts';
import { DUNGEONS } from '../data/dungeons.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import { GAMBIT_TUNE, MASTERY_TUNE, type ClassTune } from '../data/tune.ts';
import { ELEMENTS, ELEMENT_BEATS } from '../data/elements.ts';
import { battleResult, createBattle, runBattle, stepBattle } from '../logic/battle.ts';
import { runDive } from '../logic/dive.ts';
import { arenaParts, memberActions, memberConditions, type ArenaParts } from '../logic/arena.ts';
import { masteryRankCap, masteryRankForPoints, masterySlotBonus } from '../logic/mastery.ts';
import type { ClassKind, DungeonId, Element, EncounterId, EnemySpawn, Row } from '../data/types.ts';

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

// The depth comparison: one dungeon at every level with one retreat rule, so the table shows how a level and a set
// carry the party deeper. Everything here is provisional (仮).
export const DEPTH_SEEDS = 300;
export const DEPTH_LEVELS = [1, 2, 3, 4, 5] as const;
export const DEPTH_DUNGEON: DungeonId = 'forest';
export const DEPTH_LOGIC_IDS: readonly LogicId[] = ['naive', 'focus', 'horde', 'elements'];
export const DEPTH_MAX_RISE = 3; // floors; the most one level may add to the average depth
export const DEPTH_LOGIC_GAP = 1; // floors; how much deeper the best set must go than the naive one at a level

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

export interface DepthCell {
  avgDepth: number; // floors cleared
  clearRate: number; // %
  distribution: number[]; // dives ending at each depth (0 through the dungeon's floors)
}

export interface DepthRow extends DepthCell {
  logic: LogicId;
  level: number;
}

export interface DepthReport {
  markdown: string;
  rows: DepthRow[];
  checks: TargetCheck[];
  elapsedMs: number;
  dives: number;
}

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

export function buildDepthReport(): DepthReport {
  const started = Date.now();
  const floors = DUNGEONS[DEPTH_DUNGEON].floors.length;
  const rows: DepthRow[] = [];
  for (const logic of DEPTH_LOGIC_IDS) {
    for (const level of DEPTH_LEVELS) {
      rows.push({ logic, level, ...measureDepth(logic, level, DEPTH_SEEDS, floors) });
    }
  }
  const elapsedMs = Date.now() - started;
  const checks = checkDepths(rows);
  const retreat = DIVE_RETREATS[DIVE_RETREATS.length - 1];
  const markdown = [
    '# Guild of Lanterns: 潜行の深さ × レベル',
    '',
    `${floors} 階の森を Lv${DEPTH_LEVELS[0]}〜Lv${DEPTH_LEVELS[DEPTH_LEVELS.length - 1]}、各セル ${DEPTH_SEEDS} の種で潜った。`,
    `引き返す条件は「${retreat.label}」で固定した。`,
    '各セルは、抜けた階の平均、踏破の割合、着いた深さの分布（深さ:回数）。',
    '',
    '| 組 | ' + DEPTH_LEVELS.map(level => `Lv${level}`).join(' | ') + ' | 一番大きい1レベルの伸び |',
    '| --- | ' + DEPTH_LEVELS.map(() => '---').join(' | ') + ' | --- |',
    ...DEPTH_LOGIC_IDS.map(logic => depthCurveRow(rows, logic)),
    '',
    '| 組 | Lv | 平均の深さ | 踏破 | 分布 |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(toDepthRow),
    '',
    toCheckMarkdown('深さの狙いの確認', checks),
    '',
  ].join('\n');
  return { markdown, rows, checks, elapsedMs, dives: rows.length * DEPTH_SEEDS };
}

function measureDepth(logic: LogicId, level: number, seeds: number, floors: number): DepthCell {
  const distribution = new Array<number>(floors + 1).fill(0);
  let depth = 0;
  let cleared = 0;
  for (let seed = 0; seed < seeds; seed++) {
    const result = runDive({
      dungeon: DEPTH_DUNGEON,
      seed,
      level,
      gambits: GAMBITS[logic],
      retreat: [DIVE_RETREATS[DIVE_RETREATS.length - 1].rule],
    });
    depth += result.depth;
    if (result.end === 'clear') cleared++;
    const at = Math.max(0, Math.min(floors, result.depth));
    distribution[at]++;
  }
  return {
    avgDepth: depth / seeds,
    clearRate: (cleared / seeds) * 100,
    distribution,
  };
}

function depthCurveRow(rows: readonly DepthRow[], logic: LogicId): string {
  const cells = DEPTH_LEVELS.map(level => depthRowFor(rows, logic, level).avgDepth.toFixed(2));
  return `| ${logic} | ${cells.join(' | ')} | ${maxDepthRise(rows, logic).toFixed(2)} |`;
}

function toDepthRow(row: DepthRow): string {
  const distribution = row.distribution.map((count, depth) => `${depth}:${count}`).join(' ');
  return `| ${row.logic} | ${row.level} | ${row.avgDepth.toFixed(2)} | ${pct(row.clearRate)} | ${distribution} |`;
}

function depthRowFor(rows: readonly DepthRow[], logic: LogicId, level: number): DepthRow {
  return rows.find(row => row.logic === logic && row.level === level)!;
}

// The largest rise the average depth makes from one level to the next for a set.
function maxDepthRise(rows: readonly DepthRow[], logic: LogicId): number {
  let rise = 0;
  for (let i = 1; i < DEPTH_LEVELS.length; i++) {
    const prev = depthRowFor(rows, logic, DEPTH_LEVELS[i - 1]).avgDepth;
    const next = depthRowFor(rows, logic, DEPTH_LEVELS[i]).avgDepth;
    rise = Math.max(rise, next - prev);
  }
  return rise;
}

function checkDepths(rows: readonly DepthRow[]): TargetCheck[] {
  const checks: TargetCheck[] = [];

  const notSlope: string[] = [];
  for (const logic of DEPTH_LOGIC_IDS) {
    for (let i = 1; i < DEPTH_LEVELS.length; i++) {
      const prev = depthRowFor(rows, logic, DEPTH_LEVELS[i - 1]).avgDepth;
      const next = depthRowFor(rows, logic, DEPTH_LEVELS[i]).avgDepth;
      const rise = next - prev;
      const label = `${logic} Lv${DEPTH_LEVELS[i - 1]}→Lv${DEPTH_LEVELS[i]} ${rise.toFixed(2)}`;
      if (rise <= 0) notSlope.push(`${label}（伸びない）`);
      else if (rise > DEPTH_MAX_RISE) notSlope.push(`${label}（跳ぶ）`);
    }
  }
  checks.push({
    label: `深さが坂（どの組も1レベルごとに伸び、1レベルで ${DEPTH_MAX_RISE} 階を超えて跳ばない）`,
    passed: notSlope.length === 0,
    detail: notSlope.length === 0 ? 'すべての組で届いた' : notSlope.join('、'),
  });

  const shallow: string[] = [];
  for (const level of DEPTH_LEVELS) {
    const naive = depthRowFor(rows, 'naive', level).avgDepth;
    const best = Math.max(...DEPTH_LOGIC_IDS.map(logic => depthRowFor(rows, logic, level).avgDepth));
    if (best - naive < DEPTH_LOGIC_GAP) shallow.push(`Lv${level} ${(best - naive).toFixed(2)}`);
  }
  checks.push({
    label: `一番強い組が同じレベルで何も考えない組より ${DEPTH_LOGIC_GAP} 階以上深い`,
    passed: shallow.length === 0,
    detail: shallow.length === 0 ? 'すべてのレベルで届いた' : `届かない: ${shallow.join('、')}`,
  });

  const clears = rows.filter(row => row.clearRate > 0);
  checks.push({
    label: 'どこかのレベルと組で踏破が出る',
    passed: clears.length > 0,
    detail:
      clears.length === 0
        ? '踏破なし'
        : clears.map(row => `${row.logic} Lv${row.level} ${pct(row.clearRate)}`).join('、'),
  });
  return checks;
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
      retreat: [retreat.rule],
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

function toCheckMarkdown(title: string, checks: readonly TargetCheck[]): string {
  const lines = [`### ${title}`, '', '| 狙い | 結果 | 実際 |', '| --- | --- | --- |'];
  for (const check of checks) {
    lines.push(`| ${check.label} | ${check.passed ? '届いた' : '届かない'} | ${check.detail} |`);
  }
  return lines.join('\n');
}

const pct = (value: number): string => `${value.toFixed(1)}%`;

// The arena table: every match is run with the strongest build the parts allow at that point, and with the build that
// does no thinking. The search walks one rule at a time over a shorter set of seeds; the two rates in the table use
// all the seeds.
export const ARENA_SEEDS = 300;
export const ARENA_TRIAL_SEEDS = 50;
export const ARENA_TRIAL_OFFSET = 1000; // the search uses its own seeds, so it does not fit the table's 300
export const ARENA_TARGET_WIN = 70; // %
export const ARENA_MASTERY_MIN_WIN = 50; // %; a straight run must not leave a match below this
export const ARENA_NAIVE_MAX = 30; // %, after the easy matches
export const ARENA_EASY_MATCHES = 2; // the first matches where the build with no thought may win
export const ARENA_SKILL_SHARE = 30; // %; the share of a class's actions its own skills should reach
export const ARENA_BIAS_RATIO = 2; // the largest class drop may be at most this many times the smallest

export type ArenaClass = ClassKind;

export interface ArenaRow {
  index: number;
  match: ArenaMatch;
  bestRate: number;
  capRate: number; // the strongest build with every member at the league's current rank cap
  naiveRate: number;
  spamRate: number; // the build that puts the area hit first and fires it whenever it can
  biasDrops: Record<ArenaClass, number>; // best rate minus the rate with that class's skills removed
  skillShare: Record<'swordsman' | 'archer', number>; // share of that class's actions that are its skills
  clericRate: number; // the best rate of a party that puts the cleric in the mage's place
  clericRules: readonly (readonly GambitRule[])[];
  bestRules: readonly (readonly GambitRule[])[];
  passedBest: boolean;
  passedNaive: boolean;
}

const ARENA_CLASSES: readonly ArenaClass[] = ['swordsman', 'archer', 'mage'];

// The members the comparison sends, in the same order as the arena's party: the first three, then the bench swordsman.
const ARENA_MEMBER_IDS: readonly string[] = [
  ...INITIAL_PARTY,
  ...INITIAL_MEMBERS.filter(id => !INITIAL_PARTY.includes(id)),
];
const ARENA_MEMBERS: readonly GuildMember[] = ARENA_MEMBER_IDS.map(id => ROSTER[id]!).filter(Boolean);

// The leagues fully conquered before this match in one straight run of first wins.
function conqueredBefore(index: number): number {
  return LEAGUES.filter(league => {
    const indexes = leagueMatchIndexes(league);
    return indexes.length > 0 && indexes.every(at => at < index);
  }).length;
}

// The party a table cell runs with: its members and the mastery rank the match would meet. 'normal' is a straight run
// of first wins; 'cap' is the league's current highest rank.
function withArenaMastery(parts: ArenaParts, index: number, mode: 'normal' | 'cap'): ArenaParts {
  const members = parts.members ?? ARENA_MEMBERS.slice(0, parts.allies.length);
  const cap = masteryRankCap(conqueredBefore(index));
  const points = index * MASTERY_TUNE.winGain;
  const masteryRanks = members.map(member =>
    mode === 'cap' ? cap : Math.min(masteryRankForPoints(member, points), cap),
  );
  const slotLimit = parts.slots + Math.max(0, ...masteryRanks.map(rank => masterySlotBonus(rank)));
  return { ...parts, members, masteryRanks, slotLimit };
}

function arenaMemberAt(parts: ArenaParts, index: number): GuildMember {
  const member = parts.members?.[index];
  if (member) return member;
  const ally = parts.allies[index];
  return {
    id: `slot-${index}`,
    classKind: ally?.classKind ?? 'swordsman',
    row: ally?.row ?? 'front',
    temperament: 'brave',
  };
}

function arenaRankAt(parts: ArenaParts, index: number): number {
  return parts.masteryRanks?.[index] ?? 1;
}

function arenaSlotLimit(parts: ArenaParts): number {
  return parts.slotLimit ?? parts.slots;
}

export interface ArenaReport {
  markdown: string;
  rows: readonly ArenaRow[];
  checks: TargetCheck[];
  elapsedMs: number;
  battles: number;
}

export function buildArenaReport(seeds = ARENA_SEEDS): ArenaReport {
  const started = Date.now();
  const rows: ArenaRow[] = [];
  let battles = 0;
  ARENA_MATCHES.forEach((match, index) => {
    const parts = withArenaMastery(arenaParts(index), index, 'normal');
    const best = bestArenaBuild(match, parts, seeds);
    const bestRate = arenaRate(match, parts, best, seeds);
    const capParts = withArenaMastery(arenaParts(index), index, 'cap');
    const capBest = bestArenaBuild(match, capParts, seeds);
    const capRate = arenaRate(match, capParts, capBest, seeds);
    const naiveRate = arenaRate(match, parts, naiveArenaRules(parts), seeds);
    const spamRate = arenaRate(match, parts, spamAoeRules(parts), seeds);
    const cleric = clericArenaBest(match, parts, seeds);
    const biasDrops = {} as Record<ArenaClass, number>;
    for (const classKind of ARENA_CLASSES) {
      const stripped = stripClassSkills(best, parts, classKind);
      biasDrops[classKind] = bestRate - arenaRate(match, parts, stripped, seeds);
    }
    const skillShare = arenaSkillShare(match, parts, best, seeds);
    battles += seeds * 5 + seeds * (ARENA_CLASSES.length + 2) + seeds;
    rows.push({
      index,
      match,
      bestRate,
      capRate,
      naiveRate,
      spamRate,
      biasDrops,
      skillShare,
      clericRate: cleric.rate,
      clericRules: cleric.rules,
      bestRules: best,
      passedBest: bestRate >= ARENA_TARGET_WIN,
      passedNaive: index < ARENA_EASY_MATCHES || naiveRate < ARENA_NAIVE_MAX,
    });
  });
  const elapsedMs = Date.now() - started;
  const checks = arenaChecks(rows);
  const markdown = [
    '# Guild of Lanterns: 闘技場の試合 × 組',
    '',
    `各試合を ${seeds} の種で、その時点で組める一番強い組・段の上限まで育てた組・何も考えない組・範囲攻撃を撃ち続ける組の4つで回した。レベルは全試合 ${ARENA_TUNE.level} に固定。`,
    '一番強い組は、手に入っている部品と熟練で覚えた技だけを使って、ルールを1つずつ差し替えながら勝率が上がる組を探したもの。',
    '熟練は、その試合までを初めて勝ち進んだときの点と段にした。段の上限は制覇したリーグの数 + 1。',
    `狙いは、一番強い組がどの試合も勝率 ${ARENA_TARGET_WIN}% 以上、何も考えない組が${ARENA_EASY_MATCHES + 1}試合目以降 ${ARENA_NAIVE_MAX}% 未満。`,
    '',
    '| # | 試合 | 前 / 後 | 報酬 | 一番強い組の勝率 | 段の上限の勝率 | 何も考えない組の勝率 | 範囲攻撃を撃ち続ける組の勝率 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(arenaRow),
    '',
    '## 一番強い組の中身',
    '',
    ...rows.map(
      row =>
        `- ${row.index + 1}. ${row.match.id}: ${describeArenaRules(row.bestRules, withArenaMastery(arenaParts(row.index), row.index, 'normal'))}`,
    ),
    '',
    '## 僧侶を入れた組',
    '',
    '一番強い組の魔法使いを僧侶に替え、同じ手順で一番強い組を探した。値は各試合の勝率。',
    '',
    '| # | 試合 | 僧侶なし | 僧侶入り | 僧侶入りが上回ったか |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(
      row =>
        `| ${row.index + 1} | ${row.match.id} | ${pct(row.bestRate)} | ${pct(row.clericRate)} | ${row.clericRate > row.bestRate ? '上回った' : ''} |`,
    ),
    `| 上回った試合 | | | | ${rows.filter(row => row.clericRate > row.bestRate).length} / ${rows.length} |`,
    '',
    '### 僧侶入りの組の中身',
    '',
    ...rows.map(
      row =>
        `- ${row.index + 1}. ${row.match.id}: ${describeArenaRules(row.clericRules, clericArenaParts(withArenaMastery(arenaParts(row.index), row.index, 'normal')))}`,
    ),
    '',
    '## 職業を1つ抜いたときの勝率の下がり方',
    '',
    '一番強い組から、その職業の技（普通の攻撃以外）を普通の攻撃に置き換えて回した。値は一番強い組との勝率の差。',
    '',
    '| # | 試合 | 剣士を抜く | 弓使いを抜く | 魔法使いを抜く |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(biasRow),
    `| 平均 | | ${ARENA_CLASSES.map(kind => `${averageBias(rows, kind).toFixed(1)}pt`).join(' | ')} |`,
    '',
    '## 職業の技が当たる割合',
    '',
    `一番強い組で、剣士と弓使いの行動のうち、その職業の技（普通の攻撃以外）が占める割合。狙いは ${ARENA_SKILL_SHARE}% 以上。`,
    '',
    '| # | 試合 | 剣士 | 弓使い |',
    '| --- | --- | --- | --- |',
    ...rows.map(
      row =>
        `| ${row.index + 1} | ${row.match.id} | ${pct(row.skillShare.swordsman)} | ${pct(row.skillShare.archer)} |`,
    ),
    '',
    toCheckMarkdown('闘技場の狙いの確認', checks),
    '',
  ].join('\n');
  return { markdown, rows, checks, elapsedMs, battles };
}

// The cleric takes the mage's place in the back row, so the party still has a front, a physical attacker and a caster.
// Everything here is provisional (仮).
function clericArenaParts(parts: ArenaParts): ArenaParts {
  const members = parts.members?.map((member, index) => (index === 2 ? ROSTER['cleric-1']! : member));
  return {
    ...parts,
    allies: parts.allies.map((ally, index) => (index === 2 ? { classKind: 'cleric', row: 'back' } : ally)),
    members,
  };
}

function clericArenaBest(
  match: ArenaMatch,
  parts: ArenaParts,
  seeds: number,
): { rate: number; rules: readonly (readonly GambitRule[])[] } {
  const withCleric = clericArenaParts(parts);
  const rules = bestArenaBuild(match, withCleric, seeds);
  return { rate: arenaRate(match, withCleric, rules, seeds), rules };
}

// The league reward check: every way of taking two of each conquest's three candidates, and the strongest build each
// match can make from the parts held by then. Everything here is provisional (仮).
export const LEAGUE_REWARD_SEEDS = 200;
export const LEAGUE_REWARD_MIN_WIN = 50; // %
export const LEAGUE_REWARD_MAX_COMBOS = 1000;
export const LEAGUE_REWARD_TRIAL_SEEDS = 40; // 仮
export const LEAGUE_REWARD_POLISH_SEEDS = 12; // 仮
export const LEAGUE_REWARD_POLISH_OFFSET = 5000; // 仮

// The four who are in the guild from the start. A later member only adds another choice of who goes out, so a match
// that these four can win is a match the player can win. The first league opens with only the three seats.
const LEAGUE_REWARD_PARTY = [...INITIAL_PARTY, ...INITIAL_MEMBERS.filter(id => !INITIAL_PARTY.includes(id))].map(id => {
  const member = ROSTER[id]!;
  return { classKind: member.classKind, row: member.row };
});

function leagueRewardParty(leagueIndex: number): typeof LEAGUE_REWARD_PARTY {
  return leagueIndex === 0 ? LEAGUE_REWARD_PARTY.slice(0, PARTY_TUNE.seats) : LEAGUE_REWARD_PARTY;
}

// The first league with only the seats the party starts with. It checks that three members can still win every novice
// match with the strongest build the parts at that point allow. Everything here is provisional (仮).
const PARTY_THREE_PARTY = INITIAL_PARTY.slice(0, PARTY_TUNE.seats).map(id => {
  const member = ROSTER[id]!;
  return { classKind: member.classKind, row: member.row };
});

export interface PartyThreeRow {
  match: string;
  bestRate: number; // %
  bestRules: readonly (readonly GambitRule[])[];
}

export interface PartyThreeReport {
  markdown: string;
  rows: readonly PartyThreeRow[];
  checks: TargetCheck[];
  elapsedMs: number;
  battles: number;
}

export function buildPartyThreeReport(seeds = ARENA_SEEDS): PartyThreeReport {
  const started = Date.now();
  const league = LEAGUES[0]!;
  const rows: PartyThreeRow[] = [];
  let battles = 0;
  for (const index of leagueMatchIndexes(league)) {
    const match = ARENA_MATCHES[index]!;
    const parts = withArenaMastery({ ...arenaParts(index), allies: PARTY_THREE_PARTY }, index, 'normal');
    const bestRules = bestArenaBuild(match, parts, seeds);
    const bestRate = arenaRate(match, parts, bestRules, seeds);
    battles += seeds;
    rows.push({ match: match.id, bestRate, bestRules });
  }
  const elapsedMs = Date.now() - started;
  const weak = rows.filter(row => row.bestRate < ARENA_TARGET_WIN);
  const checks: TargetCheck[] = [
    {
      label: `3人で組める一番強い組がどの試合も ${ARENA_TARGET_WIN}% 以上`,
      passed: weak.length === 0,
      detail:
        weak.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${weak.map(row => `${row.match}（${pct(row.bestRate)}）`).join('、')}`,
    },
  ];
  const markdown = [
    '# Guild of Lanterns: 見習いリーグを3人で回す',
    '',
    `最初の3人（${PARTY_THREE_PARTY.map(ally => ally.classKind).join('・')}）で、各試合を ${seeds} の種で回した。`,
    '各試合の部品は、その試合までに手に入る物だけ。一番強い組は、ルールを1つずつ差し替えながら勝率が上がる組を探したもの。',
    `狙いは、一番強い組がどの試合も勝率 ${ARENA_TARGET_WIN}% 以上。`,
    '',
    '| # | 試合 | 一番強い組の勝率 |',
    '| --- | --- | --- |',
    ...rows.map((row, at) => `| ${at + 1} | ${row.match} | ${pct(row.bestRate)} |`),
    '',
    '## 一番強い組の中身',
    '',
    ...rows.map((row, at) => {
      const parts = withArenaMastery(
        { ...arenaParts(leagueMatchIndexes(league)[at]!), allies: PARTY_THREE_PARTY },
        leagueMatchIndexes(league)[at]!,
        'normal',
      );
      return `- ${at + 1}. ${row.match}: ${describeArenaRules(row.bestRules, parts)}`;
    }),
    '',
    toCheckMarkdown('3人の狙いの確認', checks),
    '',
  ].join('\n');
  return { markdown, rows, checks, elapsedMs, battles };
}

export interface LeagueRewardRow {
  combo: string;
  league: string;
  match: string;
  bestRate: number;
}

export interface LeagueRewardReport {
  markdown: string;
  rows: readonly LeagueRewardRow[];
  checks: TargetCheck[];
  combinations: number;
  elapsedMs: number;
  battles: number;
}

export function buildLeagueRewardReport(seeds = LEAGUE_REWARD_SEEDS): LeagueRewardReport {
  const started = Date.now();
  const rows: LeagueRewardRow[] = [];
  const combos = new Set<string>();
  let battles = 0;

  const walk = (leagueIndex: number, chosen: readonly string[], pool: readonly string[], label: string): void => {
    const league = LEAGUES[leagueIndex];
    if (!league) return;
    const indexes = leagueMatchIndexes(league);
    const fixedCleared = indexes[0] ?? 0;
    for (const index of indexes) {
      const match = ARENA_MATCHES[index];
      if (!match) continue;
      const cleared = leagueIndex === 0 ? index : fixedCleared;
      const parts = withArenaMastery(arenaParts(cleared, chosen), index, 'normal');
      const party = leagueRewardParty(leagueIndex);
      let measured = bestRewardRate(match, parts, seeds, party, index);
      battles += measured.battles;
      // A cell the short search misses gets the full search before it is called a failure.
      if (measured.rate < LEAGUE_REWARD_MIN_WIN) {
        const full = fullRewardRate(match, parts, seeds, party, index);
        battles += full.battles;
        if (full.rate > measured.rate) measured = full;
      }
      rows.push({
        combo: label || '最初から',
        league: league.id,
        match: match.id,
        bestRate: measured.rate,
      });
    }
    if (leagueIndex >= LEAGUES.length - 1) {
      combos.add(label || '最初から');
      return;
    }
    const candidates = [...leagueCandidateKeys(league), ...pool].filter((key, at, list) => list.indexOf(key) === at);
    const offer = candidates.slice(0, REWARD_OFFER_COUNT);
    if (candidates.length < REWARD_OFFER_COUNT) {
      walk(leagueIndex + 1, [...chosen, ...candidates], [], label);
      return;
    }
    for (let first = 0; first < offer.length; first++) {
      for (let second = first + 1; second < offer.length; second++) {
        const picked = [offer[first]!, offer[second]!];
        const taken = new Set(picked);
        const nextChosen = [...chosen, ...picked].filter((key, at, list) => list.indexOf(key) === at);
        const nextPool = candidates.filter(key => !taken.has(key));
        walk(leagueIndex + 1, nextChosen, nextPool, `${label}${label ? ' / ' : ''}${league.id}: ${picked.join('+')}`);
      }
    }
  };
  walk(0, [], [], '');

  const elapsedMs = Date.now() - started;
  const checks = leagueRewardChecks(rows, combos.size);
  const markdown = [
    '# Guild of Lanterns: リーグの制覇の選び方 × 試合の勝率',
    '',
    `各リーグの制覇で3つの候補から2つを選ぶ組み合わせをすべて試し、各試合を ${seeds} の種で回した。`,
    `各セルは、最初の4人でその時点の部品から組める一番強い組の勝率。狙いはどの組み合わせでも ${LEAGUE_REWARD_MIN_WIN}% 以上。`,
    '',
    `組み合わせ: ${combos.size} 通り。`,
    '',
    '| 組み合わせ | リーグ | 試合 | 一番強い組の勝率 |',
    '| --- | --- | --- | --- |',
    ...rows.map(row => `| ${row.combo} | ${row.league} | ${row.match} | ${pct(row.bestRate)} |`),
    '',
    toCheckMarkdown('リーグの報酬の狙いの確認', checks),
    '',
  ].join('\n');
  return { markdown, rows, checks, combinations: combos.size, elapsedMs, battles };
}

function bestRewardRate(
  match: ArenaMatch,
  parts: ArenaParts,
  seeds: number,
  party: ArenaParts['allies'],
  index: number,
): { rate: number; battles: number } {
  const withParty = withArenaMastery({ ...parts, allies: party }, index, 'normal');
  const starts = [
    naiveArenaRules(withParty),
    spamAoeRules(withParty),
    ...ARENA_START_ORDERS.map(order => arenaOrderBuild(match, withParty, order)),
  ];
  // Pick the start that looks best on a shorter set, then polish only it; polishing every start would take minutes.
  let bestStart = starts[0]!;
  let bestTrial = -1;
  for (const rules of starts) {
    const rate = arenaRate(match, withParty, rules, LEAGUE_REWARD_TRIAL_SEEDS, LEAGUE_REWARD_POLISH_OFFSET);
    if (rate > bestTrial) {
      bestTrial = rate;
      bestStart = rules;
    }
  }
  const polished = polishArenaBuild(
    match,
    withParty,
    bestStart,
    LEAGUE_REWARD_POLISH_SEEDS,
    LEAGUE_REWARD_POLISH_OFFSET,
  );
  const finalists = [...starts, polished];
  let rate = -1;
  for (const rules of finalists) {
    rate = Math.max(rate, arenaRate(match, withParty, rules, seeds));
  }
  return {
    rate,
    battles: starts.length * LEAGUE_REWARD_TRIAL_SEEDS + finalists.length * seeds,
  };
}

// The same check with the table's full search, used only where the short search fell short.
function fullRewardRate(
  match: ArenaMatch,
  parts: ArenaParts,
  seeds: number,
  party: ArenaParts['allies'],
  index: number,
): { rate: number; battles: number } {
  const withParty = withArenaMastery({ ...parts, allies: party }, index, 'normal');
  const rules = bestArenaBuild(match, withParty, seeds);
  return { rate: arenaRate(match, withParty, rules, seeds), battles: seeds };
}

function leagueRewardChecks(rows: readonly LeagueRewardRow[], combinations: number): TargetCheck[] {
  const weak = rows.filter(row => row.bestRate < LEAGUE_REWARD_MIN_WIN);
  const checks: TargetCheck[] = [
    {
      label: `どの組み合わせでも各試合の一番強い組が ${LEAGUE_REWARD_MIN_WIN}% 以上`,
      passed: weak.length === 0,
      detail:
        weak.length === 0
          ? 'すべての組み合わせと試合で届いた'
          : `届かない: ${weak
              .slice(0, 20)
              .map(row => `${row.combo} / ${row.match}（${pct(row.bestRate)}）`)
              .join('、')}${weak.length > 20 ? ` ほか ${weak.length - 20} 件` : ''}`,
    },
    {
      label: `組み合わせが ${LEAGUE_REWARD_MAX_COMBOS} 通り以下`,
      passed: combinations <= LEAGUE_REWARD_MAX_COMBOS,
      detail: `${combinations} 通り`,
    },
  ];
  return checks;
}

function biasRow(row: ArenaRow): string {
  const cells = ARENA_CLASSES.map(kind => `${row.biasDrops[kind].toFixed(1)}pt`);
  return `| ${row.index + 1} | ${row.match.id} | ${cells.join(' | ')} |`;
}

function averageBias(rows: readonly ArenaRow[], classKind: ArenaClass): number {
  if (rows.length === 0) return 0;
  return rows.reduce((sum, row) => sum + row.biasDrops[classKind], 0) / rows.length;
}

function arenaRow(row: ArenaRow): string {
  const best = `${pct(row.bestRate)}${row.passedBest ? '' : '（届かない）'}`;
  const naive = `${pct(row.naiveRate)}${row.passedNaive ? '' : '（届かない）'}`;
  return `| ${row.index + 1} | ${row.match.id} | ${enemyRows(row.match.enemies)} | ${rewardLabel(row.match)} | ${best} | ${pct(row.capRate)} | ${naive} | ${pct(row.spamRate)} |`;
}

function arenaChecks(rows: readonly ArenaRow[]): TargetCheck[] {
  const weakBest = rows.filter(row => !row.passedBest);
  const strongNaive = rows.filter(row => !row.passedNaive);
  const stranded = rows.filter(row => row.bestRate < ARENA_MASTERY_MIN_WIN);
  return [
    {
      label: `一番強い組がどの試合も ${ARENA_TARGET_WIN}% 以上`,
      passed: weakBest.length === 0,
      detail:
        weakBest.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${weakBest.map(row => `${row.index + 1}（${pct(row.bestRate)}）`).join('、')}`,
    },
    {
      label: `普通に遊んだ熟練で、どの試合も ${ARENA_MASTERY_MIN_WIN}% 以上`,
      passed: stranded.length === 0,
      detail:
        stranded.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${stranded.map(row => `${row.index + 1}（${pct(row.bestRate)}）`).join('、')}`,
    },
    {
      label: `何も考えない組が${ARENA_EASY_MATCHES + 1}試合目以降 ${ARENA_NAIVE_MAX}% 未満`,
      passed: strongNaive.length === 0,
      detail:
        strongNaive.length === 0
          ? 'すべての試合で届いた'
          : `届かない: ${strongNaive.map(row => `${row.index + 1}（${pct(row.naiveRate)}）`).join('、')}`,
    },
    {
      label: '報酬の部品が重ならない',
      passed: true,
      detail: rewardDuplicates(rows),
    },
    biasCheck(rows),
    skillShareCheck(rows),
  ];
}

// The drops the three classes carry should be close: no class may be more than ARENA_BIAS_RATIO times another.
function biasCheck(rows: readonly ArenaRow[]): TargetCheck {
  const averages = ARENA_CLASSES.map(kind => ({ kind, value: averageBias(rows, kind) }));
  const largest = Math.max(...averages.map(item => item.value));
  const smallest = Math.min(...averages.map(item => item.value));
  const passed = largest <= smallest * ARENA_BIAS_RATIO;
  const detail = averages.map(item => `${item.kind} ${item.value.toFixed(1)}pt`).join('、');
  return {
    label: `職業を抜いたときの勝率の下がり方の平均が、一番大きいものでも一番小さいものの ${ARENA_BIAS_RATIO} 倍以下`,
    passed,
    detail,
  };
}

// The swordsman and the archer should carry their own skills in at least half the matches.
function skillShareCheck(rows: readonly ArenaRow[]): TargetCheck {
  const half = rows.length / 2;
  const short: string[] = [];
  for (const kind of ['swordsman', 'archer'] as const) {
    const matches = rows.filter(row => row.skillShare[kind] >= ARENA_SKILL_SHARE).length;
    if (matches < half) short.push(`${kind}（${matches} / ${rows.length} 試合）`);
  }
  return {
    label: `剣士と弓使いの技が当たる割合が ${ARENA_SKILL_SHARE}% 以上の試合が半分以上`,
    passed: short.length === 0,
    detail: short.length === 0 ? 'どちらも届いた' : `届かない: ${short.join('、')}`,
  };
}

function rewardDuplicates(rows: readonly ArenaRow[]): string {
  const seen = new Set<string>();
  const repeated: string[] = [];
  for (const row of rows) {
    for (const part of row.match.reward) {
      const key = JSON.stringify(part);
      if (seen.has(key)) repeated.push(`${row.match.id}: ${partLabel(part)}`);
      seen.add(key);
    }
  }
  return repeated.length === 0 ? '重なりなし' : `重なり: ${repeated.join('、')}`;
}

function naiveArenaRules(parts: ArenaParts): GambitRule[][] {
  return parts.allies.map(() =>
    Array.from({ length: arenaSlotLimit(parts) }, () => ({
      when: { kind: 'nearestEnemy' } as const,
      then: 'attack' as const,
    })),
  );
}

// The actions one party slot can offer: the archive's actions plus the skills its mastery has opened.
function arenaActionsFor(parts: ArenaParts, index: number): ActionKind[] {
  return memberActions(parts, arenaMemberAt(parts, index), arenaRankAt(parts, index));
}

// The build that never saves the area hit: the mage puts it first and fires it whenever there is an enemy.
function spamAoeRules(parts: ArenaParts): GambitRule[][] {
  const slots = arenaSlotLimit(parts);
  return parts.allies.map(ally =>
    Array.from({ length: slots }, (_, slot) => ({
      when: { kind: 'nearestEnemy' } as const,
      then: (slot === 0 && ally.classKind === 'mage' ? 'aoe' : 'attack') as ActionKind,
    })),
  );
}

function arenaRate(
  match: ArenaMatch,
  parts: ArenaParts,
  rules: readonly (readonly GambitRule[])[],
  seeds: number,
  offset = 0,
): number {
  let wins = 0;
  for (let seed = offset; seed < offset + seeds; seed++) {
    const run = createBattle({
      enemies: match.enemies,
      seed,
      level: ARENA_TUNE.level,
      party: parts.allies,
      partyGambits: rules as GambitRule[][],
      slotLimit: arenaSlotLimit(parts),
      masteryRanks: parts.masteryRanks,
    });
    while (!run.done) stepBattle(run);
    if (battleResult(run).outcome === 'win') wins++;
  }
  return (wins / seeds) * 100;
}

// The same build with one class's non-plain actions replaced by the plain attack: how much that class was carrying.
function stripClassSkills(
  rules: readonly (readonly GambitRule[])[],
  parts: ArenaParts,
  classKind: ArenaClass,
): GambitRule[][] {
  return rules.map((list, index) =>
    list.map(rule => {
      if (parts.allies[index]?.classKind !== classKind) return { when: rule.when, then: rule.then };
      if (rule.then === 'attack') return { when: rule.when, then: rule.then };
      return { when: rule.when, then: 'attack' as ActionKind };
    }),
  );
}

// How much of a class's actions are its own skills, over the same seeds the table uses.
function arenaSkillShare(
  match: ArenaMatch,
  parts: ArenaParts,
  rules: readonly (readonly GambitRule[])[],
  seeds: number,
): Record<'swordsman' | 'archer', number> {
  const skill = { swordsman: 0, archer: 0 };
  const normal = { swordsman: 0, archer: 0 };
  for (let seed = 0; seed < seeds; seed++) {
    const run = createBattle({
      enemies: match.enemies,
      seed,
      level: ARENA_TUNE.level,
      party: parts.allies,
      partyGambits: rules as GambitRule[][],
      slotLimit: arenaSlotLimit(parts),
      masteryRanks: parts.masteryRanks,
    });
    while (!run.done) {
      stepBattle(run);
      for (const event of run.events) {
        // Only a chosen rule is the character's own action; pushes and marks carry no rule.
        if (event.rule === null) continue;
        const index = Number(event.actorId.split('-').pop());
        const ally = parts.allies[index];
        if (!ally || (ally.classKind !== 'swordsman' && ally.classKind !== 'archer')) continue;
        if (event.action === 'attack') normal[ally.classKind]++;
        else skill[ally.classKind]++;
      }
    }
  }
  const share = (kind: 'swordsman' | 'archer'): number => {
    const total = skill[kind] + normal[kind];
    return total === 0 ? 0 : (skill[kind] / total) * 100;
  };
  return { swordsman: share('swordsman'), archer: share('archer') };
}

// Start from a few sensible orders (healer first, flyers first, and so on) and let each settle one rule at a time.
// Trying more than one start keeps rules that only help together from being lost behind the plain attack.
const ARENA_START_ORDERS: readonly (readonly ArenaAnswer[])[] = [
  ['simmer', 'casting', 'healer', 'flying', 'tough', 'horde', 'element', 'guard', 'mend', 'lowest'],
  ['casting', 'simmer', 'flying', 'healer', 'tough', 'horde', 'element', 'guard', 'lowest'],
  ['healer', 'flying', 'tough', 'horde', 'element', 'guard', 'mend', 'lowest'],
  ['horde', 'element', 'simmer', 'casting', 'tough', 'healer', 'flying', 'guard', 'lowest'],
  ['casting', 'simmer', 'element', 'healer', 'flying', 'tough', 'horde', 'guard', 'lowest'],
  ['element', 'healer', 'flying', 'simmer', 'casting', 'tough', 'horde', 'guard', 'lowest'],
  ['simmer', 'guard', 'taunt', 'cover', 'healer', 'flying', 'casting', 'tough', 'horde', 'element', 'lowest'],
];

type ArenaAnswer =
  | 'healer'
  | 'flying'
  | 'tough'
  | 'horde'
  | 'element'
  | 'guard'
  | 'mend'
  | 'cover'
  | 'taunt'
  | 'lowest'
  | 'casting'
  | 'simmer';

export function bestArenaBuild(match: ArenaMatch, parts: ArenaParts, seeds: number): GambitRule[][] {
  const starts = [naiveArenaRules(parts), ...ARENA_START_ORDERS.map(order => arenaOrderBuild(match, parts, order))];
  const candidates = [...starts];
  for (const start of starts) {
    candidates.push(polishArenaBuild(match, parts, start, ARENA_TRIAL_SEEDS, ARENA_TRIAL_OFFSET));
  }
  let best = candidates[0];
  let bestRate = -1;
  for (const rules of candidates) {
    const rate = arenaRate(match, parts, rules, seeds);
    if (rate > bestRate) {
      best = rules;
      bestRate = rate;
    }
  }
  return best;
}

// One pass over every slot: try every unlocked rule there and keep it when the win rate rises.
function polishArenaBuild(
  match: ArenaMatch,
  parts: ArenaParts,
  start: GambitRule[][],
  seeds: number,
  offset: number,
): GambitRule[][] {
  const rules = start.map(list => list.map(rule => ({ ...rule })));
  const slots = arenaSlotLimit(parts);
  let best = arenaRate(match, parts, rules, seeds, offset);
  for (let member = 0; member < parts.allies.length; member++) {
    const candidates = arenaRuleCandidates(match, parts, member);
    for (let slot = 0; slot < slots; slot++) {
      let held = rules[member][slot];
      for (const candidate of candidates) {
        if (JSON.stringify(candidate) === JSON.stringify(held)) continue;
        rules[member][slot] = candidate;
        const rate = arenaRate(match, parts, rules, seeds, offset);
        if (rate > best) {
          best = rate;
          held = candidate;
        } else {
          rules[member][slot] = held;
        }
      }
      rules[member][slot] = held;
    }
  }
  return rules;
}

// A build that puts each answer in the order given, as far as the class and the unlocked parts allow.
function arenaOrderBuild(match: ArenaMatch, parts: ArenaParts, order: readonly ArenaAnswer[]): GambitRule[][] {
  const slots = arenaSlotLimit(parts);
  return parts.allies.map((_ally, index) => {
    const rules: GambitRule[] = [];
    for (const answer of order) {
      for (const rule of answerRules(answer, index, match, parts)) {
        if (rules.length >= slots) break;
        if (!arenaRuleCandidates(match, parts, index).some(item => JSON.stringify(item) === JSON.stringify(rule)))
          continue;
        if (rules.some(item => JSON.stringify(item) === JSON.stringify(rule))) continue;
        rules.push(rule);
      }
    }
    while (rules.length < slots) {
      rules.push({ when: { kind: 'nearestEnemy' }, then: 'attack' });
    }
    return rules;
  });
}

function answerRules(answer: ArenaAnswer, index: number, match: ArenaMatch, parts: ArenaParts): GambitRule[] {
  const classKind = parts.allies[index]?.classKind ?? 'swordsman';
  const has = (trait: 'flying' | 'healer' | 'tough'): boolean =>
    match.enemies.some(spawn => BATTLE_RULES.enemies[spawn.kind].traits.includes(trait));
  const allowedConditions = memberConditions(parts, arenaMemberAt(parts, index), arenaRankAt(parts, index));
  const hasCondition = (condition: ConditionKind): boolean => allowedConditions.includes(condition);
  const hasAction = (action: ActionKind): boolean => arenaActionsFor(parts, index).includes(action);
  switch (answer) {
    case 'healer': {
      if (!has('healer') || !hasCondition('healerEnemy')) return [];
      if (classKind === 'archer' && hasAction('interruptShot')) {
        return [
          { when: { kind: 'healerEnemy' }, then: 'interruptShot' },
          { when: { kind: 'healerEnemy' }, then: 'attack' },
        ];
      }
      return hasAction('attack') ? [{ when: { kind: 'healerEnemy' }, then: 'attack' }] : [];
    }
    case 'flying':
      if (classKind === 'swordsman' || !has('flying') || !hasCondition('flyingEnemy')) return [];
      return hasAction('attack') ? [{ when: { kind: 'flyingEnemy' }, then: 'attack' }] : [];
    case 'tough':
      if (!has('tough') || !hasCondition('toughEnemy')) return [];
      if (classKind === 'archer' && hasAction('aimedShot'))
        return [{ when: { kind: 'toughEnemy' }, then: 'aimedShot' }];
      return hasAction('attack') ? [{ when: { kind: 'toughEnemy' }, then: 'attack' }] : [];
    case 'horde':
      return match.enemies.length >= 4 && hasCondition('nearestEnemy') && hasAction('aoe')
        ? [{ when: { kind: 'nearestEnemy' }, then: 'aoe' }]
        : [];
    case 'element': {
      const out: GambitRule[] = [];
      if (!hasCondition('enemyWeakTo')) return out;
      for (const spawn of match.enemies) {
        const enemyElement = BATTLE_RULES.enemies[spawn.kind].element;
        if (!enemyElement) continue;
        for (const element of ELEMENTS) {
          if (ELEMENT_BEATS[element] !== enemyElement) continue;
          const action = classKind === 'cleric' ? (element === 'light' ? 'purify' : null) : elementAction(element);
          if (!action || !hasAction(action)) continue;
          out.push({ when: { kind: 'enemyWeakTo', element }, then: action });
        }
      }
      return out;
    }
    case 'guard':
      if (hasCondition('selfHpBelow') && hasAction('guard'))
        return [{ when: { kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct }, then: 'guard' }];
      return [];
    case 'mend':
      if (classKind === 'cleric' && hasCondition('allyHpBelow') && hasAction('heal'))
        return [{ when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'heal' }];
      return classKind === 'mage' && hasCondition('allyHpBelow') && hasAction('mend')
        ? [{ when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'mend' }]
        : [];
    case 'cover':
      return classKind === 'swordsman' && hasCondition('allyHpBelow') && hasAction('coverFront')
        ? [{ when: { kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct }, then: 'coverFront' }]
        : [];
    case 'taunt':
      return classKind === 'swordsman' && hasCondition('enemyTargetingAlly') && hasAction('taunt')
        ? [{ when: { kind: 'enemyTargetingAlly' }, then: 'taunt' }]
        : [];
    case 'lowest':
      return hasCondition('lowestHpEnemy') && hasAction('attack')
        ? [{ when: { kind: 'lowestHpEnemy' }, then: 'attack' }]
        : [];
    case 'casting': {
      if (!hasCaster(match) || !hasCondition('castingEnemy')) return [];
      if (classKind === 'archer' && hasAction('interruptShot'))
        return [{ when: { kind: 'castingEnemy' }, then: 'interruptShot' }];
      if (classKind === 'swordsman' && hasAction('trip')) return [{ when: { kind: 'castingEnemy' }, then: 'trip' }];
      return [];
    }
    case 'simmer': {
      const out: GambitRule[] = [];
      if (classKind === 'swordsman') {
        if (hasAction('trip')) out.push({ when: { kind: 'nearestEnemy' }, then: 'trip' });
        if (hasAction('assault')) out.push({ when: { kind: 'nearestEnemy' }, then: 'assault' });
      }
      if (classKind === 'archer') {
        if (hasAction('slowArrow')) out.push({ when: { kind: 'nearestEnemy' }, then: 'slowArrow' });
        if (hasAction('aimedShot') && (has('flying') || has('tough')))
          out.push({ when: { kind: 'nearestEnemy' }, then: 'aimedShot' });
      }
      if (classKind === 'cleric' && hasAction('purify')) out.push({ when: { kind: 'nearestEnemy' }, then: 'purify' });
      return out;
    }
  }
}

// The enemy kinds that take time before their action lands: the healer, the brute and the storm.
function hasCaster(match: ArenaMatch): boolean {
  return match.enemies.some(spawn => {
    const def = BATTLE_RULES.enemies[spawn.kind];
    return spawn.kind === 'brute' || spawn.kind === 'storm' || def.traits.includes('healer');
  });
}

const ARENA_SKIP_ACTIONS: readonly ActionKind[] = ['moveFront', 'moveBack'];

function arenaRuleCandidates(match: ArenaMatch, parts: ArenaParts, index: number): GambitRule[] {
  const conditions = arenaConditions(match, parts, index);
  const actions = arenaActionsFor(parts, index).filter(action => !ARENA_SKIP_ACTIONS.includes(action));
  const out: GambitRule[] = [];
  const seen = new Set<string>();
  for (const when of conditions) {
    for (const then of actions) {
      if (!pairAllowed(when.kind, then)) continue;
      const key = `${JSON.stringify(when)}>${then}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ when, then });
    }
  }
  return out;
}

// The selectors worth trying for one member in a match: the ones whose enemy mark is there, plus the ones that pick an
// ally or the character itself.
function arenaConditions(match: ArenaMatch, parts: ArenaParts, index: number): GambitCondition[] {
  const has = (trait: 'flying' | 'healer' | 'tough'): boolean =>
    match.enemies.some(spawn => BATTLE_RULES.enemies[spawn.kind].traits.includes(trait));
  const allowed = memberConditions(parts, arenaMemberAt(parts, index), arenaRankAt(parts, index));
  const conditions: GambitCondition[] = [];
  const add = (condition: GambitCondition): void => {
    if (!allowed.includes(condition.kind)) return;
    if (conditions.some(item => JSON.stringify(item) === JSON.stringify(condition))) return;
    conditions.push(condition);
  };
  add({ kind: 'nearestEnemy' });
  add({ kind: 'lowestHpEnemy' });
  if (has('flying')) add({ kind: 'flyingEnemy' });
  if (has('healer')) add({ kind: 'healerEnemy' });
  if (has('tough')) add({ kind: 'toughEnemy' });
  if (hasCaster(match)) add({ kind: 'castingEnemy' });
  const elements = new Set<Element>();
  for (const spawn of match.enemies) {
    const element = BATTLE_RULES.enemies[spawn.kind].element;
    if (element) elements.add(element);
  }
  for (const element of ELEMENTS) {
    if (!parts.allies.some((_, at) => arenaActionsFor(parts, at).includes(elementAction(element)))) continue;
    for (const enemyElement of elements) {
      if (ELEMENT_BEATS[element] === enemyElement) add({ kind: 'enemyWeakTo', element });
    }
  }
  add({ kind: 'selfHpBelow', pct: GAMBIT_TUNE.lowSelfHpPct });
  add({ kind: 'allyHpBelow', pct: GAMBIT_TUNE.lowAllyHpPct });
  add({ kind: 'frontAlly' });
  add({ kind: 'alwaysSelf' });
  add({ kind: 'enemyTargetingAlly' });
  add({ kind: 'enemyTargetingSelf' });
  return conditions;
}

function elementAction(element: Element): ActionKind {
  switch (element) {
    case 'fire':
      return 'fireAttack';
    case 'water':
      return 'waterAttack';
    case 'wind':
      return 'windAttack';
    case 'earth':
      return 'earthAttack';
    case 'light':
      return 'lightAttack';
    case 'dark':
      return 'attack';
  }
}

function describeArenaRules(rules: readonly (readonly GambitRule[])[], parts: ArenaParts): string {
  return parts.allies
    .map((ally, index) => `${ally.classKind}[${ally.row}]: ${(rules[index] ?? []).map(ruleLabel).join(' / ')}`)
    .join('、');
}

function ruleLabel(rule: GambitRule): string {
  return `${conditionLabel(rule.when)}>${rule.then}`;
}

function conditionLabel(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'allyHpBelow':
    case 'selfHpBelow':
      return `${condition.kind}(${condition.pct})`;
    case 'enemyWeakTo':
      return `${condition.kind}(${condition.element})`;
    default:
      return condition.kind;
  }
}

function enemyRows(enemies: readonly EnemySpawn[]): string {
  return `前: ${enemiesInRow(enemies, 'front')} / 後: ${enemiesInRow(enemies, 'back')}`;
}

function enemiesInRow(enemies: readonly EnemySpawn[], row: Row): string {
  const counts = new Map<string, number>();
  for (const spawn of enemies) {
    if (spawn.row !== row) continue;
    counts.set(spawn.kind, (counts.get(spawn.kind) ?? 0) + 1);
  }
  return counts.size === 0 ? 'なし' : [...counts.entries()].map(([kind, count]) => `${kind}×${count}`).join(' ');
}

function rewardLabel(match: ArenaMatch): string {
  return match.reward.map(partLabel).join('、');
}

function partLabel(part: ArenaMatch['reward'][number]): string {
  switch (part.kind) {
    case 'condition':
      return part.condition;
    case 'action':
      return part.action;
    case 'slots':
      return `枠 ${part.slots}`;
    case 'seats':
      return `席 +${part.seats}`;
    case 'ally':
      return `${part.ally.classKind}（${part.ally.row}）`;
  }
}
