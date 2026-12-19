// The battle report on the result frame and the receptionist's one line on home: the opening plan loses the novice sky
// match with a fixed seed, the frame names the first ally to fall and the rows that never moved, and the home bubble
// carries the same loss fact above the next goal. Neither the frame nor the home screen overflows in either layout.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { finishArenaMatch, startArenaBattle } from '../../src/logic/arena.ts';
import { battleResult, lossFact, stepBattle } from '../../src/logic/battle.ts';
import { resultReportModel } from '../../src/ui/screens/result.ts';
import { bootPage, leagueMatch, noScroll, setSeed, showLeagueMatches } from './helpers.ts';

const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 800 };

beforeAll(async () => {
  await bootPage(freshGuild(), {}, WIDE);
});

// The same progression the page plays: win the yard match with seed 0, then lose the sky match with the opening plan
// and seed 1. The result is the report and fact the page should show.
function expectedSkyLoss() {
  const progress = freshGuild();
  const first = startArenaBattle(progress, 0, 0);
  while (!first.done) stepBattle(first);
  finishArenaMatch(progress, 0, first);
  const sky = startArenaBattle(progress, 1, 1);
  while (!sky.done) stepBattle(sky);
  const result = battleResult(sky);
  expect(result.outcome).toBe('lose');
  const report = resultReportModel(result);
  expect(report).not.toBeNull();
  expect(report!.unusedRules).toEqual([]);
  expect(report!.remainingEnemies).toBe(
    t('result.remainingEnemies', {
      enemies: t('result.remainingEnemyTraits', {
        name: t('enemy.harpy'),
        n: 2,
        traits: t('trait.flying'),
      }),
    }),
  );
  expect(lossFact(result)).toBe(t('lossFact.flying', { n: 2 }));
  return { report: report!, fact: lossFact(result)! };
}

async function winYardAndOpenSky(): Promise<void> {
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  el<HTMLButtonElement>('#glNext').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toContain(t('arena.match.sky'));
}

async function loseSky(): Promise<void> {
  await setSeed(1);
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glResult .result-headline').textContent).toBe(t('result.lose'));
}

test('a lost sky match shows the report lines and the home bubble shows the loss fact above the goal', async () => {
  const expected = expectedSkyLoss();
  await winYardAndOpenSky();
  await loseSky();

  const report = el<HTMLElement>('#glResult [data-result-report]');
  const lines = [...report.querySelectorAll<HTMLElement>('.result-line')].map(line => line.textContent ?? '');
  expect(lines[0]).toBe(expected.report.firstFallen);
  expect(lines[0]).toBe(t('result.firstFallen', { className: t('class.swordsman'), row: t('row.front') }));
  expect(lines[1]).toBe(expected.report.remainingEnemies);
  expect(lines[1]).toBe(
    t('result.remainingEnemies', {
      enemies: t('result.remainingEnemyTraits', {
        name: t('enemy.harpy'),
        n: 2,
        traits: t('trait.flying'),
      }),
    }),
  );
  expect(lines).toEqual([expected.report.firstFallen, expected.report.remainingEnemies]);
  noScroll(el<HTMLElement>('#glResult'), 'result frame in the wide layout');

  await page.viewport(PHONE.width, PHONE.height);
  try {
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    const frame = el<HTMLElement>('#glResult');
    expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth + 1);
    const body = frame.querySelector<HTMLElement>('.result-body')!;
    expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
    for (const line of report.querySelectorAll<HTMLElement>('.result-line')) {
      expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth + 1);
    }
    const frameRect = frame.getBoundingClientRect();
    const reportRect = report.getBoundingClientRect();
    expect(reportRect.left).toBeGreaterThanOrEqual(frameRect.left - 0.5);
    expect(reportRect.right).toBeLessThanOrEqual(frameRect.right + 0.5);

    el<HTMLButtonElement>('#glResult [data-result-next="home"]').click();
    expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
    const loss = el<HTMLElement>('#glHomeLoss');
    const goal = el<HTMLElement>('#glHomeGoal');
    expect(loss.hidden).toBe(false);
    expect(loss.textContent).toBe(expected.fact);
    expect(el('#glHomeBubble').contains(loss)).toBe(true);
    expect(loss.compareDocumentPosition(goal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(goal.textContent).toBe(t('home.goalLeague', { league: t('league.novice'), n: 2 }));
    expect(loss.scrollWidth).toBeLessThanOrEqual(loss.clientWidth + 0.5);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(PHONE.width);
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(PHONE.height);
    const guildNode = el<HTMLElement>('#glGuild');
    expect(guildNode.scrollWidth).toBeLessThanOrEqual(guildNode.clientWidth + 1);
    noScroll(el<HTMLElement>('#glHomeBubble'), 'home bubble in the phone layout');
    const parts = document.querySelectorAll<HTMLElement>(
      '#glHomeReceptionist, #glHomeBubble, #glHomeLoss, #glHomeGoal, #glHomeCards .home-card, #glHomeEntries .home-entry',
    );
    for (const part of parts) {
      const rect = part.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(PHONE.width + 0.5);
    }

    await page.viewport(WIDE.width, WIDE.height);
    noScroll(el<HTMLElement>('#glGuild [data-guild-panel="home"]'), 'home in the wide layout');
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(WIDE.height);
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});

test('Rebuild after a loss opens the build screen, and the opening plan leaves no unused member for the sheet', async () => {
  const expected = expectedSkyLoss();
  expect(expected.report.unusedMemberIndex).toBeNull();
  await page.viewport(PHONE.width, PHONE.height);
  try {
    el<HTMLButtonElement>('#glHomeCards [data-home-card="match"] [data-home-go]').click();
    expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
    expect(el('#glBuildTitle').textContent).toContain(t('arena.match.sky'));
    await loseSky();
    el<HTMLButtonElement>('#glRebuild').click();
    expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
    expect(el<HTMLElement>('#glBuild').classList.contains('sheet-open')).toBe(false);
  } finally {
    await page.viewport(WIDE.width, WIDE.height);
  }
});
