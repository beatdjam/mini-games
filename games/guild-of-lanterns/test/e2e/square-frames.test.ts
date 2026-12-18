import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, openLeague, resetLeague, setSeed, showGuildTab, showLeagueMatches } from './helpers.ts';

const guild = hordeConqueredGuild();
guild.money = 520;
guild.materials = 42;
guild.stranded = { 'archer-2': { dungeon: 'forest', floor: 3, left: 2 } };

beforeAll(async () => {
  await bootPage(guild);
});

const MAX_RADIUS = 2;
const CORNERS = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
] as const;
const RADIUS_TARGETS =
  'button, select, .gl-panel, .gl-btn, .gl-chip, .build-board, .build-rules, .rule, #glResult, #glDiveResult, #glBatchResult, .fight-info, .facility-picker, .sound-menu-popup';

function expectCornersAtMost2(): void {
  const nodes = [...document.querySelectorAll<HTMLElement>(RADIUS_TARGETS)];
  expect(nodes.length).toBeGreaterThan(0);
  for (const node of nodes) {
    const style = getComputedStyle(node);
    for (const corner of CORNERS) {
      expect(parseFloat(style[corner]), `${node.tagName}.${node.className} ${corner}`).toBeLessThanOrEqual(MAX_RADIUS);
    }
  }
}

function expectSteppedFrame(node: HTMLElement, name: string): void {
  const style = getComputedStyle(node);
  expect(style.clipPath, `${name} clip-path`).toContain('polygon');
  expect(style.boxShadow, `${name} inner frame`).toContain('inset');
  expect(style.borderTopStyle, `${name} outer frame`).toBe('solid');
  expect(parseFloat(style.borderTopWidth), `${name} outer frame width`).toBeGreaterThanOrEqual(1);
}

test('main buttons, tabs and cards keep their corners at 2px or less, with the stepped double frame', async () => {
  const homeCard = el<HTMLElement>('#glHomeCards .home-card');
  const homeGo = el<HTMLElement>('#glHomeCards .home-card-go');
  expectSteppedFrame(homeCard, 'home card');
  expectSteppedFrame(homeGo, 'home card button');
  expectCornersAtMost2();

  showGuildTab('roster');
  expectCornersAtMost2();
  el<HTMLButtonElement>('#glRoster .roster-name').click();
  expectSteppedFrame(el<HTMLElement>('#glRosterDetail .roster-detail-card'), 'roster detail');
  expectCornersAtMost2();
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();

  showGuildTab('reception');
  expectCornersAtMost2();

  showGuildTab('facilities');
  expectCornersAtMost2();

  openLeague('crypt');
  expectSteppedFrame(el<HTMLElement>('.build-board'), 'build board');
  expectSteppedFrame(el<HTMLElement>('.build-rules'), 'build rules');
  const main = el<HTMLButtonElement>('#glFight');
  expectSteppedFrame(main, 'main button');
  expect(getComputedStyle(main).boxShadow).toMatch(/201,\s*165,\s*96/);
  expectCornersAtMost2();

  resetLeague('novice');
  showLeagueMatches('novice');
  leagueMatch(0).click();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el<HTMLElement>('#glResult').hidden).toBe(false);
  expectSteppedFrame(el<HTMLElement>('#glResult'), 'result frame');
  expectCornersAtMost2();
});
