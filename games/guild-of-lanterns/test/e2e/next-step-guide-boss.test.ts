// When the next league waits on a boss, the home's receptionist names the boss and the dungeon, and its main button opens
// that dungeon's departure with the dungeons parent tab marked as the next stop.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredBeforeBossGuild } from '../fixtures.ts';
import { bootPage } from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredBeforeBossGuild());
});

test('at a boss gate the guide opens the boss dungeon and marks the dungeons tab', () => {
  expect(document.querySelector('#glHomeCards [data-home-card="match"]')).toBeNull();
  expect(el('#glHomeGuideText').textContent).toBe(
    t('home.guideBoss', { boss: t('enemy.forestLord'), dungeon: t('dungeon.forest') }),
  );
  const go = el<HTMLButtonElement>('#glHomeGuideGo');
  expect(go.textContent).toBe(t('home.goDungeon', { dungeon: t('dungeon.forest') }));
  expect(go.dataset.homeGo).toBe('dungeon');
  expect(go.dataset.homeDungeon).toBe('forest');
  expect(el('#glGuildTabs [data-guild-parent="dungeons"] [data-guild-next]')).not.toBeNull();
  expect(document.querySelectorAll('#glGuildTabs [data-guild-next]')).toHaveLength(1);

  go.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toBe(t('dive.departHeading', { dungeon: t('dungeon.forest') }));
});
