import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { defaultLang, el, setLang, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import type { EnemyKind } from '../../src/data/types.ts';
import { backdropSourceUrl } from '../../src/ui/field.ts';
import { foeImage } from '../../src/ui/monsters.ts';
import { bootPage, openGuild, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

test('the guild opens on the home screen under the five tabs with an icon above each name', () => {
  expect(el<HTMLElement>('#glGuild').hidden).toBe(false);
  expect(el('#glLayout').hidden).toBe(true);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
  for (const tab of ['leagues', 'roster', 'archive', 'dungeons', 'reception', 'facilities', 'shop']) {
    expect(el<HTMLElement>(`#glGuild [data-guild-panel="${tab}"]`).hidden, tab).toBe(true);
  }
  const parents = [...document.querySelectorAll<HTMLButtonElement>('#glGuildTabs [data-guild-parent]')];
  expect(parents.map(button => button.dataset.guildParent)).toEqual(['home', 'leagues', 'dungeons', 'roster', 'guild']);
  expect(
    parents.filter(button => button.classList.contains('active')).map(button => button.dataset.guildParent),
  ).toEqual(['home']);
  for (const button of parents) {
    const icon = button.querySelector('svg.guild-tab-icon');
    expect(icon, `${button.dataset.guildParent} icon`).not.toBeNull();
    expect(icon!.getBoundingClientRect().top, `${button.dataset.guildParent} icon above`).toBeLessThan(
      button.querySelector('span')!.getBoundingClientRect().top,
    );
  }
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the tabs open their own screen, and the companions and guild switches keep the one they had open', () => {
  showGuildTab('dungeons');
  const switchTabs = (parent: string): string[] =>
    [...document.querySelectorAll<HTMLButtonElement>(`#glGuild [data-guild-switch="${parent}"] [data-guild-tab]`)].map(
      button => button.dataset.guildTab ?? '',
    );
  const activeTabs = (parent: string): string[] =>
    [...document.querySelectorAll<HTMLButtonElement>(`#glGuild [data-guild-switch="${parent}"] [data-guild-tab]`)]
      .filter(button => button.classList.contains('active'))
      .map(button => button.dataset.guildTab ?? '');
  const visibleSwitches = (): string[] =>
    [...document.querySelectorAll<HTMLElement>('#glGuild [data-guild-switch]')]
      .filter(row => !row.hidden)
      .map(row => row.dataset.guildSwitch ?? '');

  // The arena and the dungeons are each their own tab, with no switch above the content.
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="leagues"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="leagues"]').hidden).toBe(false);
  expect(visibleSwitches()).toEqual([]);
  expect(el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="leagues"]').classList.contains('active')).toBe(true);
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="dungeons"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="dungeons"]').hidden).toBe(false);
  expect(visibleSwitches()).toEqual([]);

  // 仲間 holds the roster and the archive, and opens the switch it had last time.
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="roster"]').click();
  expect(switchTabs('roster')).toEqual(['roster', 'archive']);
  expect(activeTabs('roster')).toEqual(['roster']);
  expect(visibleSwitches()).toEqual(['roster']);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="roster"]').hidden).toBe(false);
  const rosterDesc = el<HTMLElement>('#glGuild [data-guild-switch="roster"] [data-guild-switch-desc]').textContent;
  expect(rosterDesc).toBe(t('guild.rosterDesc'));
  el<HTMLButtonElement>('#glGuild [data-guild-switch="roster"] [data-guild-tab="archive"]').click();
  expect(activeTabs('roster')).toEqual(['archive']);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="archive"]').hidden).toBe(false);
  expect(el('#glGuild [data-guild-switch="roster"] [data-guild-switch-desc]').textContent).toBe(t('guild.archiveDesc'));

  // ギルド holds reception, shop and facilities, with the description above the content.
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="guild"]').click();
  expect(switchTabs('guild')).toEqual(['reception', 'shop', 'facilities']);
  expect(activeTabs('guild')).toEqual(['reception']);
  expect(visibleSwitches()).toEqual(['guild']);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="reception"]').hidden).toBe(false);
  expect(el('#glGuild [data-guild-switch="guild"] [data-guild-switch-desc]').textContent).toBe(
    t('guild.receptionDesc'),
  );
  el<HTMLButtonElement>('#glGuild [data-guild-switch="guild"] [data-guild-tab="shop"]').click();
  expect(activeTabs('guild')).toEqual(['shop']);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="shop"]').hidden).toBe(false);
  expect(el('#glGuild [data-guild-switch="guild"] [data-guild-switch-desc]').textContent).toBe(t('guild.shopDesc'));
  el<HTMLButtonElement>('#glGuild [data-guild-switch="guild"] [data-guild-tab="facilities"]').click();
  expect(activeTabs('guild')).toEqual(['facilities']);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);
  expect(el('#glGuild [data-guild-switch="guild"] [data-guild-switch-desc]').textContent).toBe(
    t('guild.facilitiesDesc'),
  );

  // Going back to ダンジョン keeps the dungeons; going back to 仲間 keeps the archive; ギルド keeps the facilities.
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="dungeons"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="dungeons"]').hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="roster"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="archive"]').hidden).toBe(false);
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="guild"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(false);

  // The home screen has no switch and hides every list.
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  expect(visibleSwitches()).toEqual([]);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="archive"]').hidden).toBe(true);
  expect(el<HTMLElement>('#glGuild [data-guild-panel="facilities"]').hidden).toBe(true);
});

test('every destination shows its own list', () => {
  const markers: [Parameters<typeof showGuildTab>[0], string][] = [
    ['leagues', '#glLeagues .league'],
    ['dungeons', '#glDungeons [data-dungeon]'],
    ['roster', '#glRoster .roster-member'],
    ['archive', '#glArchive [data-archive-key]'],
    ['reception', '#glReception .reception-scout'],
    ['facilities', '#glFacilities [data-facility]'],
    ['shop', '#glShop [data-shop-item]'],
  ];
  for (const [tab, selector] of markers) {
    showGuildTab(tab);
    const panel = el<HTMLElement>(`#glGuild [data-guild-panel="${tab}"]`);
    expect(panel.hidden, `${tab} panel`).toBe(false);
    expect(panel.querySelector(selector), `${tab} content`).not.toBeNull();
    for (const [other] of markers) {
      if (other !== tab)
        expect(el<HTMLElement>(`#glGuild [data-guild-panel="${other}"]`).hidden, `${other} under ${tab}`).toBe(true);
    }
  }
});

test('the guild opens on its four league cards, the first open and the rest locked', () => {
  showGuildTab('leagues');

  // The guild carries one line of how-to-play under the match list, not a separate panel above the leagues.
  expect(document.querySelector('#glIntro')).toBeNull();

  // four leagues: the first opens now, the rest wait
  const leagues = el('#glLeagues').querySelectorAll<HTMLButtonElement>('.league');
  expect(leagues).toHaveLength(4);
  expect(leagues[0]!.disabled).toBe(false);
  expect(leagues[1]!.disabled).toBe(true);
  expect(el('#glLeagues').querySelectorAll('.league.locked')).toHaveLength(3);
  // A league's card lays its own battlefield across the top: the open league bright, a locked one grey but still shown.
  const noviceArt = el<HTMLImageElement>('#glLeagues [data-league="novice"] .league-art img');
  expect(noviceArt.getAttribute('src')).toBe(backdropSourceUrl('yard'));
  const hordeArt = el<HTMLImageElement>('#glLeagues [data-league="horde"] .league-art img');
  expect(hordeArt.getAttribute('src')).toBe(backdropSourceUrl('forest'));
  expect(el('#glLeagues [data-league="horde"] .league-mark').textContent).toBe(t('guild.locked'));
  expect(el('#glLeagues [data-league="novice"] .league-mark').textContent).toBe(t('guild.open'));

  // The open league's card shows the faces of the enemy kinds its matches bring, in the arena's order.
  const noviceFoes = [...el('#glLeagues [data-league="novice"]').querySelectorAll<HTMLImageElement>('.league-foe img')];
  expect(noviceFoes.map(image => image.src)).toEqual(
    (['grunt', 'golem', 'harpy', 'shaman'] as EnemyKind[]).map(kind => foeImage(kind).src),
  );
  // A locked league's card keeps its own kinds as dark shapes (the sniper and revenant join the horde's gale match).
  expect(el('#glLeagues [data-league="horde"]').querySelectorAll('.league-foe img')).toHaveLength(7);
  // The four cards reach the screen's lower half and still fit 1280x800 without a scroll.
  expect(el('#glLeagues').getBoundingClientRect().bottom).toBeGreaterThan(800 / 2);
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the guild grounds every tab on the guild hall picture', async () => {
  openGuild();
  showGuildTab('leagues');
  const backdrop = getComputedStyle(el<HTMLElement>('#glGuild')).backgroundImage;
  expect(backdrop).toContain('bg-guild-hall.png');
  const src = /url\("?([^")]+)"?\)/.exec(backdrop)?.[1] ?? '';
  expect(src).toBeTruthy();
  const image = new Image();
  image.src = src;
  await image.decode();
  expect(image.naturalWidth).toBe(416);
  expect(image.naturalHeight).toBe(234);
});

test('the trial buttons stay clear of the league cards on a short screen', async () => {
  await page.viewport(1280, 640);
  try {
    openGuild();
    showGuildTab('leagues');
    const button = el<HTMLButtonElement>('#glTrialSingle');
    button.scrollIntoView({ block: 'center' });
    const rect = button.getBoundingClientRect();
    expect(rect.width).toBeGreaterThan(0);
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    expect(hit === button || button.contains(hit)).toBe(true);
    button.click();
    expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
    expect(el<HTMLSelectElement>('#glDungeon').value).toBe('single');
  } finally {
    openGuild();
    await page.viewport(1280, 800);
  }
});

test('every league card shows its conquest reward in full in Japanese', () => {
  setLang('ja');
  try {
    // Switching tabs draws the guild again with the new language's names.
    showGuildTab('roster');
    showGuildTab('leagues');
    const texts = [...document.querySelectorAll<HTMLElement>('#glLeagues .league-reward-text')];
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) {
      const league = text.closest<HTMLElement>('.league')?.dataset.league ?? 'league';
      expect(text.scrollWidth, `${league} conquest reward`).toBeLessThanOrEqual(text.clientWidth);
    }
    // The longer Japanese names still let the four cards fit 1280x800 without a scroll.
    expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
  } finally {
    setLang(defaultLang());
    showGuildTab('roster');
    showGuildTab('leagues');
  }
});
