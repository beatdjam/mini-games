// A player's fight: the speeds are the three multipliers only, with no "instant". "結果へ" waits on a match already
// won and opens the result; a match not won yet has neither button.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { noviceLastMatchGuild } from '../fixtures.ts';
import { bootPage, openLeagueMatch, setSeed } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceLastMatchGuild(), {}, { width: 1280, height: 800 }, false);
});

function visible(selector: string): boolean {
  return el<HTMLElement>(selector).getClientRects().length > 0;
}

test('a match already won offers "結果へ", and the press opens the result', async () => {
  openLeagueMatch('novice', 0);
  await setSeed(1);
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);

  expect(visible('#glSkipToResult')).toBe(true);
  expect(visible('[data-speed="instant"]')).toBe(false);
  for (const speed of ['1', '2', '4']) expect(visible(`[data-speed="${speed}"]`), speed).toBe(true);

  el<HTMLButtonElement>('#glSkipToResult').click();
  const frame = el<HTMLElement>('#glResult');
  await expect.poll(() => !frame.hidden, { timeout: 15000 }).toBe(true);
});

test('a match not won yet has neither "結果へ" nor the instant speed', async () => {
  if (!el<HTMLElement>('#glResult').hidden) el<HTMLButtonElement>('#glResult .result-close').click();
  el<HTMLButtonElement>('#glBackToGuild').click();
  openLeagueMatch('novice', 2);
  await setSeed(2);
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);

  expect(visible('#glSkipToResult')).toBe(false);
  expect(visible('[data-speed="instant"]')).toBe(false);
  for (const speed of ['1', '2', '4']) expect(visible(`[data-speed="${speed}"]`), speed).toBe(true);

  // Leave the playback so its timer does not run on into the next file.
  el<HTMLButtonElement>('#glBackToGuild').click();
});
