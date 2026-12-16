// The conquest result frame: at the wide, short-wide and portrait screens the headline and buttons stay inside the
// screen while only the middle scrolls; the gains every member shares are one line, and a capped member reads 上限.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { MASTERY_TUNE } from '../../src/data/tune.ts';
import { hordeLastMatchGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, setSeed, showLeagueMatches } from './helpers.ts';

beforeAll(async () => {
  const guild = hordeLastMatchGuild();
  // One member's own growth cap is the cap before this conquest, so it stays at its cap through the result.
  guild.members['swordsman-1'] = { ...guild.members['swordsman-1']!, growthCap: 10 };
  await bootPage(guild);
});

function nextFrame(): Promise<void> {
  return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}

test('the conquest result keeps its headline and buttons on screen and groups the shared gains in one line', async () => {
  showLeagueMatches('horde');
  leagueMatch(6).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const frame = el<HTMLElement>('#glResult');
  expect(frame.hidden).toBe(false);
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  expect(frame.textContent).toContain(t('guild.conqueredLine', { league: t('league.horde') }));

  const lines = [...frame.querySelectorAll<HTMLElement>('.arena-reveal-line')].map(line => line.textContent ?? '');
  expect(lines).toHaveLength(2);
  const allLine = t('guild.conquest.unlock', {
    name: t('guild.conquest.all'),
    text: [
      t('guild.conquest.slotsGain', { n: 1 }),
      t('guild.conquest.stat', { pct: Math.round(MASTERY_TUNE.statPerRank * 100) }),
    ].join(t('guild.conquest.sep')),
  });
  expect(lines.filter(line => line === allLine)).toHaveLength(1);
  expect(lines.some(line => line.startsWith(t('guild.conquest.newSkills', { list: '' })))).toBe(true);
  expect(lines.some(line => line.startsWith(`${t('member.swordsman-1')}:`))).toBe(false);

  const capped = frame.querySelector<HTMLElement>('.result-exp-row[data-exp-member="swordsman-1"]');
  expect(capped).not.toBeNull();
  expect(capped!.querySelector('.result-exp-level')?.textContent).toBe(t('guild.capReached'));
  expect(capped!.querySelector('.result-exp-value')).toBeNull();
  expect(capped!.querySelector<HTMLElement>('.result-exp-fill')?.style.width).toBe('100%');
  expect(capped!.textContent).not.toContain('0');

  for (const [width, height] of [
    [1280, 800],
    [1000, 600],
    [390, 844],
  ] as const) {
    await page.viewport(width, height);
    await nextFrame();
    const name = `${width}x${height}`;
    const headline = frame.querySelector<HTMLElement>('.result-headline')!;
    const actions = frame.querySelector<HTMLElement>('.result-actions')!;
    const body = frame.querySelector<HTMLElement>('.result-body')!;
    const frameRect = frame.getBoundingClientRect();
    const headlineRect = headline.getBoundingClientRect();
    const actionsRect = actions.getBoundingClientRect();

    expect(frameRect.top, `${name} frame top`).toBeGreaterThanOrEqual(-0.5);
    expect(frameRect.bottom, `${name} frame bottom`).toBeLessThanOrEqual(height + 0.5);
    expect(frameRect.left, `${name} frame left`).toBeGreaterThanOrEqual(-0.5);
    expect(frameRect.right, `${name} frame right`).toBeLessThanOrEqual(width + 0.5);
    expect(headlineRect.top, `${name} headline top`).toBeGreaterThanOrEqual(frameRect.top - 0.5);
    expect(headlineRect.bottom, `${name} headline bottom`).toBeLessThanOrEqual(frameRect.bottom + 0.5);
    expect(headlineRect.left, `${name} headline left`).toBeGreaterThanOrEqual(0);
    expect(headlineRect.right, `${name} headline right`).toBeLessThanOrEqual(width + 0.5);
    expect(actionsRect.top, `${name} actions top`).toBeGreaterThanOrEqual(frameRect.top - 0.5);
    expect(actionsRect.bottom, `${name} actions bottom`).toBeLessThanOrEqual(frameRect.bottom + 0.5);
    expect(actionsRect.left, `${name} actions left`).toBeGreaterThanOrEqual(0);
    expect(actionsRect.right, `${name} actions right`).toBeLessThanOrEqual(width + 0.5);
    expect(frame.scrollHeight, `${name} frame not scrolling`).toBeLessThanOrEqual(frame.clientHeight + 1);
    expect(getComputedStyle(body).overflowY, `${name} middle scrolls`).toBe('auto');
    for (const button of actions.querySelectorAll<HTMLButtonElement>('button')) {
      if (!button.getClientRects().length) continue;
      const rect = button.getBoundingClientRect();
      expect(rect.top, `${name} button top`).toBeGreaterThanOrEqual(0);
      expect(rect.bottom, `${name} button bottom`).toBeLessThanOrEqual(height + 0.5);
      expect(rect.left, `${name} button left`).toBeGreaterThanOrEqual(0);
      expect(rect.right, `${name} button right`).toBeLessThanOrEqual(width + 0.5);
    }

    if (body.scrollHeight > body.clientHeight + 1) {
      const beforeTop = headline.getBoundingClientRect().top;
      const beforeActions = actions.getBoundingClientRect().bottom;
      body.scrollTop = body.scrollHeight;
      expect(headline.getBoundingClientRect().top, `${name} headline stays`).toBe(beforeTop);
      expect(actions.getBoundingClientRect().bottom, `${name} actions stay`).toBe(beforeActions);
    }
  }
});
