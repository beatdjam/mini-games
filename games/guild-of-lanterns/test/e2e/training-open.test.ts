import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { GROWTH_TUNE } from '../../src/data/growth.ts';
import { experienceForLevel } from '../../src/logic/growth.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

// A guild with money for the training hall and every member grown to its own cap.
function retirableGuild() {
  const arena = allLeaguesConqueredGuild();
  arena.money = 1000;
  arena.materials = 1000;
  arena.trainingStage = 0;
  arena.trainingOpen = false;
  arena.trainingNoticeSeen = false;
  for (const id of arena.roster) arena.memberExp[id] = experienceForLevel(GROWTH_TUNE.maxLevel);
  return arena;
}

beforeAll(async () => {
  await bootPage(retirableGuild());
});

test('the facilities tab has the training hall when a member can retire', () => {
  showGuildTab('facilities');
  expect(el('#glFacilities [data-facility="training"]')).not.toBeNull();
});

test('the home notice opens the facilities tab and does not come back', () => {
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  const notice = el<HTMLElement>('#glHomeCards [data-home-card="training"]');
  expect(notice.querySelector('.home-card-name')?.textContent).toBe(t('home.trainingTitle'));
  notice.querySelector<HTMLButtonElement>('[data-home-go]')!.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);
  expect(loadGuildProgress().trainingNoticeSeen).toBe(true);

  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  expect(el('#glHomeCards [data-home-card="training"]')).toBeNull();
});
