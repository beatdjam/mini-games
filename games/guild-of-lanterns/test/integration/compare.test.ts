import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildDiveReport, buildReport } from '../../src/dev/compare.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';
import { LOGIC_IDS } from '../../src/data/gambits.ts';

const TABLE_PATH = '.tasks/2431-feat-gl-gambit-tradeoffs.table.md';
const DIVE_TABLE_PATH = '.tasks/2434-feat-gl-dive.table.md';

test('the comparison table shows the sets against the encounters and the level curves', { timeout: 120000 }, () => {
  const report = buildReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(TABLE_PATH, report.markdown);
  console.log(
    `comparison: ${report.battles} battles in ${report.elapsedMs} ms (${(report.elapsedMs / report.battles).toFixed(3)} ms per battle)`,
  );
  for (const encounter of ENCOUNTER_IDS) expect(report.after.runs[encounter]).toBeDefined();
  expect(report.after.battles).toBeGreaterThan(0);
  expect(report.markdown).toContain('### 表1 組 × 遭遇（Lv1）');
  expect(report.markdown).toContain('### 表2 レベルの効き');
  expect(report.markdown).toContain('## 調整前（2430 の値）');
  expect(report.markdown).toContain('## 調整後');
  expect(Object.keys(report.after.runs[ENCOUNTER_IDS[0]])).toHaveLength(LOGIC_IDS.length);
});

test('the dive table shows the gambits and retreat choices', { timeout: 120000 }, () => {
  const report = buildDiveReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(DIVE_TABLE_PATH, report.markdown);
  console.log(
    `dive comparison: ${report.dives} dives in ${report.elapsedMs} ms (${(report.elapsedMs / report.dives).toFixed(3)} ms per dive)`,
  );
  for (const row of report.rows) {
    expect(row.returnRate + row.clearRate + row.wipeRate).toBeCloseTo(100, 5);
    expect(row.avgDepth).toBeGreaterThanOrEqual(0);
    expect(row.avgExp).toBeGreaterThanOrEqual(0);
  }
  expect(report.rows.length).toBeGreaterThan(0);
  expect(report.markdown).toContain('| 組 | 引き返す条件 | 帰還 | 踏破 | 全滅 |');
  expect(report.markdown).toContain('naive');
  expect(report.markdown).toContain('何も無い');
  expect(report.markdown).toContain('誰か倒れたら');
  expect(report.markdown).toContain('HP 50%');
  expect(report.checks.length).toBeGreaterThan(0);
});
