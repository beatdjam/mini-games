import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildDiveReport, buildReport } from '../../src/dev/compare.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';
import { LOGIC_IDS } from '../../src/data/gambits.ts';

const TABLE_PATH = '.tasks/2437-feat-gl-range-rows.table.md';

test('the comparison tables show the sets, the level curves and the dives', { timeout: 120000 }, () => {
  const report = buildReport();
  const dive = buildDiveReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(TABLE_PATH, `${report.markdown}\n${dive.markdown}`);
  console.log(
    `comparison: ${report.battles} battles in ${report.elapsedMs} ms (${(report.elapsedMs / report.battles).toFixed(3)} ms per battle)`,
  );
  console.log(
    `dive comparison: ${dive.dives} dives in ${dive.elapsedMs} ms (${(dive.elapsedMs / dive.dives).toFixed(3)} ms per dive)`,
  );
  for (const encounter of ENCOUNTER_IDS) expect(report.after.runs[encounter]).toBeDefined();
  expect(report.after.battles).toBeGreaterThan(0);
  expect(report.markdown).toContain('### 表1 組 × 遭遇（Lv1）');
  expect(report.markdown).toContain('### 表2 レベルの効き');
  expect(report.markdown).toContain('### 表3 一番大きい1レベルの跳び');
  expect(report.markdown).toContain('## 調整前（2430 の値）');
  expect(report.markdown).toContain('## 調整後');
  expect(Object.keys(report.after.runs[ENCOUNTER_IDS[0]])).toHaveLength(LOGIC_IDS.length);

  for (const row of dive.rows) {
    expect(row.returnRate + row.clearRate + row.wipeRate).toBeCloseTo(100, 5);
    expect(row.avgDepth).toBeGreaterThanOrEqual(0);
    expect(row.avgExp).toBeGreaterThanOrEqual(0);
  }
  expect(dive.rows.length).toBeGreaterThan(0);
  expect(dive.markdown).toContain('| 組 | 引き返す条件 | 帰還 | 踏破 | 全滅 |');
  expect(dive.markdown).toContain('naive');
  expect(dive.markdown).toContain('何も無い');
  expect(dive.markdown).toContain('誰か倒れたら');
  expect(dive.markdown).toContain('HP 50%');
  expect(dive.checks.length).toBeGreaterThan(0);
});
