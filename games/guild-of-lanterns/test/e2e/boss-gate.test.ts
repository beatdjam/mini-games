// The horde league waits for the forest lord: its locked card names the gate, and the home's receptionist names the
// forest lord and opens the forest's departure screen while the guild is stopped at the gate.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredBeforeBossGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredBeforeBossGuild());
});

test('the home receptionist opens the forest departure and the locked horde card names the forest lord gate', () => {
  expect(document.querySelector('#glHomeCards [data-home-card="match"]')).toBeNull();
  const guide = el<HTMLElement>('#glHomeGuide');
  expect(guide.textContent).toContain(
    t('home.guideBoss', { boss: t('enemy.forestLord'), dungeon: t('dungeon.forest') }),
  );
  const go = el<HTMLButtonElement>('#glHomeGuideGo');
  expect(go.textContent).toBe(t('home.goDungeon', { dungeon: t('dungeon.forest') }));
  expect(go.dataset.homeGo).toBe('dungeon');
  expect(go.dataset.homeDungeon).toBe('forest');
  go.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toBe(t('dive.departHeading', { dungeon: t('dungeon.forest') }));
  el<HTMLButtonElement>('#glBackToGuild').click();

  showGuildTab('leagues');
  const gate = t('reason.leagueBossGate', { boss: t('enemy.forestLord') });
  const horde = el<HTMLButtonElement>('#glLeagues [data-league="horde"]');
  expect(horde.disabled).toBe(true);
  expect(horde.classList.contains('locked')).toBe(true);
  expect(horde.querySelector('[data-disabled-reason]')?.textContent).toBe(gate);
});

test('the next-stop guide stays inside the phone screen and keeps its press at least 44px', async () => {
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  await page.viewport(390, 844);
  try {
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
    const guide = el<HTMLElement>('#glHomeGuide');
    const go = el<HTMLButtonElement>('#glHomeGuideGo');
    for (const node of [guide, go]) {
      const rect = node.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(390.5);
    }
    expect(go.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    const text = el<HTMLElement>('#glHomeGuideText');
    expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth + 0.5);
  } finally {
    await page.viewport(1280, 800);
  }
});
