// The build screen reads in three groups — foes or destination, lineup, plan — with one main button that stays in
// view at the foot, the plan open under the face row, and rows the player can fix and then fight with.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, setLang, t } from '@engine/core/index.ts';
import { hordeConqueredGuild } from '../fixtures.ts';
import {
  bootPage,
  change,
  openGuild,
  openLeagueMatch,
  selectMember,
  setSeed,
  showGuildTab,
  $fight,
  $build,
} from './helpers.ts';

const SIZES = [
  [1280, 800],
  [390, 844],
  [360, 740],
  [540, 1170],
] as const;

beforeAll(async () => {
  await bootPage(hordeConqueredGuild());
  setLang('ja');
});

const nextFrame = (): Promise<void> =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(
    node => !node.closest('[hidden]') && node.getClientRects().length > 0,
  );
}

function overlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
}

function spacing(wide: boolean): void {
  document.getElementById('gl-layout-spacing')?.remove();
  if (!wide) return;
  const style = document.createElement('style');
  style.id = 'gl-layout-spacing';
  style.textContent = '* { letter-spacing: 0.08em !important; }';
  document.head.append(style);
}

function expectInsideViewport(name: string, width: number, height: number): void {
  expect(document.documentElement.scrollWidth, `${name} sideways`).toBeLessThanOrEqual(width + 1);
  expect(document.body.scrollWidth, `${name} body sideways`).toBeLessThanOrEqual(width + 1);
  expect(document.documentElement.scrollHeight, `${name} outer height`).toBeLessThanOrEqual(height + 1);
  expect(document.body.scrollHeight, `${name} body height`).toBeLessThanOrEqual(height + 1);
}

function expectMainButton(name: string, width: number, height: number, label: string, withTestRun = true): void {
  // Only one main button is on the screen, and the old sheet's duplicate is gone.
  expect(document.querySelector('#glBuildFight'), `${name} duplicate main button`).toBeNull();
  const mains = visible('.gl-btn-main').filter(node => node.closest('#glBuild'));
  expect(mains, `${name} main buttons`).toHaveLength(1);
  const main = el<HTMLButtonElement>('#glFight');
  expect(mains[0]).toBe(main);
  expect(main.textContent).toBe(label);
  const rect = main.getBoundingClientRect();
  expect(rect.left, `${name} main left`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.right, `${name} main right`).toBeLessThanOrEqual(width + 0.5);
  expect(rect.top, `${name} main top`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.bottom, `${name} main bottom`).toBeLessThanOrEqual(height + 0.5);
  expect(rect.height, `${name} main height`).toBeGreaterThanOrEqual(44);
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  expect(hit && (hit === main || main.contains(hit)), `${name} main hit`).toBe(true);

  // The test run sits beside the main button in the same bar, quiet and separate.
  const testRun = el<HTMLButtonElement>('#glTestRun');
  if (withTestRun) {
    expect(testRun.hidden, `${name} test run shown`).toBe(false);
    const testRect = testRun.getBoundingClientRect();
    expect(overlap(testRect, rect), `${name} test run clear of main`).toBe(false);
    expect(
      Math.max(testRect.top, rect.top) <= Math.min(testRect.bottom, rect.bottom),
      `${name} test run on the main row`,
    ).toBe(true);
    expect(testRect.bottom, `${name} test run inside viewport`).toBeLessThanOrEqual(height + 0.5);
  } else {
    expect(testRun.hidden, `${name} no test run`).toBe(true);
  }

  // The button stays in view after the screen scrolls down (portrait) or as the column stays still (wide).
  const build = el<HTMLElement>('#glBuild');
  build.scrollTop = build.scrollHeight;
  const after = main.getBoundingClientRect();
  expect(after.bottom, `${name} main stays in view`).toBeLessThanOrEqual(height + 0.5);
  expect(after.top, `${name} main stays at the foot`).toBeGreaterThanOrEqual(0);
  build.scrollTop = 0;
}

function expectSectionsStacked(name: string, portrait: boolean): void {
  const foes = el<HTMLElement>('#glBuildTop').getBoundingClientRect();
  const lineup = el<HTMLElement>('#glLineup').getBoundingClientRect();
  const plan = el<HTMLElement>('.build-plan-section').getBoundingClientRect();
  if (portrait) {
    expect(lineup.top, `${name} lineup under foes`).toBeGreaterThanOrEqual(foes.bottom - 0.5);
    expect(plan.top, `${name} plan under lineup`).toBeGreaterThanOrEqual(lineup.bottom - 0.5);
  } else {
    // Wide: foes and lineup on the left; retreat (if any) and plan on the right.
    expect(foes.right, `${name} foes left of plan`).toBeLessThanOrEqual(plan.left + 0.5);
    expect(lineup.right, `${name} lineup left of plan`).toBeLessThanOrEqual(plan.left + 0.5);
  }
}

function expectEnemyCards(name: string, box: string, count: number): void {
  const cards = visible(`${box} .arena-enemy`);
  expect(cards, `${name} foe cards`).toHaveLength(count);
  for (const card of cards) {
    expect(card.querySelector('.foe-face'), `${name} foe face`).toBeTruthy();
    expect(card.querySelector('.arena-enemy-name')?.textContent, `${name} foe name`).toBeTruthy();
    expect(card.querySelector('.foe-hp')?.textContent, `${name} foe hp`).toMatch(/HP \d+/);
    expect(card.querySelector('.foe-element')?.textContent, `${name} foe element`).toBeTruthy();
    expect(card.querySelector('.foe-feature')?.textContent, `${name} foe feature`).toBeTruthy();
  }
}

async function checkArenaLayout(w: number, h: number, wideLetters: boolean): Promise<void> {
  await page.viewport(w, h);
  await nextFrame();
  spacing(wideLetters);
  openGuild();
  openLeagueMatch('crypt', 7);
  await nextFrame();
  const name = `arena ${w}x${h}${wideLetters ? ' spaced' : ''}`;
  const portrait = w <= 600 || h > w;
  expect($build().hidden).toBe(false);
  expectInsideViewport(name, w, h);

  // The first group offers the opponents before any press.
  expect(el('#glFirstTitle').textContent).toBe(t('builder.foeTitle'));
  expect(el('#glFirstDesc').textContent).toBe(t('builder.foeDesc'));
  expectEnemyCards(name, '#glArenaEnemies', 3);
  expectSectionsStacked(name, portrait);
  expectMainButton(name, w, h, t('arena.fight'));

  // The plan's faces and rows are open from the start, with condition and action chips in different colours.
  expect(visible('#glBuildFaces .build-face').length).toBeGreaterThan(0);
  const rows = visible('#glParty .rule[data-member="0"]');
  expect(rows.length).toBeGreaterThan(0);
  const row = el<HTMLElement>('#glParty .rule[data-member="0"][data-slot="0"]');
  const when = row.querySelector<HTMLElement>('[data-role="when-word"]')!;
  const then = row.querySelector<HTMLElement>('[data-role="then-word"]')!;
  expect(when.className).toContain('rule-word-when');
  expect(then.className).toContain('rule-word-then');
  expect(getComputedStyle(when).backgroundColor, `${name} condition colour`).not.toBe(
    getComputedStyle(then).backgroundColor,
  );
  expect(parseFloat(getComputedStyle(when).fontSize), `${name} chip font`).toBeGreaterThanOrEqual(14);

  // In the upright sizes every press in the plan and buttons takes a finger.
  if (portrait) {
    for (const node of visible(
      '#glBuildActions button, #glBuildFaces .build-face, #glParty .rule-word, #glParty .rule-move, #glDivePicks .dive-pick',
    )) {
      const rect = node.getBoundingClientRect();
      expect(rect.width, `${name} press width`).toBeGreaterThanOrEqual(43.5);
      expect(rect.height, `${name} press height`).toBeGreaterThanOrEqual(43.5);
    }
  }

  // Fixing a row and pressing the one main button starts the fight.
  selectMember(0);
  change('#glParty [data-member="0"][data-slot="0"][data-role="when"]', 'lowestHpEnemy');
  change('#glParty [data-member="0"][data-slot="0"][data-role="then"]', 'attack');
  expect(
    el('#glParty .rule[data-member="0"][data-slot="0"]').dataset.ruleSentence,
    `${name} rule sentence after the fix`,
  ).toContain(t('condition.lowestHpEnemy'));
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  await expect.poll(() => !$fight().hidden, { timeout: 15000 }).toBe(true);
  expect($build().hidden).toBe(true);

  // Coming back keeps the fixed row and puts the last battle's counts under the row.
  await expect.poll(() => !el<HTMLElement>('#glResult').hidden, { timeout: 15000 }).toBe(true);
  if (!el<HTMLButtonElement>('#glRebuild').hidden) el<HTMLButtonElement>('#glRebuild').click();
  else el<HTMLButtonElement>('#glNext').click();
  await nextFrame();
  expect($build().hidden).toBe(false);
  const fixed = el<HTMLElement>('#glParty .rule[data-member="0"][data-slot="0"]');
  expect(fixed.dataset.ruleSentence).toContain(t('condition.lowestHpEnemy'));
  const counts = fixed.querySelector<HTMLElement>('.rule-counts')!.getBoundingClientRect();
  const sentence = fixed.querySelector<HTMLElement>('.rule-sentence')!.getBoundingClientRect();
  expect(counts.top, `${name} counts under the row`).toBeGreaterThanOrEqual(sentence.top - 0.5);
  expect(fixed.querySelector('.rule-hits')?.textContent, `${name} hit count`).toContain('前の戦い');
  spacing(false);
  el<HTMLButtonElement>('#glBackToGuild').click();
  openGuild();
}

test('the arena build reads foes, lineup and plan in order, with one main button always in view at four sizes', async () => {
  for (const [w, h] of SIZES) await checkArenaLayout(w, h, false);
  await page.viewport(1280, 800);
});

test('the arena build keeps its sections clear with wider letter spacing at the three sizes', async () => {
  for (const [w, h] of [
    [1280, 800],
    [390, 844],
    [540, 1170],
  ] as const) {
    await checkArenaLayout(w, h, true);
  }
  await page.viewport(1280, 800);
});

test('the dungeon departure reads destination, lineup, retreat and plan, with one main button in view', async () => {
  for (const [w, h] of SIZES) {
    await page.viewport(w, h);
    await nextFrame();
    showGuildTab('dungeons');
    el<HTMLButtonElement>('#glDungeons [data-dungeon-go="forest"]').click();
    await nextFrame();
    const name = `departure ${w}x${h}`;
    expect($build().hidden).toBe(false);
    expectInsideViewport(name, w, h);
    expect(el('#glFirstTitle').textContent).toBe(t('builder.destinationTitle'));
    expect(el('#glFirstDesc').textContent).toBe(t('builder.destinationDesc'));
    expectEnemyCards(name, '#glDiveFoes', 3);
    expectSectionsStacked(name, w <= 600 || h > w);
    const retreat = el<HTMLElement>('#glRetreatSection').getBoundingClientRect();
    const plan = el<HTMLElement>('.build-plan-section').getBoundingClientRect();
    if (w <= 600 || h > w) expect(plan.top, `${name} plan under retreat`).toBeGreaterThanOrEqual(retreat.bottom - 0.5);
    else expect(plan.top, `${name} plan under retreat in the column`).toBeGreaterThanOrEqual(retreat.bottom - 0.5);
    expectMainButton(name, w, h, t('battle.dive'), false);
    el<HTMLButtonElement>('#glBackToGuild').click();
  }
  await page.viewport(1280, 800);
});
