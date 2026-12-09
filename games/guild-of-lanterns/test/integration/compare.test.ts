import { expect, test } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildCauseReport, buildDiveReport, buildReport } from '../../src/dev/compare.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';
import { LOGIC_IDS } from '../../src/data/gambits.ts';

const TABLE_PATH = '.tasks/2436-feat-gl-skills-elements.table.md';

test('the comparison tables show the sets, the level curves and the dives', { timeout: 120000 }, () => {
  const report = buildReport();
  const cause = buildCauseReport();
  const dive = buildDiveReport();
  mkdirSync('.tasks', { recursive: true });
  writeFileSync(TABLE_PATH, `${cause.markdown}\n${report.markdown}\n${dive.markdown}`);
  console.log(
    `comparison: ${report.battles} battles in ${report.elapsedMs} ms (${(report.elapsedMs / report.battles).toFixed(3)} ms per battle)`,
  );
  console.log(
    `cause comparison: ${cause.battles} battles in ${cause.elapsedMs} ms (${(cause.elapsedMs / cause.battles).toFixed(3)} ms per battle)`,
  );
  console.log(
    `dive comparison: ${dive.dives} dives in ${dive.elapsedMs} ms (${(dive.elapsedMs / dive.dives).toFixed(3)} ms per dive)`,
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
  expect(cause.markdown).toContain('傷の振れ幅 0〜2.3（採用）');
  expect(cause.markdown).toContain('1レベルの伸び 半分');
  expect(cause.battles).toBeGreaterThan(0);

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
