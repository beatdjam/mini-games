// A phone held upright: the build screen puts the board on top, the party's faces under it, and the chosen member's
// plan sheet up from the foot. The rows stay readable, the main button stays in reach, and nothing spills sideways.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { bootPage, openLeagueMatch, setRule, showGuildTab } from './helpers.ts';

const W = 390;
const H = 844;

beforeAll(async () => {
  await bootPage(noviceConqueredGuild(), {}, { width: W, height: H });
});

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

// The page, its body, the app and the build screen keep their width: a screen may scroll down, never sideways.
function noSideScroll(name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(W);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(W);
  expect(el<HTMLElement>('#glApp').getBoundingClientRect().right, `${name} app`).toBeLessThanOrEqual(W);
  const build = el<HTMLElement>('#glBuild');
  expect(build.scrollWidth, `${name} build`).toBeLessThanOrEqual(build.clientWidth + 1);
}

// A press stands inside the screen and takes a finger. Scrolling it into view first tells the same about presses
// farther down the screen.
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

// Words wrap inside their chip instead of running past an edge or being cut with an ellipsis.
function wholeText(selector: string, name: string): void {
  const nodes = visible(selector);
  expect(nodes.length, `${name} count`).toBeGreaterThan(0);
  for (const node of nodes) {
    expect(node.scrollWidth, `${name} width`).toBeLessThanOrEqual(node.clientWidth + 1);
    expect(node.scrollHeight, `${name} height`).toBeLessThanOrEqual(node.clientHeight + 1);
  }
}

test('the board sits on top, a face opens the plan sheet, and every row of the member can be read', () => {
  openLeagueMatch('novice', 1);
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  noSideScroll('build');

  // The board is above the party's faces, and every face takes a finger inside the screen.
  const board = el<HTMLElement>('#glBoard').getBoundingClientRect();
  const faces = visible('#glBuildFaces .build-face');
  expect(faces.length).toBeGreaterThan(0);
  for (const face of faces) {
    const rect = face.getBoundingClientRect();
    expect(rect.top, 'face under the board').toBeGreaterThanOrEqual(board.bottom - 0.5);
    expect(rect.left).toBeGreaterThanOrEqual(-0.5);
    expect(rect.right).toBeLessThanOrEqual(W + 0.5);
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
  }

  // The sheet waits closed, but the top band keeps the main button in reach.
  expect(visible('#glParty .rule')).toHaveLength(0);
  pressable('#glFight', 'top main button');

  // A press on the first face opens the sheet and brings up that member's rows.
  const firstFaceBottom = faces[0]!.getBoundingClientRect().bottom;
  faces[0]!.click();
  expect(el<HTMLElement>('#glBuild').classList.contains('sheet-open')).toBe(true);
  const sheetBar = el<HTMLElement>('#glBuild .build-sheet-bar').getBoundingClientRect();
  expect(sheetBar.top, 'sheet under the faces').toBeGreaterThanOrEqual(firstFaceBottom - 0.5);
  pressable('#glBuildFight', 'sheet main button');

  const rows = visible('#glParty .rule[data-member="0"]');
  expect(rows.length).toBeGreaterThan(1);
  for (const row of rows) {
    row.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = row.getBoundingClientRect();
    expect(rect.left, 'row left').toBeGreaterThanOrEqual(-0.5);
    expect(rect.right, 'row right').toBeLessThanOrEqual(W + 0.5);
  }
  wholeText('#glParty .rule-word', 'rule word');

  // The up and down buttons still put the rows in a new order.
  setRule(0, 0, 'alwaysSelf', 'guard');
  setRule(0, 1, 'nearestEnemy', 'attack');
  const row = (slot: number): HTMLElement => el<HTMLElement>(`#glParty .rule[data-member="0"][data-slot="${slot}"]`);
  const sentence = (slot: number): string => row(slot).dataset.ruleSentence ?? '';
  const first = sentence(0);
  const second = sentence(1);
  expect(first).not.toBe(second);
  row(0).querySelector<HTMLButtonElement>('[data-role="move-down"]')!.click();
  expect(sentence(0)).toBe(second);
  expect(sentence(1)).toBe(first);
});

test('the dungeon departure wraps the floor, party and retreat chips above the board', () => {
  showGuildTab('dungeons');
  el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  noSideScroll('dungeon departure');

  for (const [selector, name] of [
    ['#glDungeonFloors .floor-chip', 'floor chip'],
    ['#glDivePicks .dive-pick', 'party chip'],
    ['#glRetreat .retreat-word', 'retreat chip'],
  ] as const) {
    const nodes = visible(selector);
    expect(nodes.length, `${name} count`).toBeGreaterThan(0);
    // The press checks below scroll the page, so read the board again for each group of chips.
    const board = el<HTMLElement>('#glBoard').getBoundingClientRect().top;
    for (const node of nodes) {
      const rect = node.getBoundingClientRect();
      expect(rect.bottom, `${name} above the board`).toBeLessThanOrEqual(board + 0.5);
    }
    pressable(selector, name);
    wholeText(selector, name);
  }
  for (const selector of ['#glDungeonFloors', '#glDivePicks', '#glRetreat']) {
    expect(getComputedStyle(el<HTMLElement>(selector)).flexWrap, `${selector} wraps`).toBe('wrap');
  }
});
