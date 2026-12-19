// The individual difference views: a member's detail shows only the abilities its aptitude leans toward or away from as
// marks, with the percentages on their titles, and colours a growth cap below the guild's cap. A scout card puts its
// aptitude marks and growth cap on one line, and both the card and the detail keep their contents inside the screen.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el, t } from '@engine/core/index.ts';
import { allLeaguesConqueredGuild } from '../fixtures.ts';
import { bootPage, noScroll, showGuildTab } from './helpers.ts';

const guild = allLeaguesConqueredGuild();
guild.members['swordsman-1'] = {
  ...guild.members['swordsman-1']!,
  growthCap: 18,
  aptitude: { hp: 0, atk: 10, def: 0, speed: -5 },
};
const scoutCandidate = guild.scouts[0]!;
const scout = {
  ...scoutCandidate,
  level: 10,
  growthCap: 18,
  aptitude: { hp: 5, atk: 0, def: 0, speed: -10 },
};
guild.scouts = [scout, ...guild.scouts.slice(1)];
guild.money = 500;

beforeAll(async () => {
  await bootPage(guild);
});

function closeDetail(): void {
  el<HTMLButtonElement>('#glRosterDetail .roster-detail-close').click();
}

test('a member detail shows only biased stats as aptitude marks and colours a cap below the guild cap', () => {
  showGuildTab('roster');
  el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
  const detail = el<HTMLElement>('#glRosterDetail');
  const row = detail.querySelector<HTMLElement>('.roster-detail-aptitude-row')!;
  expect(row.querySelector('.roster-detail-label')?.textContent).toBe(t('guild.detail.aptitude'));
  const marks = [...detail.querySelectorAll<HTMLElement>('.roster-detail-aptitude-mark')];
  expect(marks.map(mark => mark.dataset.aptitudeStat)).toEqual(['atk', 'speed']);
  expect(marks.map(mark => mark.textContent)).toEqual([`${t('guild.stat.atk')} ▲`, `${t('guild.stat.speed')} ▼`]);
  expect(marks.map(mark => mark.title)).toEqual(['+10%', '-5%']);
  const cap = detail.querySelector<HTMLElement>('.roster-detail-cap')!;
  expect(cap.textContent).toBe(t('guild.level', { n: 18 }));
  expect(cap.classList.contains('below-guild-cap')).toBe(true);
  const lowCapColor = getComputedStyle(cap).color;
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="roster"]'), 'roster');
  closeDetail();

  // A member whose cap is not below the guild's cap keeps the ordinary colour.
  el<HTMLButtonElement>('#glRoster [data-roster-member="archer-1"] .roster-name').click();
  const ordinary = el<HTMLElement>('#glRosterDetail .roster-detail-cap');
  expect(ordinary.textContent).toBe(t('guild.level', { n: 30 }));
  expect(ordinary.classList.contains('below-guild-cap')).toBe(false);
  expect(getComputedStyle(ordinary).color).not.toBe(lowCapColor);
  expect(el<HTMLElement>('#glRosterDetail .roster-detail-aptitude')?.textContent).toBe(t('guild.detail.none'));
  closeDetail();
});

test('a scout card shows its aptitude marks and growth cap on one line, and its detail carries the aptitude row', () => {
  showGuildTab('reception');
  const card = el<HTMLElement>(`#glReception [data-scout="${scout.id}"]`);
  const line = card.querySelector<HTMLElement>('.reception-scout-aptitude')!;
  const marks = [...line.querySelectorAll<HTMLElement>('.reception-scout-aptitude-mark')];
  expect(marks.map(mark => mark.dataset.aptitudeStat)).toEqual(['hp', 'speed']);
  expect(marks.map(mark => mark.textContent)).toEqual([`${t('guild.stat.hp')} ▲`, `${t('guild.stat.speed')} ▼`]);
  expect(marks.map(mark => mark.title)).toEqual(['+5%', '-10%']);
  const cap = line.querySelector<HTMLElement>('.reception-scout-cap')!;
  expect(cap.textContent).toBe(t('guild.levelCap', { n: 18 }));
  expect(cap.classList.contains('below-guild-cap')).toBe(true);

  // The marks and the cap share one line and stay inside the card.
  const tops = [...line.children].map(child => child.getBoundingClientRect().top);
  for (const top of tops.slice(1)) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(1);
  expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth + 1);
  expect(line.getBoundingClientRect().right).toBeLessThanOrEqual(card.getBoundingClientRect().right + 0.5);
  noScroll(el<HTMLElement>('.guild-panel[data-guild-panel="reception"]'), 'reception');

  el<HTMLButtonElement>(`#glReception [data-scout="${scout.id}"] .reception-scout-name`).click();
  const detail = el<HTMLElement>('#glRosterDetail');
  const detailMarks = [...detail.querySelectorAll<HTMLElement>('.roster-detail-aptitude-mark')];
  expect(detailMarks.map(mark => mark.textContent)).toEqual([`${t('guild.stat.hp')} ▲`, `${t('guild.stat.speed')} ▼`]);
  expect(detailMarks.map(mark => mark.title)).toEqual(['+5%', '-10%']);
  expect(detail.querySelector<HTMLElement>('.roster-detail-cap')?.classList.contains('below-guild-cap')).toBe(true);
  closeDetail();
});

test('the aptitude line and detail stay inside the portrait screen too', async () => {
  const W = 390;
  const H = 844;
  const noSideScroll = (name: string): void => {
    expect(document.documentElement.scrollWidth, `${name} document`).toBeLessThanOrEqual(W);
    expect(document.body.scrollWidth, `${name} body`).toBeLessThanOrEqual(W);
    const panel = el<HTMLElement>('#glGuild');
    expect(panel.scrollWidth, `${name} guild`).toBeLessThanOrEqual(panel.clientWidth + 1);
  };
  await page.viewport(W, H);
  try {
    showGuildTab('reception');
    noSideScroll('reception');
    const card = el<HTMLElement>(`#glReception [data-scout="${scout.id}"]`);
    const line = card.querySelector<HTMLElement>('.reception-scout-aptitude')!;
    const tops = [...line.children].map(child => child.getBoundingClientRect().top);
    for (const top of tops.slice(1)) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(1);
    expect(line.scrollWidth).toBeLessThanOrEqual(line.clientWidth + 1);
    expect(line.getBoundingClientRect().right).toBeLessThanOrEqual(card.getBoundingClientRect().right + 0.5);

    el<HTMLButtonElement>(`#glReception [data-scout="${scout.id}"] .reception-scout-name`).click();
    const scoutDetail = el<HTMLElement>('#glRosterDetail');
    const scoutCard = scoutDetail.querySelector<HTMLElement>('.roster-detail-card')!;
    expect(scoutCard.scrollWidth).toBeLessThanOrEqual(scoutCard.clientWidth + 1);
    expect(scoutDetail.scrollWidth).toBeLessThanOrEqual(scoutDetail.clientWidth + 1);
    for (const node of scoutDetail.querySelectorAll<HTMLElement>('.roster-detail-aptitude-mark, .roster-detail-cap')) {
      const rect = node.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(W + 0.5);
    }
    closeDetail();
    noSideScroll('reception detail');

    showGuildTab('roster');
    noSideScroll('roster');
    el<HTMLButtonElement>('#glRoster [data-roster-member="swordsman-1"] .roster-name').click();
    const detail = el<HTMLElement>('#glRosterDetail');
    const detailCard = detail.querySelector<HTMLElement>('.roster-detail-card')!;
    expect(detailCard.scrollWidth).toBeLessThanOrEqual(detailCard.clientWidth + 1);
    expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth + 1);
    for (const node of detail.querySelectorAll<HTMLElement>('.roster-detail-aptitude-mark, .roster-detail-cap')) {
      const rect = node.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(-0.5);
      expect(rect.right).toBeLessThanOrEqual(W + 0.5);
    }
    closeDetail();
    noSideScroll('roster detail');
  } finally {
    await page.viewport(1280, 800);
  }
});
