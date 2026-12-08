import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildReport } from '../../src/dev/compare.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';

const TABLE_PATH = '.tasks/2430-feat-gl-battle-core.table.md';

test('the comparison table compares the gambit with the level', { timeout: 120000 }, () => {
  const report = buildReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(TABLE_PATH, report.markdown);
  console.log(
    `comparison: ${report.battles} battles in ${report.elapsedMs} ms (${(report.elapsedMs / report.battles).toFixed(3)} ms per battle)`,
  );
  expect(report.after).toHaveLength(ENCOUNTER_IDS.length);
  expect(report.battles).toBeGreaterThan(0);
  expect(report.markdown).toContain('| 遭遇 |');
  expect(report.markdown).toContain('## 調整前');
  expect(report.markdown).toContain('## 調整後');
});
