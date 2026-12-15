// A phone held upright: the scout detail takes the whole screen over the tabs, keeps its hire reason readable and does
// not spill sideways.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const W = 390;
const H = 844;
const guild = freshGuild();
guild.money = 0;

beforeAll(async () => {
  await bootPage(guild, {}, { width: W, height: H });
});

test('the scout detail fits the upright screen and shows the hire reason under its button', () => {
  showGuildTab('reception');
  const candidate = loadGuildProgress().scouts[0]!;
  el<HTMLButtonElement>(`#glReception [data-scout="${candidate.id}"] .reception-scout-name`).click();
  const detail = el<HTMLElement>('#glRosterDetail');
  const rect = detail.getBoundingClientRect();
  expect(rect.left).toBeLessThanOrEqual(0.5);
  expect(rect.top).toBeLessThanOrEqual(0.5);
  expect(rect.right).toBeGreaterThanOrEqual(W - 0.5);
  expect(rect.bottom).toBeGreaterThanOrEqual(H - 0.5);
  const card = detail.querySelector<HTMLElement>('.roster-detail-card')!;
  expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
  expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth + 1);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);

  const hire = detail.querySelector<HTMLButtonElement>('[data-scout-detail-hire]')!;
  const reason = detail.querySelector<HTMLElement>('.disabled-reason')!;
  expect(hire.disabled).toBe(true);
  expect(reason.textContent).toBe(t('reason.moneyShort', { n: candidate.price }));
  reason.scrollIntoView({ block: 'center', inline: 'nearest' });
  for (const node of [hire, reason]) {
    const box = node.getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(-0.5);
    expect(box.right).toBeLessThanOrEqual(W + 0.5);
  }

  // The close button stays in reach and closes the panel.
  detail.querySelector<HTMLButtonElement>('.roster-detail-close')!.click();
  expect(el('#glRosterDetail')).toBeNull();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);
});
