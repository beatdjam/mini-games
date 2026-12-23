// The lost match's result: the reason cards lead, the scene button replays the same battle without settling it again,
// fixing the plan keeps the first reason in one line, and the frame fits the wide, portrait and tester sizes.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, resetLeague, setSeed, showLeagueMatches } from './helpers.ts';

const WIDE = { width: 1280, height: 800 };

beforeAll(async () => {
  await bootPage(freshGuild(), {}, WIDE);
});

async function loseSky(): Promise<string> {
  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  el<HTMLButtonElement>('#glNext').click();
  await setSeed(1);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.lose'));
  const reasons = [...el<HTMLElement>('#glResult').querySelectorAll<HTMLElement>('[data-result-reason]')];
  expect(reasons.length).toBeGreaterThan(0);
  expect(reasons.length).toBeLessThanOrEqual(3);
  for (const reason of reasons) {
    expect(reason.querySelector('.result-reason-title')?.textContent).toBeTruthy();
    expect(reason.querySelector('.result-reason-body')?.textContent).toBeTruthy();
    const see = reason.querySelector<HTMLButtonElement>('[data-result-scene]');
    expect(see?.textContent).toBe(t('result.seeScene'));
  }
  return reasons[0]!.querySelector<HTMLElement>('.result-reason-title')!.textContent ?? '';
}

test('a lost match shows its reasons, and seeing the scene and fixing the plan keeps the rewards once', async () => {
  const title = await loseSky();
  const body = el<HTMLElement>('#glResult .result-body');
  const children = [...body.children];
  const at = (selector: string): number =>
    children.findIndex(child => child.matches(selector) || child.querySelector(selector) !== null);
  expect(at('[data-result-enemy-left]')).toBeGreaterThanOrEqual(0);
  expect(el('#glResult [data-result-enemy-left]').textContent).toContain(t('result.enemyLeft', { pct: '' }).trim());
  expect(at('[data-result-reasons]')).toBeGreaterThan(at('[data-result-enemy-left]'));
  expect(at('[data-result-work]')).toBeGreaterThan(at('[data-result-reasons]'));
  expect(at('[data-result-fine]')).toBeGreaterThan(at('[data-result-work]'));
  expect(el<HTMLDetailsElement>('#glResult [data-result-work]').open).toBe(false);

  const before = loadGuildProgress();
  const money = before.money;
  const exp = { ...before.memberExp };
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glResult [data-result-scene]').click();
  expect(el<HTMLElement>('#glResult').hidden).toBe(true);
  await expect.poll(() => el<HTMLElement>('#glResult').hidden, { timeout: 15000 }).toBe(false);
  expect(el('#glResult .result-headline').textContent).toBe(t('result.lose'));
  const after = loadGuildProgress();
  expect(after.money).toBe(money);
  expect(after.memberExp).toEqual(exp);

  el<HTMLButtonElement>('#glRebuild').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el<HTMLElement>('#glBuildLossReason').hidden).toBe(false);
  expect(el('#glBuildLossReason').textContent).toContain(title);
});

test('the loss frame fits the four sizes and the wider letters without overflowing or overlap', async () => {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [360, 740],
    [540, 1170],
  ] as const) {
    await page.viewport(width, height);
    await loseSky();
    const style = document.createElement('style');
    style.textContent = '* { letter-spacing: 0.08em !important; }';
    document.head.append(style);
    try {
      const frame = el<HTMLElement>('#glResult');
      const frameRect = frame.getBoundingClientRect();
      expect(frameRect.left, `${width} frame left`).toBeGreaterThanOrEqual(-0.5);
      expect(frameRect.right, `${width} frame right`).toBeLessThanOrEqual(width + 0.5);
      expect(frameRect.top, `${width} frame top`).toBeGreaterThanOrEqual(-0.5);
      expect(frameRect.bottom, `${width} frame bottom`).toBeLessThanOrEqual(height + 0.5);
      expect(frame.scrollWidth, `${width} frame width`).toBeLessThanOrEqual(frame.clientWidth + 1);
      const body = frame.querySelector<HTMLElement>('.result-body')!;
      expect(body.scrollWidth, `${width} body width`).toBeLessThanOrEqual(body.clientWidth + 1);
      const parts = [
        ...frame.querySelectorAll<HTMLElement>('.result-loss-summary, .result-reason, .result-work, .result-fine'),
      ];
      expect(parts.length).toBeGreaterThan(2);
      let lastBottom = -Infinity;
      for (const part of parts) {
        const rect = part.getBoundingClientRect();
        expect(rect.left, `${width} ${part.className} left`).toBeGreaterThanOrEqual(frameRect.left - 1);
        expect(rect.right, `${width} ${part.className} right`).toBeLessThanOrEqual(frameRect.right + 1);
        expect(part.scrollWidth, `${width} ${part.className} width`).toBeLessThanOrEqual(part.clientWidth + 1);
        expect(rect.top, `${width} ${part.className} overlaps the previous part`).toBeGreaterThanOrEqual(
          lastBottom - 1,
        );
        lastBottom = rect.bottom;
      }
      expect(document.documentElement.scrollWidth, `${width} document width`).toBeLessThanOrEqual(width);
      if (width < 600) {
        for (const button of frame.querySelectorAll<HTMLButtonElement>('button')) {
          if (!button.getClientRects().length) continue;
          const rect = button.getBoundingClientRect();
          expect(rect.width, `${width} button width`).toBeGreaterThanOrEqual(44);
          expect(rect.height, `${width} button height`).toBeGreaterThanOrEqual(44);
        }
      }
    } finally {
      style.remove();
    }
  }
  await page.viewport(WIDE.width, WIDE.height);
});
