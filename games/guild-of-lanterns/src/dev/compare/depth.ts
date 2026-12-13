// The depth comparison: one dungeon at every level with one retreat rule, so the table shows how a level and a set
// carry the party deeper. Everything here is provisional (仮).
import { DUNGEONS } from '../../data/dungeons.ts';
import { GAMBITS, type LogicId } from '../../data/gambits.ts';
import type { DungeonId } from '../../data/types.ts';
import { runDive } from '../../logic/dive.ts';
import { pct, toCheckMarkdown, type TargetCheck } from './common.ts';
import { DIVE_RETREATS } from './dive.ts';

export const DEPTH_SEEDS = 300;
export const DEPTH_LEVELS = [1, 2, 3, 4, 5] as const;
export const DEPTH_DUNGEON: DungeonId = 'forest';
export const DEPTH_LOGIC_IDS: readonly LogicId[] = ['naive', 'focus', 'horde', 'elements'];
export const DEPTH_MAX_RISE = 3; // floors; the most one level may add to the average depth
export const DEPTH_LOGIC_GAP = 1; // floors; how much deeper the best set must go than the naive one at a level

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
