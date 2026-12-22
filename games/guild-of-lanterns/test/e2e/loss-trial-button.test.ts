// The lost match's result offers the trial: it returns to the build screen, runs the match in the background and
// shows the win rate box with one line chosen by the win rate, without overflowing the wide, portrait or tester sizes.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { VIEW_TUNE } from '../../src/data/view.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, $build, $fight, leagueMatch, noScroll, resetLeague, setSeed, showLeagueMatches } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

async function loseSky(): Promise<void> {
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  expect(el('#glResult [data-result-trial]')).toBeNull();
  el<HTMLButtonElement>('#glNext').click();
  await setSeed(1);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.lose'));
}

test('a lost result returns to the build screen and shows the trial win rate with its line', async () => {
  await loseSky();

  const trial = el<HTMLButtonElement>('#glResult [data-result-trial]');
  expect(trial.textContent).toBe(t('arena.trialRate'));
  noScroll(el<HTMLElement>('#glResult'), 'lost result frame with the trial button');
  trial.click();

  expect($build().hidden).toBe(false);
  expect($fight().hidden).toBe(true);
  expect($build().classList.contains('sheet-open')).toBe(true);
  const box = el<HTMLElement>('#glBuildBatchResult');
  expect(box.hidden).toBe(false);
  const rateLine = [...box.querySelectorAll<HTMLElement>('.result-line')].find(line =>
    (line.textContent ?? '').startsWith(`${t('batch.winRateLabel')}: `),
  );
  expect(rateLine).toBeTruthy();
  const rate = Number((rateLine!.textContent ?? '').replace(`${t('batch.winRateLabel')}: `, '').replace('%', ''));
  const expected =
    rate >= VIEW_TUNE.batchWinRateHighPct
      ? t('batch.adviceHigh')
      : rate < VIEW_TUNE.batchWinRateLowPct
        ? t('batch.adviceLow')
        : t('batch.adviceMid');
  const advice = box.querySelector<HTMLElement>('[data-batch-advice]');
  expect(advice).not.toBeNull();
  expect(advice!.textContent).toBe(expected);
  noScroll(box, 'trial win rate box');
});

test('the lost result trial button fits the portrait and tester sizes and opens the win rate box', async () => {
  for (const [width, height] of [
    [390, 844],
    [540, 1170],
  ] as const) {
    await page.viewport(width, height);
    resetLeague('novice');
    await loseSky();
    const trial = el<HTMLButtonElement>('#glResult [data-result-trial]');
    const rect = trial.getBoundingClientRect();
    expect(rect.width, `${width} trial button width`).toBeGreaterThanOrEqual(44);
    expect(rect.height, `${width} trial button height`).toBeGreaterThanOrEqual(44);
    expect(rect.left, `${width} trial button left`).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right, `${width} trial button right`).toBeLessThanOrEqual(width + 0.5);
    expect(el<HTMLElement>('#glResult').scrollWidth).toBeLessThanOrEqual(width + 1);

    trial.click();
    const box = el<HTMLElement>('#glBuildBatchResult');
    expect(box.hidden, `${width} box shown`).toBe(false);
    expect(box.querySelector('[data-batch-advice]')?.textContent, `${width} advice`).toBeTruthy();
    box.scrollIntoView({ block: 'center', inline: 'nearest' });
    const boxRect = box.getBoundingClientRect();
    expect(boxRect.left, `${width} box left`).toBeGreaterThanOrEqual(-0.5);
    expect(boxRect.right, `${width} box right`).toBeLessThanOrEqual(width + 0.5);
    expect(document.documentElement.scrollWidth, `${width} document width`).toBeLessThanOrEqual(width);
    expect($build().scrollWidth, `${width} build width`).toBeLessThanOrEqual($build().clientWidth + 1);
  }
});
