import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildLeagueRewardReport, LEAGUE_REWARD_MIN_WIN } from '../../src/dev/compare.ts';

const TABLE_PATH = '.tasks/guild-league.table.md';

// Building this table runs thousands of battles, so it only runs when GL_TABLES=1 is set.
const tables = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GL_TABLES === '1';

test.skipIf(!tables)('the league reward table shows every choice and its match win rates', { timeout: 600000 }, () => {
  const report = buildLeagueRewardReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(TABLE_PATH, report.markdown);
  console.log(
    `league rewards: ${report.combinations} combinations, ${report.battles} battles in ${report.elapsedMs} ms`,
  );
  expect(report.combinations).toBeGreaterThan(0);
  expect(report.rows.length).toBeGreaterThanOrEqual(report.combinations);
  for (const row of report.rows) {
    expect(row.bestRate).toBeGreaterThanOrEqual(0);
    expect(row.bestRate).toBeLessThanOrEqual(100);
  }
  expect(report.markdown).toContain('リーグの制覇の選び方 × 試合の勝率');
  expect(report.markdown).toContain(`${LEAGUE_REWARD_MIN_WIN}%`);
  expect(report.checks).toHaveLength(2);
});
