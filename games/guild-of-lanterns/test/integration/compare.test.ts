import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildCauseReport, buildDepthReport, buildDiveReport, buildReport } from '../../src/dev/compare.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';
import { LOGIC_IDS } from '../../src/data/gambits.ts';

const TABLE_PATH = '.tasks/guild-compare.table.md';

// The tables are a tuning tool: building them runs thousands of battles and takes minutes, so the test runs only when
// GL_TABLES=1 is set (GL_TABLES=1 npx vitest run --project guild-of-lanterns-integration). CI leaves it out.
const tables = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GL_TABLES === '1';

test.skipIf(!tables)(
  'the comparison tables show the sets, the level curves, the depths and the dives',
  { timeout: 120000 },
  () => {
    const report = buildReport();
    const cause = buildCauseReport();
    const dive = buildDiveReport();
    const depth = buildDepthReport();
    mkdirSync('.tasks', { recursive: true });
    writeFileSync(TABLE_PATH, `${depth.markdown}\n${report.markdown}\n${cause.markdown}\n${dive.markdown}`);
    console.log(
      `comparison: ${report.battles} battles in ${report.elapsedMs} ms (${(report.elapsedMs / report.battles).toFixed(3)} ms per battle)`,
    );
    console.log(
      `cause comparison: ${cause.battles} battles in ${cause.elapsedMs} ms (${(cause.elapsedMs / cause.battles).toFixed(3)} ms per battle)`,
    );
    console.log(
      `dive comparison: ${dive.dives} dives in ${dive.elapsedMs} ms (${(dive.elapsedMs / dive.dives).toFixed(3)} ms per dive)`,
    );
    console.log(
      `depth comparison: ${depth.dives} dives in ${depth.elapsedMs} ms (${(depth.elapsedMs / depth.dives).toFixed(3)} ms per dive)`,
    );
    for (const encounter of ENCOUNTER_IDS) expect(report.after.runs[encounter]).toBeDefined();
    expect(report.after.battles).toBeGreaterThan(0);
    expect(report.markdown).toContain('### 表1 組 × 遭遇（Lv1）');
    expect(report.markdown).toContain('### 表2 レベルの効き');
    expect(report.markdown).toContain('### 表3 一番大きい1レベルの跳び');
    expect(report.markdown).toContain('## 傷の振れ幅だけ 2437 の値');
    expect(report.markdown).toContain('## 調整後');
    expect(report.markdown).toContain('何も考えない組の1レベルの跳びが全遭遇で40pt未満');
    expect(report.markdown).toContain('属性を合わせた組が、属性の合う遭遇で一番強い');
    expect(report.markdown).toContain('elements');
    expect(Object.keys(report.after.runs[ENCOUNTER_IDS[0]])).toHaveLength(LOGIC_IDS.length);

    expect(cause.markdown).toContain('# Guild of Lanterns: 崖の原因を1つずつ変えて測る');
    expect(cause.markdown).toContain('傷の振れ幅 0.85〜1.15（採用）');
    expect(cause.markdown).toContain('1レベルの伸び 半分');
    expect(cause.battles).toBeGreaterThan(0);

    expect(depth.markdown).toContain('# Guild of Lanterns: 潜行の深さ × レベル');
    expect(depth.markdown).toContain('引き返す条件は「HP 50%」で固定した');
    expect(depth.markdown).toContain('深さが坂');
    expect(depth.markdown).toContain('踏破が出る');
    expect(depth.rows).toHaveLength(20);
    for (const row of depth.rows) {
      expect(row.avgDepth).toBeGreaterThanOrEqual(0);
      expect(row.distribution.reduce((sum, count) => sum + count, 0)).toBe(300);
    }
    expect(depth.dives).toBe(6000);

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
  },
);
