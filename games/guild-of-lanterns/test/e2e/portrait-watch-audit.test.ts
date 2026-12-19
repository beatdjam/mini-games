// A phone held upright at 390x844, 360x740 and 540x1170: the watch screen keeps its top band compact and the two
// parties reachable, its outer frame does not scroll, and the batch result frame fills the phone with only its middle
// scrolling.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, setSeed, showGuildTab } from './helpers.ts';

const SIZES = [
  [390, 844],
  [360, 740],
  [540, 1170],
] as const;

const GUILD = allLeaguesConqueredGuild();
GUILD.money = 5000;
GUILD.materials = 100;
GUILD.diveParties = [
  {
    id: 'dive-party-1',
    destination: 'forest',
    members: ['swordsman-1', 'cleric-1', 'archer-1', 'mage-1'],
    seats: { 'swordsman-1': 1, 'cleric-1': 2, 'archer-1': 4, 'mage-1': 5 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
  {
    id: 'dive-party-2',
    destination: 'forest',
    members: ['swordsman-2', 'swordsman-3', 'archer-2', 'mage-2'],
    seats: { 'swordsman-2': 1, 'swordsman-3': 2, 'archer-2': 4, 'mage-2': 5 },
    retreat: [{ when: { kind: 'reachedFloor', floor: 1 } }],
  },
];

beforeAll(async () => {
  await bootPage(GUILD, {}, { width: 390, height: 844 });
});

const nextFrame = (): Promise<void> =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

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
  for (const node of parts) {
    const rect = node.getBoundingClientRect();
    expect(rect.left).toBeGreaterThanOrEqual(bar.left - 0.5);
    expect(rect.right).toBeLessThanOrEqual(bar.right + 0.5);
    expect(rect.top).toBeGreaterThanOrEqual(bar.top - 0.5);
    expect(rect.bottom).toBeLessThanOrEqual(bar.bottom + 0.5);
    expect(node.scrollWidth).toBeLessThanOrEqual(node.clientWidth + 1);
    expect(node.scrollHeight).toBeLessThanOrEqual(node.clientHeight + 1);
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

function expectActionMenu(name: string, width: number, height: number): void {
  const button = el<HTMLButtonElement>('#glTopMenuButton');
  expect(visible('#glTopMenu button')).toHaveLength(0);
  button.click();
  expect(button.getAttribute('aria-expanded')).toBe('true');
  const panelNode = el<HTMLElement>('#glTopMenu');
  const panel = panelNode.getBoundingClientRect();
  expect(panel.left).toBeGreaterThanOrEqual(-0.5);
  expect(panel.right).toBeLessThanOrEqual(width + 0.5);
  expect(panel.bottom).toBeLessThanOrEqual(height + 0.5);
  for (const selector of ['[data-speed="1"]', '[data-speed="2"]', '[data-speed="4"]', '#glBackToGuild']) {
    const action = el<HTMLElement>(selector);
    expect(action.getClientRects().length, `${name} ${selector} shown`).toBeGreaterThan(0);
    const box = action.getBoundingClientRect();
    expect(box.width, `${name} ${selector} width`).toBeGreaterThanOrEqual(43.5);
    expect(box.height, `${name} ${selector} height`).toBeGreaterThanOrEqual(43.5);
    expect(box.left).toBeGreaterThanOrEqual(panel.left - 0.5);
    expect(box.right).toBeLessThanOrEqual(panel.right + 0.5);
    expect(box.top).toBeGreaterThanOrEqual(panel.top - 0.5);
    expect(box.bottom).toBeLessThanOrEqual(panel.bottom + 0.5);
  }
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

test('the upright watch screen and its batch result keep the band and the scroll range at three sizes', async () => {
  showGuildTab('dungeons');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glDungeons [data-party-launch-all]').click();
  expect(document.querySelectorAll<HTMLElement>('#glWatch .watch-card')).toHaveLength(2);

  for (const [W, H] of SIZES) {
    await page.viewport(W, H);
    await nextFrame();
    expectTopbar('watch', W);
    expectActionMenu('watch', W, H);
    expectOuterDoesNotScroll('watch', H);
    const watch = el<HTMLElement>('#glWatch');
    expect(watch.scrollWidth, 'watch sideways').toBeLessThanOrEqual(watch.clientWidth + 1);
    watch.scrollTop = watch.scrollHeight;
    const parts = [...watch.querySelectorAll<HTMLElement>('*')].filter(node => node.getClientRects().length > 0);
    const lastBottom = Math.max(...parts.map(node => node.getBoundingClientRect().bottom));
    expect(lastBottom, 'last party reaches the foot').toBeLessThanOrEqual(watch.getBoundingClientRect().bottom + 1);
    watch.scrollTop = 0;
    for (const card of document.querySelectorAll<HTMLElement>('#glWatch .watch-card')) {
      const rect = card.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(W + 0.5);
      for (const head of card.querySelectorAll<HTMLElement>('.watch-card-head, .watch-members')) {
        expect(head.scrollWidth).toBeLessThanOrEqual(head.clientWidth + 1);
      }
    }
  }

  el<HTMLButtonElement>('[data-speed="instant"]').click();
  await expect.poll(() => !el<HTMLElement>('#glDiveResult').hidden, { timeout: 15000 }).toBe(true);
  for (let i = 0; i < 4; i++) await nextFrame();
  for (const [W, H] of SIZES) {
    await page.viewport(W, H);
    await nextFrame();
    const frame = el<HTMLElement>('#glDiveResult');
    const rect = frame.getBoundingClientRect();
    expect(rect.left, 'batch left').toBeLessThanOrEqual(0.5);
    expect(rect.top, 'batch top').toBeLessThanOrEqual(0.5);
    expect(rect.right, 'batch right').toBeGreaterThanOrEqual(W - 0.5);
    expect(rect.bottom, 'batch bottom').toBeGreaterThanOrEqual(H - 0.5);
    expect(frame.scrollWidth, 'batch sideways').toBeLessThanOrEqual(frame.clientWidth + 1);
    expect(frame.scrollHeight, 'batch own height').toBeLessThanOrEqual(frame.clientHeight + 1);
    const body = frame.querySelector<HTMLElement>('.result-body')!;
    expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
    body.scrollTop = body.scrollHeight;
    const parts = [...body.querySelectorAll<HTMLElement>('*')].filter(node => node.getClientRects().length > 0);
    const lastBottom = Math.max(...parts.map(node => node.getBoundingClientRect().bottom));
    expect(lastBottom, 'batch last row').toBeLessThanOrEqual(body.getBoundingClientRect().bottom + 1);
    body.scrollTop = 0;
    const actions = frame.querySelector<HTMLElement>('.result-actions')!.getBoundingClientRect();
    expect(actions.bottom).toBeLessThanOrEqual(H + 0.5);
    for (const button of visible('#glDiveResult button')) {
      const box = button.getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(43.5);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
    }
    expectOuterDoesNotScroll('batch result', H);
  }
});
