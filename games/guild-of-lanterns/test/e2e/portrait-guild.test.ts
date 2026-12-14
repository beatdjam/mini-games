// A phone held upright: every guild screen lines its cards up in one column, the small tabs sit above the parent tabs in
// one sideways-scrolling row, and nothing spills out of the 390x844 screen. The main presses keep a 44px height and the
// cards' words are not cut.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const W = 390;
const H = 844;

beforeAll(async () => {
  const guild = fullRosterGuild();
  guild.money = 5000;
  guild.materials = 100;
  await bootPage(guild, {}, { width: W, height: H });
});

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

// The page, its body, the app and the guild screen keep their width: a screen may scroll down, never sideways.
function noSideScroll(name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(W);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(W);
  expect(el<HTMLElement>('#glApp').getBoundingClientRect().right, `${name} app`).toBeLessThanOrEqual(W);
  const guild = el<HTMLElement>('#glGuild');
  expect(guild.scrollWidth, `${name} guild`).toBeLessThanOrEqual(guild.clientWidth + 1);
}

// A press stands inside the screen and takes a finger. Scrolling it into view first tells the same about buttons farther
// down the column.
function pressable(selector: string, name: string): void {
  const nodes = visible(selector);
  expect(nodes.length, `${name} count`).toBeGreaterThan(0);
  for (const node of nodes) {
    node.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = node.getBoundingClientRect();
    expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right, `${name} right`).toBeLessThanOrEqual(W + 0.5);
    expect(rect.width, `${name} width`).toBeGreaterThanOrEqual(44);
    expect(rect.height, `${name} height`).toBeGreaterThanOrEqual(44);
  }
}

// A card's words wrap inside it instead of running past an edge or being cut with an ellipsis.
function wholeText(selector: string, name: string): void {
  const nodes = visible(selector);
  expect(nodes.length, `${name} count`).toBeGreaterThan(0);
  for (const node of nodes) {
    expect(node.scrollWidth, `${name} width`).toBeLessThanOrEqual(node.clientWidth + 1);
    expect(node.scrollHeight, `${name} height`).toBeLessThanOrEqual(node.clientHeight + 1);
  }
}

test('the home screen stands the receptionist over the cards and the two ways in, without a sideways scroll', () => {
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
  noSideScroll('home');
  pressable('#glHomeCards .home-card-go', 'home card button');
  pressable('#glHomeEntries .home-entry', 'home way in');
  wholeText('#glHomeHeading', 'home heading');
  wholeText('#glHomeCards .home-card-name', 'home card name');
  wholeText('#glHomeEntries .home-entry-name', 'home entry name');
});

test('the small tabs take one row above the parent tabs and scroll sideways instead of wrapping', () => {
  showGuildTab('facilities');
  const guildRow = el<HTMLElement>('#glGuild [data-guild-subtabs="guild"]');
  expect(guildRow.hidden).toBe(false);
  const style = getComputedStyle(guildRow);
  expect(style.flexWrap).toBe('nowrap');
  expect(style.overflowX).toBe('auto');
  const rowRect = guildRow.getBoundingClientRect();
  expect(rowRect.left).toBeLessThanOrEqual(0.5);
  expect(rowRect.right).toBeGreaterThanOrEqual(W - 0.5);
  // The row sits directly on the parent tabs' top edge.
  expect(Math.abs(rowRect.bottom - el<HTMLElement>('#glGuildTabs').getBoundingClientRect().top)).toBeLessThanOrEqual(1);
  const tops = visible('#glGuild [data-guild-subtabs="guild"] [data-guild-tab]').map(
    button => button.getBoundingClientRect().top,
  );
  expect(tops.length).toBe(4);
  for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(0.5);
  pressable('#glGuild [data-guild-subtabs="guild"] [data-guild-tab]', 'guild small tab');

  showGuildTab('dungeons');
  expect(el<HTMLElement>('#glGuild [data-guild-subtabs="sortie"]').hidden).toBe(false);
  pressable('#glGuild [data-guild-subtabs="sortie"] [data-guild-tab]', 'sortie small tab');

  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  expect(visible('#glGuild [data-guild-subtabs] [data-guild-tab]')).toHaveLength(0);
});

test('the arena and the dungeons keep their cards in one column and their presses inside the screen', () => {
  showGuildTab('leagues');
  noSideScroll('leagues');
  pressable('#glLeagues .league', 'league card');
  pressable('#glTrialSingle', 'trial button');
  wholeText('#glLeagues .league-name', 'league name');
  wholeText('#glLeagues .league-reward-text', 'league reward');

  showGuildTab('dungeons');
  noSideScroll('dungeons');
  pressable('#glDungeons .dungeon-actions button', 'dungeon button');
  wholeText('#glDungeons .dungeon-name', 'dungeon name');
  wholeText('#glDungeons .dungeon-meta', 'dungeon numbers');
});

test('the roster keeps one member card to a column, and the detail takes the whole screen', () => {
  showGuildTab('roster');
  noSideScroll('roster');
  const seatTop = visible('#glRoster [data-roster-seat]').map(seat => seat.getBoundingClientRect().top);
  expect(seatTop.length).toBeGreaterThan(1);
  for (let at = 1; at < seatTop.length; at++)
    expect(seatTop[at]!, 'one card to a column').toBeGreaterThan(seatTop[at - 1]!);
  pressable('#glRoster .roster-toggle', 'deploy button');
  pressable('#glRoster .roster-dismiss', 'dismiss button');
  wholeText('#glRoster .roster-name', 'roster name');
  wholeText('#glRoster .roster-level', 'roster level');
  // The detail fills the phone's screen, over the tabs, and its close button stays reachable.
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
  const detail = el<HTMLElement>('#glRosterDetail');
  const rect = detail.getBoundingClientRect();
  expect(rect.left).toBeLessThanOrEqual(0.5);
  expect(rect.top).toBeLessThanOrEqual(0.5);
  expect(rect.right).toBeGreaterThanOrEqual(W - 0.5);
  expect(rect.bottom).toBeGreaterThanOrEqual(H - 0.5);
  pressable('#glRosterDetail .roster-detail-close', 'detail close');
  noSideScroll('detail');
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
  expect(el('#glRosterDetail')).toBeNull();

  const moved = el<HTMLElement>('#glRoster [data-roster-seat="4"]').querySelector<HTMLElement>('[data-roster-member]')
    ?.dataset.rosterMember;
  expect(moved).toBeTruthy();
  el<HTMLElement>('#glRoster [data-roster-seat="4"]').click();
  expect(el<HTMLElement>('#glRoster [data-roster-seat="4"]').dataset.rosterPick).toBe('own');
  // The press redraws the seats, so read the next seat from the page again.
  el<HTMLElement>('#glRoster [data-roster-seat="5"]').click();
  expect(
    el<HTMLElement>('#glRoster [data-roster-seat="5"]').querySelector<HTMLElement>('[data-roster-member]')?.dataset
      .rosterMember,
  ).toBe(moved);
});

test('the archive, reception and facilities stand their cards in one column', () => {
  showGuildTab('archive');
  noSideScroll('archive');
  wholeText('#glArchive .archive-name', 'archive name');
  wholeText('#glArchive .archive-desc', 'archive words');

  showGuildTab('reception');
  noSideScroll('reception');
  pressable('#glReception .reception-scout-hire', 'hire button');
  wholeText('#glReception .reception-scout-name', 'scout name');
  wholeText('#glReception .reception-rescue-place', 'rescue place');

  showGuildTab('facilities');
  noSideScroll('facilities');
  pressable('#glFacilities .facility-build', 'facility button');
  wholeText('#glFacilities .facility-name', 'facility name');
  wholeText('#glFacilities .facility-effect', 'facility effect');
});
