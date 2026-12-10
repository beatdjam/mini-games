import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildPartyThreeReport } from '../../src/dev/compare.ts';

const TABLE_PATH = '.tasks/guild-party-three.table.md';

// Building this table runs thousands of battles, so it only runs when GL_TABLES=1 is set.
const tables = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GL_TABLES === '1';

test.skipIf(!tables)('the novice league table shows the strongest three-member build', { timeout: 600000 }, () => {
  const report = buildPartyThreeReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(TABLE_PATH, report.markdown);
  console.log(`party three: ${report.rows.length} matches, ${report.battles} battles in ${report.elapsedMs} ms`);
  expect(report.rows).toHaveLength(3);
  for (const row of report.rows) {
    expect(row.bestRate).toBeGreaterThanOrEqual(0);
    expect(row.bestRate).toBeLessThanOrEqual(100);
    expect(row.bestRules.length).toBeGreaterThan(0);
  }
  expect(report.markdown).toContain('見習いリーグを3人で回す');
  expect(report.checks).toHaveLength(1);
});
