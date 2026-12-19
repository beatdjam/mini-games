// A phone held upright at 390x844, 360x740 and 540x1170: the top band stays compact and clear, the screen actions fold
// into the ellipsis panel, the guild screens reach their last card above the fixed tabs, and only one part scrolls.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage, showGuildTab, showLeagueMatches } from './helpers.ts';

const SIZES = [
  [390, 844],
  [360, 740],
  [540, 1170],
] as const;

const guild = fullRosterGuild();
guild.money = 5000;
guild.materials = 100;
guild.warehouse = ['ironSword', 'leatherArmor', 'woodenCharm'];

beforeAll(async () => {
  await bootPage(guild, { settings: { sfx: 0.5, bgm: 0.3, muted: false } }, { width: 390, height: 844 });
});

const nextFrame = (): Promise<void> =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
}

function describeNode(node: HTMLElement): string {
  return `${node.tagName.toLowerCase()}#${node.id}.${node.className}`;
}

// The top band stays two rows high and its visible parts stay inside it without touching or cutting their words.
function expectTopbar(name: string, width: number): void {
  const bar = el<HTMLElement>('.topbar');
  const barRect = bar.getBoundingClientRect();
  expect(barRect.right, `${name} band right`).toBeLessThanOrEqual(width + 0.5);
  expect(barRect.height, `${name} band height`).toBeLessThanOrEqual(120);
  const parts = visible(
    '.topbar-brand, .topbar .title, .topbar-context, #glGuildPurse, #glSoundButton, #glTopMenuButton, #glFight',
  ).filter(node => !node.closest('[hidden]'));
  expect(parts.length, `${name} band parts`).toBeGreaterThan(0);
  for (const node of parts) {
    const rect = node.getBoundingClientRect();
    expect(rect.left, `${name} ${describeNode(node)} left`).toBeGreaterThanOrEqual(barRect.left - 0.5);
    expect(rect.right, `${name} ${describeNode(node)} right`).toBeLessThanOrEqual(barRect.right + 0.5);
    expect(rect.top, `${name} ${describeNode(node)} top`).toBeGreaterThanOrEqual(barRect.top - 0.5);
    expect(rect.bottom, `${name} ${describeNode(node)} bottom`).toBeLessThanOrEqual(barRect.bottom + 0.5);
    expect(node.scrollWidth, `${name} ${describeNode(node)} width`).toBeLessThanOrEqual(node.clientWidth + 1);
    expect(node.scrollHeight, `${name} ${describeNode(node)} height`).toBeLessThanOrEqual(node.clientHeight + 1);
  }
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!;
      const b = parts[j]!;
      if (a.contains(b) || b.contains(a)) continue;
      expect(
        overlaps(a.getBoundingClientRect(), b.getBoundingClientRect()),
        `${name} ${describeNode(a)} <> ${describeNode(b)}`,
      ).toBe(false);
    }
  }
  const documentWidth = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  expect(documentWidth, `${name} sideways`).toBeLessThanOrEqual(width + 1);
}

// The ellipsis opens the screen actions under the band as large presses that stay inside the phone.
function expectActionMenu(name: string, width: number, height: number): void {
  const button = el<HTMLButtonElement>('#glTopMenuButton');
  expect(visible('#glTopMenu button'), `${name} menu starts closed`).toHaveLength(0);
  const buttonRect = button.getBoundingClientRect();
  expect(buttonRect.width, `${name} menu width`).toBeGreaterThanOrEqual(44);
  expect(buttonRect.height, `${name} menu height`).toBeGreaterThanOrEqual(44);
  button.click();
  expect(button.getAttribute('aria-expanded'), `${name} menu open`).toBe('true');
  const panel = el<HTMLElement>('#glTopMenu').getBoundingClientRect();
  expect(panel.left, `${name} panel left`).toBeGreaterThanOrEqual(-0.5);
  expect(panel.right, `${name} panel right`).toBeLessThanOrEqual(width + 0.5);
  expect(panel.bottom, `${name} panel bottom`).toBeLessThanOrEqual(height + 0.5);
  const actions = visible('#glTopMenu button');
  expect(actions.length, `${name} menu actions`).toBeGreaterThan(0);
  for (const action of actions) {
    const rect = action.getBoundingClientRect();
    expect(rect.left, `${name} ${describeNode(action)} left`).toBeGreaterThanOrEqual(panel.left - 0.5);
    expect(rect.right, `${name} ${describeNode(action)} right`).toBeLessThanOrEqual(panel.right + 0.5);
    expect(rect.top, `${name} ${describeNode(action)} top`).toBeGreaterThanOrEqual(panel.top - 0.5);
    expect(rect.bottom, `${name} ${describeNode(action)} bottom`).toBeLessThanOrEqual(panel.bottom + 0.5);
    expect(rect.width, `${name} ${describeNode(action)} width`).toBeGreaterThanOrEqual(43.5);
    expect(rect.height, `${name} ${describeNode(action)} height`).toBeGreaterThanOrEqual(43.5);
  }
  const menu = el<HTMLElement>('#glTopMenu');
  expect(menu.scrollWidth).toBeLessThanOrEqual(menu.clientWidth + 1);
  button.click();
  expect(visible('#glTopMenu button'), `${name} menu closes`).toHaveLength(0);
}

// Only the named container may scroll vertically; a second visible vertical scroller would be a double scroll.
function expectSingleVerticalScroller(name: string, allowed: string[]): void {
  const scrollers = visible('body *')
    .filter(node => !node.closest('[hidden]'))
    .filter(node => {
      const style = getComputedStyle(node);
      return (style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 2;
    })
    .map(node => (node.id ? `#${node.id}` : node.className))
    .filter(label => !allowed.some(part => label.includes(part)));
  expect(scrollers, `${name} extra scrollers`).toEqual([]);
}

// The last card of a guild screen scrolls up above the fixed small tabs and parent tabs.
function expectGuildScreenReachesLast(name: string, width: number): void {
  const panel = document.querySelector<HTMLElement>('.guild-panel:not([hidden])')!;
  const guildNode = el<HTMLElement>('#glGuild');
  expect(guildNode.scrollWidth, `${name} guild sideways`).toBeLessThanOrEqual(guildNode.clientWidth + 1);
  const barTop = Math.min(
    ...visible('#glGuildTabs, .guild-subtabs:not([hidden])').map(node => node.getBoundingClientRect().top),
  );
  window.scrollTo(0, document.documentElement.scrollHeight);
  const parts = [...panel.querySelectorAll<HTMLElement>('*')].filter(
    node => node.getClientRects().length > 0 && !node.closest('[hidden]'),
  );
  const lastBottom = Math.max(...parts.map(node => node.getBoundingClientRect().bottom));
  expect(lastBottom, `${name} last card above the tabs`).toBeLessThanOrEqual(barTop + 1);
  expect(document.documentElement.scrollWidth, `${name} document sideways`).toBeLessThanOrEqual(width + 1);
  window.scrollTo(0, 0);
}

function expectDetailReachesLast(name: string, width: number, height: number): void {
  const detail = el<HTMLElement>('#glRosterDetail');
  const rect = detail.getBoundingClientRect();
  expect(rect.left, `${name} overlay left`).toBeLessThanOrEqual(0.5);
  expect(rect.top, `${name} overlay top`).toBeLessThanOrEqual(0.5);
  expect(rect.right, `${name} overlay right`).toBeGreaterThanOrEqual(width - 0.5);
  expect(rect.bottom, `${name} overlay bottom`).toBeGreaterThanOrEqual(height - 0.5);
  const atFoot = document.elementFromPoint(width / 2, height - 10);
  expect(atFoot && detail.contains(atFoot), `${name} over the fixed tabs`).toBe(true);
  const card = detail.querySelector<HTMLElement>('.roster-detail-card')!;
  expect(card.scrollWidth, `${name} card sideways`).toBeLessThanOrEqual(card.clientWidth + 1);
  card.scrollTop = card.scrollHeight;
  const parts = [...card.querySelectorAll<HTMLElement>('*')].filter(node => node.getClientRects().length > 0);
  const lastBottom = Math.max(...parts.map(node => node.getBoundingClientRect().bottom));
  expect(lastBottom, `${name} last block`).toBeLessThanOrEqual(card.getBoundingClientRect().bottom + 1);
  card.scrollTop = 0;
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
}

async function checkBuild(name: string, width: number, height: number): Promise<void> {
  expectTopbar(name, width);
  expectActionMenu(name, width, height);
  expect(document.documentElement.scrollHeight, `${name} outer height`).toBeLessThanOrEqual(height + 1);
  expect(document.body.scrollHeight, `${name} body height`).toBeLessThanOrEqual(height + 1);
  const build = el<HTMLElement>('#glBuild');
  expect(build.scrollWidth, `${name} sideways`).toBeLessThanOrEqual(build.clientWidth + 1);
  expectSingleVerticalScroller(name, ['#glBuild']);
  build.scrollTop = build.scrollHeight;
  const parts = [...build.querySelectorAll<HTMLElement>('*')].filter(
    node => node.getClientRects().length > 0 && !node.closest('[hidden]'),
  );
  const lastBottom = Math.max(...parts.map(node => node.getBoundingClientRect().bottom));
  expect(lastBottom, `${name} last row`).toBeLessThanOrEqual(build.getBoundingClientRect().bottom + 1);
  expect(lastBottom, `${name} last row in phone`).toBeLessThanOrEqual(height + 0.5);
  build.scrollTop = 0;
}

test('the upright guild, build and action menu screens keep their band and scroll range at three sizes', async () => {
  for (const [W, H] of SIZES) {
    await page.viewport(W, H);
    await nextFrame();

    el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
    window.scrollTo(0, 0);
    expectTopbar('home', W);
    expectGuildScreenReachesLast('home', W);
    expectSingleVerticalScroller('home', []);
    expect(el<HTMLElement>('#glTopMenuButton').getClientRects(), 'no menu on the guild screens').toHaveLength(0);

    for (const [tab, name] of [
      ['leagues', 'leagues'],
      ['dungeons', 'dungeons'],
      ['roster', 'roster'],
      ['reception', 'reception'],
      ['facilities', 'facilities'],
      ['shop', 'shop'],
    ] as const) {
      showGuildTab(tab);
      window.scrollTo(0, 0);
      expectTopbar(name, W);
      expectGuildScreenReachesLast(name, W);
      expectSingleVerticalScroller(name, []);
    }

    showLeagueMatches('novice');
    expect(el<HTMLElement>('#glLeagueMatches').hidden).toBe(false);
    window.scrollTo(0, 0);
    expectTopbar('league matches', W);
    expectGuildScreenReachesLast('league matches', W);
    expectSingleVerticalScroller('league matches', []);

    showGuildTab('roster');
    el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
    expectDetailReachesLast('detail', W, H);
    showGuildTab('reception');
    el<HTMLButtonElement>('#glReception .reception-scout-name').click();
    expectDetailReachesLast('scout detail', W, H);

    el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
    el<HTMLButtonElement>('#glSoundButton').click();
    expect(el<HTMLElement>('#glSoundMenu').hidden).toBe(false);
    const sound = el<HTMLElement>('#glSoundMenu').getBoundingClientRect();
    expect(sound.left).toBeGreaterThanOrEqual(-0.5);
    expect(sound.right).toBeLessThanOrEqual(W + 0.5);
    el<HTMLButtonElement>('#glSoundButton').click();

    showLeagueMatches('novice');
    const match =
      document.querySelector<HTMLButtonElement>('#glLeagueMatches .league-match:not([disabled]):not(.won)') ??
      document.querySelector<HTMLButtonElement>('#glLeagueMatches .league-match:not([disabled])');
    match!.click();
    el<HTMLButtonElement>('#glBuildFaces .build-face').click();
    await checkBuild('build arena', W, H);
    el<HTMLButtonElement>('#glBackToGuild').click();

    showGuildTab('dungeons');
    el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
    el<HTMLButtonElement>('#glBuildFaces .build-face').click();
    await checkBuild('build dungeon', W, H);
    el<HTMLButtonElement>('#glBackToGuild').click();
    window.scrollTo(0, 0);
  }
});
