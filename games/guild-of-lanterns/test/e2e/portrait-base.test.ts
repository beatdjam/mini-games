// A phone held upright: the guild fits the 390x844 screen without a sideways scroll, the five tabs stand at the
// screen's foot, and each is large enough to press.
import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const W = 390;
const H = 844;

beforeAll(async () => {
  await bootPage(fullRosterGuild(), {}, { width: W, height: H });
});

test('the guild fits the phone held upright without a sideways scroll', () => {
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);
  expect(document.body.scrollWidth).toBeLessThanOrEqual(W);
  expect(el<HTMLElement>('#glApp').getBoundingClientRect().right).toBeLessThanOrEqual(W);
  showGuildTab('roster');
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);
  expect(document.body.scrollWidth).toBeLessThanOrEqual(W);
});

test('the parent tabs stand at the screen’s foot and take a press', () => {
  for (const parent of ['home', 'leagues', 'dungeons', 'roster', 'guild']) {
    const button = el<HTMLButtonElement>(`#glGuildTabs [data-guild-parent="${parent}"]`);
    const rect = button.getBoundingClientRect();
    expect(rect.left, parent).toBeGreaterThanOrEqual(0);
    expect(rect.right, parent).toBeLessThanOrEqual(W);
    expect(rect.top, parent).toBeGreaterThanOrEqual(H - 59);
    expect(rect.bottom, `${parent} foot`).toBeLessThanOrEqual(H);
    expect(rect.width, `${parent} width`).toBeGreaterThanOrEqual(44);
    expect(rect.height, `${parent} height`).toBeGreaterThanOrEqual(44);
    expect(button.scrollWidth, `${parent} words`).toBeLessThanOrEqual(button.clientWidth + 1);
  }
  const sound = el<HTMLButtonElement>('#glSoundButton').getBoundingClientRect();
  expect(sound.left).toBeGreaterThanOrEqual(0);
  expect(sound.right).toBeLessThanOrEqual(W);
  expect(sound.width).toBeGreaterThanOrEqual(44);
  expect(sound.height).toBeGreaterThanOrEqual(44);

  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="guild"]').click();
  expect(el<HTMLElement>('#glGuild [data-guild-panel="reception"]').hidden).toBe(false);
  expect(el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="guild"]').classList.contains('active')).toBe(true);
});
