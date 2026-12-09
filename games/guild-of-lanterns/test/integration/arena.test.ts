import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildArenaReport } from '../../src/dev/compare.ts';
import { ARENA_MATCHES, ARENA_TUNE } from '../../src/data/arena.ts';

const TABLE_PATH = '.tasks/2444-feat-gl-class-verbs.table.md';

test('the arena table shows the strongest build and the build with no thought', { timeout: 600000 }, () => {
  const report = buildArenaReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(TABLE_PATH, report.markdown);
  console.log(
    `arena comparison: ${report.battles} battles in ${report.elapsedMs} ms (${(report.elapsedMs / report.battles).toFixed(3)} ms per battle)`,
  );
  expect(report.rows).toHaveLength(ARENA_MATCHES.length);
  for (const row of report.rows) {
    expect(row.bestRate).toBeGreaterThanOrEqual(0);
    expect(row.bestRate).toBeLessThanOrEqual(100);
    expect(row.naiveRate).toBeGreaterThanOrEqual(0);
    expect(row.naiveRate).toBeLessThanOrEqual(100);
    expect(row.bestRules.length).toBeGreaterThan(0);
  }
  expect(report.markdown).toContain('闘技場の試合 × 組');
  expect(report.markdown).toContain(`レベルは全試合 ${ARENA_TUNE.level} に固定`);
  expect(report.markdown).toContain('一番強い組の中身');
  expect(report.markdown).toContain('範囲攻撃を撃ち続ける組の勝率');
  expect(report.markdown).toContain('職業を1つ抜いたときの勝率の下がり方');
  expect(report.markdown).toContain('職業の技が当たる割合');
  expect(report.checks).toHaveLength(6);
});
