// A phone held upright at 390x844, 360x740 and 540x1170: the fight's top band stays two rows high with its actions in
// the ellipsis panel, the outer page does not scroll, and the result frame keeps its headline and buttons on screen
// while only its middle scrolls to the last row.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, leagueMatch, setSeed, showLeagueMatches } from './helpers.ts';

const SIZES = [
  [390, 844],
  [360, 740],
  [540, 1170],
] as const;

beforeAll(async () => {
  await bootPage(freshGuild(), { settings: { sfx: 0.5, bgm: 0.3, muted: false } }, { width: 390, height: 844 });
});

const nextFrame = (): Promise<void> =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

async function waitFor(selector: string): Promise<void> {
  await expect
    .poll(
      () => {
        const node = document.querySelector<HTMLElement>(selector);
        return node !== null && !node.hidden;
      },
      { timeout: 15000 },
    )
    .toBe(true);
  for (let i = 0; i < 4; i++) await nextFrame();
}

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
}

function expectTopbar(name: string, width: number): void {
  const bar = el<HTMLElement>('.topbar').getBoundingClientRect();
  expect(bar.right, `${name} band right`).toBeLessThanOrEqual(width + 0.5);
  expect(bar.height, `${name} band height`).toBeLessThanOrEqual(120);
  const parts = visible(
    '.topbar-brand, .topbar .title, .topbar-context, #glGuildPurse, #glSoundButton, #glTopMenuButton, #glFight',
  ).filter(node => !node.closest('[hidden]'));
  expect(parts.length, `${name} band parts`).toBeGreaterThan(0);
  for (const node of parts) {
    const rect = node.getBoundingClientRect();
    expect(rect.left, `${name} part left`).toBeGreaterThanOrEqual(bar.left - 0.5);
    expect(rect.right, `${name} part right`).toBeLessThanOrEqual(bar.right + 0.5);
    expect(rect.top, `${name} part top`).toBeGreaterThanOrEqual(bar.top - 0.5);
    expect(rect.bottom, `${name} part bottom`).toBeLessThanOrEqual(bar.bottom + 0.5);
    // The context line cuts its end with an ellipsis by design, so only the other parts must fit their text.
    if (!node.classList.contains('topbar-context')) {
      expect(node.scrollWidth, `${name} part width`).toBeLessThanOrEqual(node.clientWidth + 1);
    }
    expect(node.scrollHeight, `${name} part height`).toBeLessThanOrEqual(node.clientHeight + 1);
  }
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i]!;
      const b = parts[j]!;
      if (a.contains(b) || b.contains(a)) continue;
      expect(overlaps(a.getBoundingClientRect(), b.getBoundingClientRect()), `${name} overlap`).toBe(false);
    }
  }
  expect(document.documentElement.scrollWidth, `${name} sideways`).toBeLessThanOrEqual(width + 1);
}

function expectActionMenu(name: string, width: number, height: number, required: string[]): void {
  const button = el<HTMLButtonElement>('#glTopMenuButton');
  expect(visible('#glTopMenu button')).toHaveLength(0);
  const rect = button.getBoundingClientRect();
  expect(rect.width).toBeGreaterThanOrEqual(43.5);
  expect(rect.height).toBeGreaterThanOrEqual(43.5);
  button.click();
  expect(button.getAttribute('aria-expanded')).toBe('true');
  const panelNode = el<HTMLElement>('#glTopMenu');
  const panel = panelNode.getBoundingClientRect();
  expect(panel.left, `${name} panel left`).toBeGreaterThanOrEqual(-0.5);
  expect(panel.right, `${name} panel right`).toBeLessThanOrEqual(width + 0.5);
  expect(panel.bottom, `${name} panel bottom`).toBeLessThanOrEqual(height + 0.5);
  for (const selector of required) {
    const action = el<HTMLElement>(selector);
    expect(action.getClientRects().length, `${name} ${selector} shown`).toBeGreaterThan(0);
    const box = action.getBoundingClientRect();
    expect(box.width, `${name} ${selector} width`).toBeGreaterThanOrEqual(43.5);
    expect(box.height, `${name} ${selector} height`).toBeGreaterThanOrEqual(43.5);
    expect(box.left, `${name} ${selector} left`).toBeGreaterThanOrEqual(panel.left - 0.5);
    expect(box.right, `${name} ${selector} right`).toBeLessThanOrEqual(panel.right + 0.5);
    expect(box.top, `${name} ${selector} top`).toBeGreaterThanOrEqual(panel.top - 0.5);
    expect(box.bottom, `${name} ${selector} bottom`).toBeLessThanOrEqual(panel.bottom + 0.5);
  }
  expect(panelNode.scrollWidth).toBeLessThanOrEqual(panelNode.clientWidth + 1);
  button.click();
  expect(visible('#glTopMenu button')).toHaveLength(0);
}

function expectOuterDoesNotScroll(name: string, height: number): void {
  expect(document.documentElement.scrollHeight, `${name} document height`).toBeLessThanOrEqual(height + 1);
  expect(document.body.scrollHeight, `${name} body height`).toBeLessThanOrEqual(height + 1);
  const app = el<HTMLElement>('#glApp');
  expect(app.scrollHeight, `${name} app height`).toBeLessThanOrEqual(app.clientHeight + 1);
  expect(app.getBoundingClientRect().bottom, `${name} app bottom`).toBeLessThanOrEqual(height + 0.5);
}

function expectResultFrame(name: string, width: number, height: number, selector: string): void {
  const frame = el<HTMLElement>(selector);
  const rect = frame.getBoundingClientRect();
  expect(rect.left, `${name} left`).toBeLessThanOrEqual(0.5);
  expect(rect.top, `${name} top`).toBeLessThanOrEqual(0.5);
  expect(rect.right, `${name} right`).toBeGreaterThanOrEqual(width - 0.5);
  expect(rect.bottom, `${name} bottom`).toBeGreaterThanOrEqual(height - 0.5);
  expect(frame.scrollWidth, `${name} sideways`).toBeLessThanOrEqual(frame.clientWidth + 1);
  expect(frame.scrollHeight, `${name} own height`).toBeLessThanOrEqual(frame.clientHeight + 1);
  const body = frame.querySelector<HTMLElement>('.result-body')!;
  expect(getComputedStyle(body).overflowY, `${name} middle scrolls`).toBe('auto');
  expect(body.scrollWidth, `${name} body sideways`).toBeLessThanOrEqual(body.clientWidth + 1);
  body.scrollTop = body.scrollHeight;
  const parts = [...body.querySelectorAll<HTMLElement>('*')].filter(node => node.getClientRects().length > 0);
  const lastBottom = Math.max(...parts.map(node => node.getBoundingClientRect().bottom));
  expect(lastBottom, `${name} last row`).toBeLessThanOrEqual(body.getBoundingClientRect().bottom + 1);
  body.scrollTop = 0;
  const actions = frame.querySelector<HTMLElement>('.result-actions')!;
  const actionsRect = actions.getBoundingClientRect();
  expect(actionsRect.top, `${name} actions top`).toBeGreaterThanOrEqual(0);
  expect(actionsRect.bottom, `${name} actions bottom`).toBeLessThanOrEqual(height + 0.5);
  for (const button of visible(`${selector} button`)) {
    const box = button.getBoundingClientRect();
    expect(box.width, `${name} button width`).toBeGreaterThanOrEqual(43.5);
    expect(box.height, `${name} button height`).toBeGreaterThanOrEqual(43.5);
    expect(box.left, `${name} button left`).toBeGreaterThanOrEqual(-0.5);
    expect(box.right, `${name} button right`).toBeLessThanOrEqual(width + 0.5);
  }
  expectOuterDoesNotScroll(name, height);
}

async function startFight(speed: string): Promise<void> {
  el<HTMLButtonElement>(`[data-speed="${speed}"]`).click();
  el<HTMLButtonElement>('#glFight').click();
  await waitFor('#glBattle');
}

test('the upright fight and its result frames keep the band, the menu and the scroll range at three sizes', async () => {
  for (const [W, H] of SIZES) {
    await page.viewport(W, H);
    await nextFrame();

    showLeagueMatches('novice');
    leagueMatch(0).click();
    await setSeed(0);
    await startFight('1');
    expectTopbar('fight', W);
    expectActionMenu('fight', W, H, [
      '[data-speed="1"]',
      '[data-speed="2"]',
      '[data-speed="4"]',
      '#glFightInfoButton',
      '#glRebuild',
      '#glBackToGuild',
    ]);
    expectOuterDoesNotScroll('fight', H);
    el<HTMLButtonElement>('[data-speed="instant"]').click();
    await waitFor('#glResult');
    expectResultFrame('result win', W, H, '#glResult');

    el<HTMLButtonElement>('#glNext').click();
    await setSeed(1);
    await startFight('instant');
    await waitFor('#glResult');
    expect(el('#glResult .result-headline').textContent).toBeTruthy();
    expectResultFrame('result lose', W, H, '#glResult');
    el<HTMLButtonElement>('#glResult [data-result-next="home"]').click();
    el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
    window.scrollTo(0, 0);
  }
});
