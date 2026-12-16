// A won arena match's result frame in portrait: the members' experience rows and the money row, with the changes
// filling the room above the buttons instead of leaving the lower half empty.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { ARENA_WIN_TUNE } from '../../src/data/arena.ts';
import { arenaEnemyLevel } from '../../src/logic/growth.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, noScroll, setSeed, showLeagueMatches } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild(), {}, { width: 390, height: 844 });
});

test('a first win shows the experience rows and the money row and fills the frame’s lower half', async () => {
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const frame = el<HTMLElement>('#glResult');
  expect(frame.hidden).toBe(false);
  expect(el('#glResult .result-headline').textContent).toBe(t('result.win'));
  expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth + 1);
  noScroll(frame, 'win result frame');

  const gains = frame.querySelector<HTMLElement>('.result-gains');
  expect(gains).not.toBeNull();
  expect(gains!.querySelector('.result-gains-title')?.textContent).toBe(t('dive.expTitle'));
  const rows = [...gains!.querySelectorAll<HTMLElement>('.result-exp-row')];
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    const fill = row.querySelector<HTMLElement>('.result-exp-band .result-exp-fill');
    expect(fill).not.toBeNull();
    expect(fill!.style.width).toBe('100%');
    expect(row.querySelector('.result-exp-value')).toBeNull();
    expect(row.querySelector('.result-exp-level')?.textContent).toBe(t('guild.capReached'));
    expect(row.textContent).not.toContain('0');
  }
  expect(rows.map(row => row.dataset.expMember)).toEqual(['swordsman-1', 'archer-1', 'mage-1']);
  const money = gains!.querySelector<HTMLElement>('[data-gain="money"]');
  expect(money?.textContent).toBe(
    t('result.moneyGain', { n: arenaEnemyLevel(0) * ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel }),
  );
  expect(gains!.querySelector('[data-gain="materials"]')).toBeNull();

  // The changes reach into the lower half of the frame, and the buttons stay at the foot.
  const frameRect = frame.getBoundingClientRect();
  const gainsRect = gains!.getBoundingClientRect();
  const actions = frame.querySelector<HTMLElement>('.result-actions')!;
  expect(gainsRect.bottom - frameRect.top).toBeGreaterThan(frameRect.height / 2);
  expect(gainsRect.bottom).toBeLessThanOrEqual(actions.getBoundingClientRect().top + 1);
  expect(frameRect.bottom - actions.getBoundingClientRect().bottom).toBeLessThanOrEqual(16);
});
