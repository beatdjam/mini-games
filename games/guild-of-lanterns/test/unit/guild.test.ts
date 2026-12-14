import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { LEAGUES } from '../../src/data/leagues.ts';
import { allLeaguesConqueredGuild, freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { guildClearModel, guildFrameModel } from '../../src/ui/screens/guild.ts';
import { guildParentOf, guildTabsFor } from '../../src/ui/app/state.ts';

test('the guild frame keeps the top and small tab order and marks only the open tab', () => {
  const model = guildFrameModel(freshGuild(), 'guild', 'archive');
  expect(model.parent).toBe('guild');
  expect(model.parents.map(item => item.id)).toEqual(['home', 'sortie', 'guild']);
  expect(model.parents.filter(item => item.active).map(item => item.id)).toEqual(['guild']);
  expect(model.tab).toBe('archive');
  expect(model.tabs.map(item => item.id)).toEqual(['roster', 'archive', 'reception', 'facilities']);
  expect(model.tabs.filter(item => item.active).map(item => item.id)).toEqual(['archive']);
  expect(guildTabsFor('home')).toEqual([]);
  expect(guildTabsFor('sortie')).toEqual(['leagues', 'dungeons']);
  expect(guildTabsFor('guild')).toEqual(['roster', 'archive', 'reception', 'facilities']);
  expect(guildParentOf('dungeons')).toBe('sortie');
  expect(guildParentOf('facilities')).toBe('guild');
});

test('the clear record waits until every league is conquered', () => {
  expect(guildFrameModel(freshGuild(), 'home', 'leagues').showClearRecord).toBe(false);
  expect(guildFrameModel(noviceConqueredGuild(), 'home', 'leagues').showClearRecord).toBe(false);
  expect(guildFrameModel(allLeaguesConqueredGuild(), 'home', 'leagues').showClearRecord).toBe(true);
});

test('the roster line counts the members out against the open seats', () => {
  expect(guildFrameModel(freshGuild(), 'guild', 'roster').deployed).toBe(t('guild.deployedCount', { n: 3, max: 3 }));
  expect(guildFrameModel(allLeaguesConqueredGuild(), 'guild', 'roster').deployed).toBe(
    t('guild.deployedCount', { n: 4, max: 4 }),
  );
});

test('the clear screen names the four leagues and every member the guild has', () => {
  const arena = allLeaguesConqueredGuild();
  const model = guildClearModel(arena);
  expect(model.title).toBe(t('guild.clear.title'));
  expect(model.line).toBe(t('guild.clear.line'));
  expect(model.leagues).toEqual(LEAGUES.map(league => t(`league.${league.id}`)));
  expect(model.members.map(member => member.id)).toEqual(arena.roster);
  expect(model.members.map(member => member.alt)).toEqual(arena.roster.map(id => t(`member.${id}`)));
});
