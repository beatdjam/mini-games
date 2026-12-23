import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { companionLevels } from '../../src/ui/screens/home.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { rescueCost } from '../../src/logic/arena.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, openGuild } from './helpers.ts';

const guild = hordeConqueredGuild();
guild.stranded = {
  'archer-2': { dungeon: 'forest', floor: 3, left: 2 },
  'cleric-1': { dungeon: 'forest', floor: 3, left: 2 },
};

beforeAll(async () => {
  await bootPage(guild);
});

function card(kind: string): HTMLElement {
  const node = el<HTMLElement>(`#glHomeCards [data-home-card="${kind}"]`);
  return node;
}

function cardGo(kind: string): HTMLButtonElement {
  return el<HTMLButtonElement>(`#glHomeCards [data-home-card="${kind}"] [data-home-go]`);
}

function cardAction(kind: string, action: string): HTMLButtonElement {
  return el<HTMLButtonElement>(`#glHomeCards [data-home-card="${kind}"] [data-home-action="${action}"]`);
}

function openHome(): void {
  openGuild();
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
}

test('the home screen shows the notice board under the receptionist', () => {
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
  expect(el<HTMLImageElement>('#glHomeReceptionist .receptionist-art')).not.toBeNull();
  expect(el('#glHomeHeading').hidden).toBe(false);
  expect(el('#glHomeHeading').textContent).toBe(t('home.title'));
  const cards = [...document.querySelectorAll<HTMLElement>('#glHomeCards [data-home-card]')];
  expect(cards.map(node => node.dataset.homeCard)).toEqual(['rescue', 'match', 'member']);
  expect(card('rescue').querySelector('.home-card-name')!.textContent).toBe(
    t('home.rescueTitle', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 3 }),
      n: 2,
    }),
  );
  expect(card('rescue').querySelector('.home-card-meta')!.textContent).toBe(t('home.rescueMeta', { n: 2 }));
  expect(card('match').querySelector('.home-card-name')!.textContent).toBe(t('arena.match.crypt'));
  expect(card('match').querySelector('.home-card-meta')!.textContent).toBe(t('guild.enemyLevelOne', { n: 14 }));
  expect(card('member').querySelector('.home-card-tag')!.textContent).toBe(t('home.companions'));
  expect(card('member').querySelector('.home-card-name')!.textContent).toBe(
    t('home.companionCount', { n: companionLevels(loadGuildProgress()).length }),
  );
  const levels = companionLevels(loadGuildProgress());
  expect(card('member').querySelector('.home-card-meta')!.textContent).toBe(
    t('home.companionLevels', { min: levels[0]!, max: levels[levels.length - 1]!, cap: 15 }),
  );
  const goal = el<HTMLElement>('#glHomeGoal');
  expect(goal.textContent).toBe(t('home.goalLeague', { league: t('league.crypt'), n: 3 }));
  expect(el('#glHomeBubble').contains(goal)).toBe(true);
  expect(goal.scrollWidth).toBeLessThanOrEqual(goal.clientWidth);
  noScroll(el<HTMLElement>('#glHomeBubble'), 'home bubble');
  noScroll(el<HTMLElement>('#glGuild [data-guild-panel="home"]'), 'home');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the stranded card has both rescue ways: go yourself, or request at the reception', () => {
  const self = cardAction('rescue', 'self');
  expect(self.textContent).toBe(t('guild.rescueSelfGo'));
  self.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glDiveNote').textContent).toBe(
    t('guild.dungeonRescueTarget', {
      floorText: t('dungeon.floorLabel', { dungeon: t('dungeon.forest'), floor: 3 }),
    }),
  );
  openHome();

  const order = cardAction('rescue', 'order');
  expect(order.textContent).toBe(t('guild.rescueOrderGo', { n: rescueCost('forest', 3, 2) }));
  order.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="reception"]').hidden).toBe(false);
  expect(el<HTMLElement>('#glGuildTabs [data-guild-parent="guild"]').classList.contains('active')).toBe(true);
  openHome();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
});

test('the member card opens the party and comes home', () => {
  cardGo('member').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="roster"]').hidden).toBe(false);
  expect(el<HTMLElement>('#glGuildTabs [data-guild-parent="roster"]').classList.contains('active')).toBe(true);
  openHome();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
  expect(card('member')).not.toBeNull();
});

test('the next match card opens that match and comes home', () => {
  cardGo('match').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toBe(
    t('arena.matchHeading', { league: t('league.crypt'), n: 1, name: t('arena.match.crypt') }),
  );
  el<HTMLButtonElement>('#glBackToGuild').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
});

test('the two ways in open the arena and the dungeon tabs', () => {
  const entries = [...document.querySelectorAll<HTMLButtonElement>('#glHomeEntries [data-home-entry]')];
  expect(entries.map(button => button.dataset.homeEntry)).toEqual(['leagues', 'dungeons']);
  entries.find(button => button.dataset.homeEntry === 'dungeons')!.click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="dungeons"]').hidden).toBe(false);
  openHome();
  el<HTMLButtonElement>('#glHomeEntries [data-home-entry="leagues"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="leagues"]').hidden).toBe(false);
});
