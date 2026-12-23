import { expect, test } from 'vitest';
import { t } from '@engine/core/index.ts';
import '../../src/i18n/ja.ts';
import { LEAGUES } from '../../src/data/leagues.ts';
import { allLeaguesConqueredGuild, freshGuild, noviceConqueredGuild } from '../fixtures.ts';
import { guildClearModel, guildFrameModel } from '../../src/ui/screens/guild.ts';
import { guildParentOf, guildTabsFor } from '../../src/ui/app/state.ts';

test('the guild frame keeps the five tabs and the switch order and marks only the open one', () => {
  const model = guildFrameModel(freshGuild(), 'roster', 'archive');
  expect(model.parent).toBe('roster');
  expect(model.parents.map(item => item.id)).toEqual(['home', 'leagues', 'dungeons', 'roster', 'guild']);
  expect(model.parents.filter(item => item.active).map(item => item.id)).toEqual(['roster']);
  expect(model.tab).toBe('archive');
  expect(model.tabs.map(item => item.id)).toEqual(['roster', 'archive']);
  expect(model.tabs.filter(item => item.active).map(item => item.id)).toEqual(['archive']);
  expect(guildFrameModel(freshGuild(), 'guild', 'shop').tabs.map(item => item.id)).toEqual([
    'reception',
    'shop',
    'facilities',
  ]);
  expect(guildTabsFor('home')).toEqual([]);
  expect(guildTabsFor('leagues')).toEqual(['leagues']);
  expect(guildTabsFor('dungeons')).toEqual(['dungeons']);
  expect(guildTabsFor('roster')).toEqual(['roster', 'archive']);
  expect(guildTabsFor('guild')).toEqual(['reception', 'shop', 'facilities']);
  expect(guildParentOf('leagues')).toBe('leagues');
  expect(guildParentOf('dungeons')).toBe('dungeons');
  expect(guildParentOf('archive')).toBe('roster');
  expect(guildParentOf('facilities')).toBe('guild');
  expect(guildParentOf('shop')).toBe('guild');
});

test('the clear record waits until every league is conquered', () => {
  expect(guildFrameModel(freshGuild(), 'home', 'leagues').showClearRecord).toBe(false);
  expect(guildFrameModel(noviceConqueredGuild(), 'home', 'leagues').showClearRecord).toBe(false);
  expect(guildFrameModel(allLeaguesConqueredGuild(), 'home', 'leagues').showClearRecord).toBe(true);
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
