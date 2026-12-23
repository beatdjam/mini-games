// A new guild's home: the receptionist names the next match and its one main button opens that match, with the parent
// tab marked for the next stop. The guide fits the wide screen, phones held upright and the 540-wide frame even with
// the letters spaced out.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, openGuild } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

test('a new guild is guided to its first opponent by the one main button on home', () => {
  const guide = el<HTMLElement>('#glHomeGuide');
  expect(el('#glHomeBubble').contains(guide)).toBe(true);
  expect(el('#glHomeGuideText').textContent).toBe(t('home.guideNext', { match: t('arena.match.yard') }));
  const go = el<HTMLButtonElement>('#glHomeGuideGo');
  expect(go.textContent).toBe(t('home.guideNextGo'));
  expect(go.classList.contains('gl-btn-main')).toBe(true);
  expect(document.querySelectorAll('#glGuild [data-guild-panel="home"] .gl-btn-main').length).toBe(1);
  expect(document.querySelectorAll('#glGuild [data-guild-panel="home"] .primary').length).toBe(0);
  expect(document.querySelector('#glHomeCards [data-home-card="match"]')).toBeNull();

  const next = el<HTMLElement>('#glGuildTabs [data-guild-parent="leagues"] [data-guild-next]');
  expect(next).not.toBeNull();
  expect(next.hasAttribute('data-guild-badge')).toBe(false);
  expect(document.querySelectorAll('#glGuildTabs [data-guild-next]')).toHaveLength(1);

  go.click();
  expect(el<HTMLElement>('#glBuild').hidden).toBe(false);
  expect(el('#glBuildTitle').textContent).toContain(t('arena.match.yard'));
  openGuild();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);
});

test('the guide fits every screen size and letter spacing without spilling or overlapping', async () => {
  openGuild();
  const style = document.createElement('style');
  style.textContent = '* { letter-spacing: 0.08em !important; }';
  document.head.append(style);
  try {
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
      [360, 740],
      [540, 1170],
    ] as const) {
      await page.viewport(width, height);
      const name = `guide ${width}x${height}`;
      expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(width);
      expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(width);
      const bubble = el<HTMLElement>('#glHomeBubble');
      const text = el<HTMLElement>('#glHomeGuideText');
      const go = el<HTMLButtonElement>('#glHomeGuideGo');
      expect(bubble.scrollWidth, `${name} bubble`).toBeLessThanOrEqual(bubble.clientWidth + 1);
      expect(text.scrollWidth, `${name} text`).toBeLessThanOrEqual(text.clientWidth + 1);
      expect(go.scrollWidth, `${name} button words`).toBeLessThanOrEqual(go.clientWidth + 1);
      const bubbleRect = bubble.getBoundingClientRect();
      for (const [label, node] of [
        ['guide text', text],
        ['guide button', go],
      ] as const) {
        const rect = node.getBoundingClientRect();
        expect(rect.left, `${name} ${label} left`).toBeGreaterThanOrEqual(bubbleRect.left - 0.5);
        expect(rect.right, `${name} ${label} right`).toBeLessThanOrEqual(bubbleRect.right + 0.5);
      }
      expect(overlaps(text.getBoundingClientRect(), go.getBoundingClientRect()), `${name} overlap`).toBe(false);
      if (width <= 600) {
        for (const node of document.querySelectorAll<HTMLElement>('#glGuild [data-guild-panel="home"] button')) {
          if (!node.getClientRects().length) continue;
          expect(node.getBoundingClientRect().height, `${name} press height`).toBeGreaterThanOrEqual(44);
        }
      }
      if (width === 1280) {
        const panel = el<HTMLElement>('#glGuild [data-guild-panel="home"]');
        expect(panel.scrollHeight, `${name} home height`).toBeLessThanOrEqual(panel.clientHeight + 1);
      }
    }
  } finally {
    style.remove();
    await page.viewport(1280, 800);
  }
});
