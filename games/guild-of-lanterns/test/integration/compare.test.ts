import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildReport } from '../../src/dev/compare.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';
import { LOGIC_IDS } from '../../src/data/gambits.ts';

const TABLE_PATH = '.tasks/2431-feat-gl-gambit-tradeoffs.table.md';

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
