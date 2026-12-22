// The three short explanations on the build and facility screens: how many can fight in the arena, the action a
// condition changed to, and the effect of a facility just built. Each stays inside the wide, upright and tester sizes.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, change, openLeagueMatch, selectMember, setRule, showGuildTab } from './helpers.ts';

const GUILD = freshGuild();
GUILD.money = 1000;
GUILD.materials = 1000;

const SIZES = [
  { width: 1280, height: 800, name: 'wide' },
  { width: 390, height: 844, name: 'upright' },
  { width: 540, height: 1170, name: 'tester' },
] as const;

beforeAll(async () => {
  await bootPage(GUILD);
});

function expectNoSideScroll(width: number, name: string): void {
  expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(width);
  expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(width);
  expect(el<HTMLElement>('#glApp').getBoundingClientRect().right, `${name} app`).toBeLessThanOrEqual(width + 0.5);
}

function expectInsideWidth(node: HTMLElement, width: number, name: string): void {
  const rect = node.getBoundingClientRect();
  expect(rect.width, `${name} width`).toBeGreaterThan(0);
  expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.right, `${name} right`).toBeLessThanOrEqual(width + 0.5);
}

test('building a facility writes its effect on the card until the facilities tab redraws', async () => {
  showGuildTab('facilities');
  el<HTMLButtonElement>('#glFacilities [data-facility-build="barracks"]').click();

  const card = el<HTMLElement>('#glFacilities [data-facility="barracks"]');
  const effect = card.querySelector('.facility-effect')?.textContent ?? '';
  expect(effect).toBe(t('guild.facilityRoster', { n: 10 }));
  const expected = t('guild.facilityBuilt', { name: t('guild.facility.barracks'), effect });
  expect(card.querySelector('.facility-built')?.textContent).toBe(expected);

  for (const size of SIZES) {
    await page.viewport(size.width, size.height);
    expectNoSideScroll(size.width, `facilities ${size.name}`);
    const panel = el<HTMLElement>('.guild-panel[data-guild-panel="facilities"]');
    expect(panel.scrollWidth, `facilities ${size.name} panel`).toBeLessThanOrEqual(panel.clientWidth + 1);
    const notice = el<HTMLElement>('#glFacilities [data-facility="barracks"] .facility-built');
    expect(notice.textContent).toBe(expected);
    expectInsideWidth(notice, size.width, `facilities ${size.name} notice`);
    if (size.width === 1280) expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(size.height);
  }
  await page.viewport(1280, 800);

  showGuildTab('roster');
  showGuildTab('facilities');
  expect(document.querySelector('#glFacilities .facility-built')).toBeNull();
});

test('the arena build names how many can fight and marks the bench', async () => {
  openLeagueMatch('novice', 0);
  const line = el<HTMLElement>('#glArenaSeats');
  expect(line.hidden).toBe(false);
  expect(line.textContent).toBe(t('builder.seatLimit', { n: 3 }));
  const bench = el<HTMLButtonElement>('#glDivePicks [data-dive-pick="swordsman-2"]');
  expect(bench.getAttribute('aria-pressed')).toBe('false');
  expect(bench.querySelector('[data-mark="bench"]')?.textContent).toBe(t('guild.bench'));

  for (const size of SIZES) {
    await page.viewport(size.width, size.height);
    expectNoSideScroll(size.width, `arena build ${size.name}`);
    const build = el<HTMLElement>('#glBuild');
    expect(build.scrollWidth, `arena build ${size.name} scroll`).toBeLessThanOrEqual(build.clientWidth + 1);
    const current = el<HTMLElement>('#glArenaSeats');
    expect(current.hidden).toBe(false);
    expect(current.textContent).toBe(t('builder.seatLimit', { n: 3 }));
    expectInsideWidth(current, size.width, `arena build ${size.name} line`);
    if (size.width === 1280) expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(size.height);
  }
  await page.viewport(1280, 800);
});

test('a condition that changes the action shows a one-line note on that row, then it fades', async () => {
  openLeagueMatch('novice', 0);
  selectMember(0);
  setRule(0, 0, 'nearestEnemy', 'attack');
  const when = '#glParty [data-member="0"][data-slot="0"][data-role="when"]';
  const row = '#glParty .rule[data-member="0"][data-slot="0"]';
  let next = 'selfHpBelow:50';

  for (const size of SIZES) {
    await page.viewport(size.width, size.height);
    change(when, next);
    const note = el<HTMLElement>(`${row} .rule-auto-note`);
    const action = next === 'selfHpBelow:50' ? 'guard' : 'attack';
    expect(note.textContent).toBe(t('builder.autoActionNote', { action: t(`action.${action}`) }));
    expectInsideWidth(note, size.width, `auto note ${size.name}`);
    expectNoSideScroll(size.width, `auto note ${size.name}`);
    const rule = el<HTMLElement>(row);
    expect(rule.scrollWidth, `auto note ${size.name} row`).toBeLessThanOrEqual(rule.clientWidth + 1);
    next = next === 'selfHpBelow:50' ? 'nearestEnemy' : 'selfHpBelow:50';
  }
  await page.viewport(1280, 800);

  // The condition changes but the action stays guard: the note does not stay or come back.
  change(when, 'alwaysSelf');
  expect(document.querySelector(`${row} .rule-auto-note`)).toBeNull();

  // A fresh change that does replace the action shows the note again, and it goes away after its time.
  change(when, 'nearestEnemy');
  expect(el<HTMLElement>(`${row} .rule-auto-note`).textContent).toBe(
    t('builder.autoActionNote', { action: t('action.attack') }),
  );
  await expect.poll(() => document.querySelector(`${row} .rule-auto-note`), { timeout: 6000 }).toBeNull();
});
