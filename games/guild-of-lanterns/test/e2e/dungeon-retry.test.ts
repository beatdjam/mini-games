// The guild's dive is a one-time run: its fight screen offers no "Again" and no "Rebuild", its result only leads back to
// the guild, and a press of "Again" from code does not start the dive over. A league match keeps both ways on.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, change, openLeague, setSeed, showGuildTab } from './helpers.ts';

function diveCount(): number {
  const save = JSON.parse(localStorage.getItem('guild-of-lanterns/arena') ?? '{}') as { dives?: unknown[] };
  return save.dives?.length ?? 0;
}

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('a league match keeps "Again" and "Rebuild" in the top band', async () => {
  openLeague('horde');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);
  expect(el<HTMLElement>('#glAgain').hidden).toBe(false);
  expect(el<HTMLElement>('#glRebuild').hidden).toBe(false);

  // Leave the animated match before it ends, so the next test starts from the guild.
  el<HTMLButtonElement>('#glBackToGuild').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
});

test('the guild dive offers neither way on, and its result leads only back to the guild', async () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  change('#glRetreat [data-role="when"]', 'reachedFloor');
  change('#glRetreat [data-role="value"]', '1');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glBattle').hidden).toBe(false);
  expect(el<HTMLElement>('#glAgain').hidden).toBe(true);
  expect(el<HTMLElement>('#glRebuild').hidden).toBe(true);

  // The dive comes home after the first floor. The moment it settles, a press of the hidden "Again" must not start the
  // dive over: the result still shows, and the guild has no dive left.
  const endLine = t('dive.outcome', { outcome: t('dive.end.return') });
  await expect.poll(() => el('#glDiveStatus').textContent?.includes(endLine), { timeout: 60000 }).toBe(true);
  expect(diveCount()).toBe(0);
  el<HTMLButtonElement>('#glAgain').click();
  await expect.poll(() => el<HTMLElement>('#glDiveResult').hidden, { timeout: 10000 }).toBe(false);
  expect(el('#glDiveResult .result-headline').textContent).toBe(t('dive.end.return'));
  expect(diveCount()).toBe(0);

  // The result's only button is the way back to the guild.
  expect(el<HTMLElement>('#glAgain').hidden).toBe(true);
  expect(el<HTMLElement>('#glRebuild').hidden).toBe(true);
  const actions = el<HTMLElement>('#glDiveResult .result-actions');
  expect(actions.contains(el('#glAgain'))).toBe(false);
  expect(actions.contains(el('#glRebuild'))).toBe(false);
  expect(el<HTMLElement>('#glGuildReturn').hidden).toBe(false);
  expect(el<HTMLButtonElement>('#glGuildReturn').classList.contains('primary')).toBe(true);

  el<HTMLButtonElement>('#glGuildReturn').click();
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
});
