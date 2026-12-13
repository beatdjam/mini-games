// The dive comparison: one dungeon, one level and the same seeds for every gambit and retreat choice.
import { DIVE_TUNE } from '../../data/dive.ts';
import { DUNGEONS } from '../../data/dungeons.ts';
import { GAMBITS, type LogicId, type RetreatRule } from '../../data/gambits.ts';
import type { DungeonId } from '../../data/types.ts';
import { runDive } from '../../logic/dive.ts';
import { pct, toCheckMarkdown, type TargetCheck } from './common.ts';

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
