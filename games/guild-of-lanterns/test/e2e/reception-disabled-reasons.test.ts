// A guild without money: the hire and build buttons say why they cannot be pressed, and each scout card shows its stats
// in one small row that stays inside the card on a phone held upright.
import { beforeAll, expect, test } from 'vitest';
import { el, t } from '@engine/core/index.ts';
import { FACILITY_TUNE } from '../../src/data/guild.ts';
import { rescueCost } from '../../src/logic/arena.ts';
import { loadGuildProgress } from '../../src/ui/arenaSave.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

const W = 540;
const H = 1170;

const GUID = freshGuild();
GUID.money = 0;
GUID.materials = 0;
GUID.stranded['swordsman-2'] = { dungeon: 'forest', floor: 2, left: 3 };

beforeAll(async () => {
  await bootPage(GUID, {}, { width: W, height: H });
});

test('a scout card shows its stats and a reason under the hire button when the guild cannot pay', () => {
  showGuildTab('reception');
  const saved = loadGuildProgress();
  const cards = [...el('#glReception').querySelectorAll<HTMLElement>('.reception-scout')];
  expect(cards).toHaveLength(3);
  for (const card of cards) {
    const scout = saved.scouts.find(candidate => candidate.id === card.dataset.scout)!;
    const button = card.querySelector<HTMLButtonElement>('[data-scout-hire]')!;
    expect(button.disabled).toBe(true);
    const reason = card.querySelector<HTMLElement>('.disabled-reason')!;
    expect(reason.textContent).toBe(t('reason.moneyShort', { n: scout.price }));
    const buttonRect = button.getBoundingClientRect();
    const reasonRect = reason.getBoundingClientRect();
    expect(reasonRect.top).toBeGreaterThanOrEqual(buttonRect.bottom - 0.5);
    expect(reasonRect.right).toBeLessThanOrEqual(W + 0.5);

    const stats = [...card.querySelectorAll<HTMLElement>('.reception-scout-stats .reception-scout-stat')];
    expect(stats.map(stat => stat.dataset.stat)).toEqual(['hp', 'atk', 'def', 'speed']);
    for (const stat of stats) {
      expect(stat.textContent?.trim()).not.toBe('');
      expect(stat.textContent).toMatch(/\d+/);
    }
    expect(card.scrollWidth, `${scout.id} card`).toBeLessThanOrEqual(card.clientWidth + 1);
  }
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(W);
});

test('a rescue request without money shows its reason too', () => {
  showGuildTab('reception');
  const request = el<HTMLElement>('#glReceptionRescues .reception-rescue');
  const button = request.querySelector<HTMLButtonElement>('[data-rescue-request]')!;
  expect(button.disabled).toBe(true);
  expect(request.querySelector('.disabled-reason')?.textContent).toBe(
    t('reason.moneyShort', { n: rescueCost('forest', 2, 1) }),
  );
});

test('a facility without money or materials shows both shortages under the build button', () => {
  showGuildTab('facilities');
  const cost = FACILITY_TUNE.barracks.costs[0]!;
  const card = el<HTMLElement>('#glFacilities [data-facility="barracks"]');
  const button = card.querySelector<HTMLButtonElement>('[data-facility-build="barracks"]')!;
  expect(button.disabled).toBe(true);
  const reason = card.querySelector<HTMLElement>('.disabled-reason')!;
  expect(reason.textContent).toBe(
    [t('reason.moneyShort', { n: cost.money }), t('reason.materialsShort', { n: cost.materials })].join(t('list.sep')),
  );
  expect(reason.getBoundingClientRect().right).toBeLessThanOrEqual(W + 0.5);
  expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
});
