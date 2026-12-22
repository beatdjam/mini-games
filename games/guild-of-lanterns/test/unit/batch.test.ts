import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { VIEW_TUNE } from '../../src/data/view.ts';
import { arenaBatchModel, batchRate, battleBatchModel, diveBatchModel, winRateAdvice } from '../../src/ui/app/batch.ts';

test('the batch rate keeps one decimal place', () => {
  expect(batchRate(42)).toBe(`${((42 / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`);
  expect(batchRate(1, 3)).toBe('33.3%');
});

test('the battle batch names the runs, the win rate and the average remaining HP', () => {
  const model = battleBatchModel(42, 55.5);
  expect(model.title).toBe(t('batch.title'));
  expect(model.lines).toEqual([
    t('batch.runs', { n: VIEW_TUNE.batchRuns }),
    `${t('batch.winRateLabel')}: 42.0%`,
    `${t('batch.avgHpLabel')}: ${((55.5 / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`,
  ]);
});

test('the league test names the runs, the win rate and the average length', () => {
  const model = arenaBatchModel(50, 120);
  expect(model.title).toBe(t('batch.title'));
  expect(model.lines).toEqual([
    t('batch.runs', { n: VIEW_TUNE.batchRuns }),
    `${t('batch.winRateLabel')}: 50.0%`,
    t('batch.avgTimeLabel', { sec: (120 / VIEW_TUNE.batchRuns).toFixed(1) }),
  ]);
  expect(model.advice).toBe(t('batch.adviceMid'));
});

test('the trial win rate picks the high, middle or low line at the two cut-offs', () => {
  const runs = 100;
  expect(winRateAdvice(VIEW_TUNE.batchWinRateHighPct, runs)).toBe(t('batch.adviceHigh'));
  expect(winRateAdvice(VIEW_TUNE.batchWinRateHighPct - 1, runs)).toBe(t('batch.adviceMid'));
  expect(winRateAdvice(VIEW_TUNE.batchWinRateLowPct, runs)).toBe(t('batch.adviceMid'));
  expect(winRateAdvice(VIEW_TUNE.batchWinRateLowPct - 1, runs)).toBe(t('batch.adviceLow'));
});

test('the dive batch names each outcome, the averages and the depth bars', () => {
  const model = diveBatchModel({ return: 20, clear: 30, wipe: 50 }, [0, 10, 20, 0], 30, 60, 24);
  expect(model.title).toBe(t('dive.batch.title'));
  expect(model.lines.slice(0, 2)).toEqual([
    t('batch.runs', { n: VIEW_TUNE.batchRuns }),
    t('dive.batch.outcomes', {
      return: batchRate(20),
      clear: batchRate(30),
      wipe: batchRate(50),
    }),
  ]);
  expect(model.lines[2]).toBe(t('dive.batch.avgDepth', { n: (30 / VIEW_TUNE.batchRuns).toFixed(1) }));
  expect(model.lines[3]).toBe(
    t('dive.batch.avgReward', {
      exp: (60 / VIEW_TUNE.batchRuns).toFixed(1),
      money: (24 / VIEW_TUNE.batchRuns).toFixed(1),
    }),
  );
  expect(model.depthTitle).toBe(t('dive.batch.distribution'));
  expect(model.depthRows.map(row => row.count)).toEqual(['0', '10', '20', '0']);
  expect(model.depthRows.map(row => row.width)).toEqual(['0%', '50%', '100%', '0%']);
  expect(model.depthRows.map(row => row.label)).toEqual([0, 1, 2, 3].map(n => t('dive.batch.depthLabel', { n })));
});
