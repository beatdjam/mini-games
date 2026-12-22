// A phone held upright at 390x844, 360x740 and 540x1170, and a wide 1280x800 screen: the fight's three speeds and the
// arena build's test run stay in the band without opening the ellipsis panel, and the band keeps its parts inside it
// without overlap or overflow, also with wider letter spacing and with every press at least 44px on the upright sizes.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, setSeed, showLeagueMatches } from './helpers.ts';

const PORTRAIT_SIZES = [
  [390, 844],
  [360, 740],
  [540, 1170],
] as const;
const WIDE_SIZE = [1280, 800] as const;

beforeAll(async () => {
  await bootPage(freshGuild(), { settings: { sfx: 0.5, bgm: 0.3, muted: false } }, { width: 390, height: 844 });
  await setSeed(0);
});

const nextFrame = (): Promise<void> =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
}

function spacingStyle(wide: boolean): void {
  document.getElementById('gl-test-spacing')?.remove();
  if (!wide) return;
  const style = document.createElement('style');
  style.id = 'gl-test-spacing';
  style.textContent = '* { letter-spacing: 0.08em !important; }';
  document.head.append(style);
}

async function expectBand(name: string, width: number, height: number, portrait: boolean): Promise<void> {
  const bar = el<HTMLElement>('.topbar');
  const barRect = bar.getBoundingClientRect();
  expect(barRect.left, `${name} band left`).toBeGreaterThanOrEqual(-0.5);
  expect(barRect.right, `${name} band right`).toBeLessThanOrEqual(width + 0.5);
  expect(barRect.height, `${name} band height`).toBeLessThanOrEqual(portrait ? 120 : 60);
  const parts = visible(
    '.topbar-brand, .topbar .title, .topbar-context, #glGuildPurse, #glSoundButton, #glTopMenuButton, #glTestRun, #glFight, #glFightSpeed button',
  ).filter(node => !node.closest('[hidden]'));
  expect(parts.length, `${name} band parts`).toBeGreaterThan(0);
  for (const node of parts) {
    const rect = node.getBoundingClientRect();
    const label = `${name} ${node.id || node.className || node.tagName}`;
    expect(rect.left, `${label} left`).toBeGreaterThanOrEqual(barRect.left - 0.5);
    expect(rect.right, `${label} right`).toBeLessThanOrEqual(barRect.right + 0.5);
    expect(rect.top, `${label} top`).toBeGreaterThanOrEqual(barRect.top - 0.5);
    expect(rect.bottom, `${label} bottom`).toBeLessThanOrEqual(barRect.bottom + 0.5);
    if (!node.classList.contains('topbar-context')) {
      expect(node.scrollWidth, `${label} width`).toBeLessThanOrEqual(node.clientWidth + 1);
      if (!node.classList.contains('title')) {
        expect(node.scrollHeight, `${label} height`).toBeLessThanOrEqual(node.clientHeight + 1);
      }
    }
  }
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!;
      const b = parts[j]!;
      if (a.contains(b) || b.contains(a)) continue;
      expect(overlaps(a.getBoundingClientRect(), b.getBoundingClientRect()), `${name} overlap`).toBe(false);
    }
  }
  if (portrait) {
    for (const node of parts) {
      const tag = node.tagName.toLowerCase();
      if (tag !== 'button' && !node.closest('button')) continue;
      const button = (node.closest('button') ?? node) as HTMLElement;
      const rect = button.getBoundingClientRect();
      expect(rect.width, `${name} ${button.id || button.dataset.speed} width`).toBeGreaterThanOrEqual(43.5);
      expect(rect.height, `${name} ${button.id || button.dataset.speed} height`).toBeGreaterThanOrEqual(43.5);
    }
  }
  expect(document.documentElement.scrollWidth, `${name} sideways`).toBeLessThanOrEqual(width + 1);
  expect(document.documentElement.scrollHeight, `${name} page height`).toBeLessThanOrEqual(height + 1);
}

function expectPressable(selector: string, name: string, portrait: boolean): HTMLElement {
  const node = el<HTMLElement>(selector);
  expect(node.getClientRects().length, `${name} shown`).toBeGreaterThan(0);
  expect(node.closest('#glTopMenu'), `${name} outside the ellipsis panel`).toBeNull();
  const rect = node.getBoundingClientRect();
  expect(rect.left, `${name} left`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.right, `${name} right`).toBeLessThanOrEqual(window.innerWidth + 0.5);
  expect(rect.top, `${name} top`).toBeGreaterThanOrEqual(-0.5);
  expect(rect.bottom, `${name} bottom`).toBeLessThanOrEqual(window.innerHeight + 0.5);
  if (portrait) {
    expect(rect.width, `${name} width`).toBeGreaterThanOrEqual(43.5);
    expect(rect.height, `${name} height`).toBeGreaterThanOrEqual(43.5);
  }
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  expect(hit && (hit === node || node.contains(hit)), `${name} hit target`).toBe(true);
  return node;
}

function expectClosedMenu(name: string, portrait: boolean): void {
  if (portrait) expect(visible('#glTopMenu button'), `${name} menu starts closed`).toHaveLength(0);
}

async function checkBuildAndFight(width: number, height: number, spaced: boolean): Promise<void> {
  const portrait = width <= 600 || height > width;
  const suffix = `${width}x${height}${spaced ? ' spaced' : ''}`;
  spacingStyle(spaced);
  await page.viewport(width, height);
  await nextFrame();

  showLeagueMatches('novice');
  leagueMatch(0).click();
  await nextFrame();
  expect(el<HTMLElement>('#glBuild').hidden, `${suffix} build shown`).toBe(false);
  expectClosedMenu(`${suffix} build`, portrait);
  const testRun = expectPressable('#glTestRun', `${suffix} test run`, portrait);
  const buildFight = expectPressable('#glFight', `${suffix} build fight`, portrait);
  expect(testRun.textContent).toBe(t('arena.testRun'));
  expect(el('#glTopMenu').querySelector('#glTestRun')).toBeNull();
  const testRect = testRun.getBoundingClientRect();
  const buildFightRect = buildFight.getBoundingClientRect();
  expect(overlaps(testRect, buildFightRect), `${suffix} test run beside fight`).toBe(false);
  expect(
    Math.max(testRect.top, buildFightRect.top) <= Math.min(testRect.bottom, buildFightRect.bottom),
    `${suffix} test run on the same row as fight`,
  ).toBe(true);
  const between = Math.max(testRect.left - buildFightRect.right, buildFightRect.left - testRect.right);
  expect(between, `${suffix} test run near fight`).toBeLessThanOrEqual(20);
  expectBand(`${suffix} build`, width, height, portrait);
  testRun.click();
  expect(el<HTMLElement>('#glBuildBatchResult').hidden, `${suffix} test run works`).toBe(false);

  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();
  await expect.poll(() => !el<HTMLElement>('#glBattle').hidden, { timeout: 15000 }).toBe(true);
  await nextFrame();
  expectClosedMenu(`${suffix} fight`, portrait);
  expect(el('#glTopMenu').querySelector('[data-speed]'), `${suffix} speeds outside menu`).toBeNull();
  for (const speed of ['1', '2', '4']) {
    expectPressable(`[data-speed="${speed}"]`, `${suffix} speed ${speed}`, portrait);
  }
  expectBand(`${suffix} fight`, width, height, portrait);

  const two = el<HTMLButtonElement>('[data-speed="2"]');
  two.click();
  expect(two.classList.contains('active'), `${suffix} picked speed marked`).toBe(true);
  expect(two.getAttribute('aria-pressed'), `${suffix} picked speed pressed`).toBe('true');
  const one = el<HTMLButtonElement>('[data-speed="1"]');
  expect(one.classList.contains('active'), `${suffix} other speed not marked`).toBe(false);
  expect(getComputedStyle(two).backgroundColor, `${suffix} active look`).not.toBe(
    getComputedStyle(one).backgroundColor,
  );
  const saved = JSON.parse(localStorage.getItem('guild-of-lanterns/gambit-page') ?? '{}') as { speed?: number };
  expect(saved.speed, `${suffix} saved speed`).toBe(2);

  el<HTMLButtonElement>('#glBackToGuild').click();
  await nextFrame();
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  window.scrollTo(0, 0);
}

test('the upright fight speeds and the arena test run stay in the band at three sizes and with wider letter spacing', async () => {
  for (const [W, H] of PORTRAIT_SIZES) {
    await checkBuildAndFight(W, H, false);
    await checkBuildAndFight(W, H, true);
  }
  spacingStyle(false);
});

test('the wide screen also keeps the speeds and the test run inside the band', async () => {
  await checkBuildAndFight(WIDE_SIZE[0], WIDE_SIZE[1], false);
  await checkBuildAndFight(WIDE_SIZE[0], WIDE_SIZE[1], true);
  spacingStyle(false);
});
